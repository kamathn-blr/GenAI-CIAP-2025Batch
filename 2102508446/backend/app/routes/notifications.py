from datetime import datetime, timezone, timedelta
from flask import Blueprint
from app.models import db, Notification, Task, Assignment
from app.utils.auth import token_required
from app.utils.responses import success_response, error_response

notifications_bp = Blueprint("notifications", __name__, url_prefix="/api/notifications")

def sync_user_notifications(user_id):
    """Automatically evaluate deadlines and generate in-app notifications if not already created."""
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    today_start = datetime(now.year, now.month, now.day)
    today_end = today_start + timedelta(days=1)
    two_days_later = now + timedelta(days=2)

    tasks = Task.query.filter_by(user_id=user_id).filter(Task.status != "Completed").all()
    assignments = Assignment.query.filter_by(user_id=user_id).filter(Assignment.status != "Completed").all()

    existing_notifs = Notification.query.filter_by(user_id=user_id).all()
    existing_keys = {(n.related_type, n.related_id, n.type) for n in existing_notifs}

    # Check tasks overdue
    for t in tasks:
        if t.deadline:
            dl = t.deadline.replace(tzinfo=None) if t.deadline.tzinfo else t.deadline
            if dl < now and ("task", t.id, "overdue") not in existing_keys:
                db.session.add(Notification(
                    user_id=user_id,
                    title="Task Overdue",
                    message=f"'{t.title}' was due on {dl.strftime('%b %d')}.",
                    type="overdue",
                    related_type="task",
                    related_id=t.id
                ))
            elif dl >= now and dl <= two_days_later and ("task", t.id, "deadline") not in existing_keys:
                db.session.add(Notification(
                    user_id=user_id,
                    title="Deadline Approaching",
                    message=f"'{t.title}' is due soon ({dl.strftime('%b %d, %H:%M')}).",
                    type="deadline",
                    related_type="task",
                    related_id=t.id
                ))

    # Check assignments
    for a in assignments:
        if a.submission_deadline:
            dl = a.submission_deadline.replace(tzinfo=None) if a.submission_deadline.tzinfo else a.submission_deadline
            if dl < now and ("assignment", a.id, "overdue") not in existing_keys:
                db.session.add(Notification(
                    user_id=user_id,
                    title="Assignment Overdue",
                    message=f"'{a.title}' ({a.subject}) submission was due on {dl.strftime('%b %d')}.",
                    type="overdue",
                    related_type="assignment",
                    related_id=a.id
                ))
            elif today_start <= dl < today_end and ("assignment", a.id, "assignment") not in existing_keys:
                db.session.add(Notification(
                    user_id=user_id,
                    title="Assignment Due Today!",
                    message=f"'{a.title}' ({a.subject}) must be submitted today.",
                    type="assignment",
                    related_type="assignment",
                    related_id=a.id
                ))
            elif dl >= now and dl <= two_days_later and ("assignment", a.id, "deadline") not in existing_keys:
                db.session.add(Notification(
                    user_id=user_id,
                    title="Assignment Due in 2 Days",
                    message=f"'{a.title}' ({a.subject}) is due on {dl.strftime('%b %d')}.",
                    type="deadline",
                    related_type="assignment",
                    related_id=a.id
                ))

    db.session.commit()

@notifications_bp.route("", methods=["GET"])
@token_required
def get_notifications(current_user):
    sync_user_notifications(current_user.id)
    notifications = Notification.query.filter_by(user_id=current_user.id).order_by(Notification.created_at.desc()).all()
    unread_count = sum(1 for n in notifications if not n.is_read)
    return success_response({
        "notifications": [n.to_dict() for n in notifications],
        "unread_count": unread_count
    })

@notifications_bp.route("/<int:notif_id>/read", methods=["PATCH"])
@token_required
def mark_read(current_user, notif_id):
    notif = db.session.get(Notification, notif_id)
    if not notif or notif.user_id != current_user.id:
        return error_response("Notification not found", status_code=404)

    notif.is_read = True
    db.session.commit()
    return success_response(notif.to_dict())

@notifications_bp.route("/read-all", methods=["POST"])
@token_required
def mark_all_read(current_user):
    Notification.query.filter_by(user_id=current_user.id, is_read=False).update({"is_read": True})
    db.session.commit()
    return success_response(message="All notifications marked as read")

@notifications_bp.route("/<int:notif_id>", methods=["DELETE"])
@token_required
def delete_notification(current_user, notif_id):
    notif = db.session.get(Notification, notif_id)
    if not notif or notif.user_id != current_user.id:
        return error_response("Notification not found", status_code=404)

    db.session.delete(notif)
    db.session.commit()
    return success_response(message="Notification dismissed")
