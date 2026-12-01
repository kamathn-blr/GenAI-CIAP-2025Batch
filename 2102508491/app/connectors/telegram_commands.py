from datetime import datetime, timedelta
from typing import Dict, Any, Optional
import httpx
from sqlalchemy.orm import Session

from app.core.logging import logger
from app.core.security import verify_password, verify_telegram_link_code
from app.models.entities import User, TaskModel, ConnectorModel, TaskHistory
from app.reminders.notifiers import TelegramNotifier

notifier = TelegramNotifier()


def _extract_chat_and_sender(update: Dict[str, Any]) -> tuple[str, str, str]:
    """Return (chat_id, chat_type, from_user_id) from a Telegram update."""
    if "callback_query" in update:
        cb = update["callback_query"]
        msg_obj = cb.get("message") or {}
        chat = msg_obj.get("chat") or {}
        sender = cb.get("from") or {}
        return str(chat.get("id", "")), str(chat.get("type", "")), str(sender.get("id", ""))
    msg_obj = update.get("message") or update.get("channel_post") or {}
    chat = msg_obj.get("chat") or {}
    sender = msg_obj.get("from") or {}
    return str(chat.get("id", "")), str(chat.get("type", "")), str(sender.get("id", ""))


def resolve_telegram_update_user(db: Session, update: Dict[str, Any], fallback_user: User) -> User:
    """Resolve which registered UDA account owns the incoming Telegram chat/sender."""
    chat_id, _, from_id = _extract_chat_and_sender(update)
    if chat_id:
        matched = db.query(User).filter(User.telegram_chat_id == chat_id).first()
        if matched:
            return matched
    if from_id:
        matched = db.query(User).filter(User.telegram_chat_id == from_id).first()
        if matched:
            return matched
    return fallback_user


def _link_telegram_chat(db: Session, target_user: User, chat_id: str):
    """Bind a Telegram chat_id exclusively to target_user so multiple users can share one bot safely."""
    if not chat_id:
        return
    others = db.query(User).filter(User.telegram_chat_id == chat_id, User.id != target_user.id).all()
    for other in others:
        other.telegram_chat_id = None
    target_user.telegram_chat_id = chat_id
    db.commit()


def handle_telegram_update(db: Session, update: Dict[str, Any], user: User, bot_token: str) -> bool:
    """
    Handles Telegram bot commands (/start, /upcoming, /today, /done, /snooze, /mode, /sources, /delete_data)
    and inline keyboard callback_queries (PDF Section 14.2).
    Returns True if the update was a command/callback (so it won't be sent to deadline extraction).
    """
    # 1. Handle Inline Keyboard Callback (Done / Snooze buttons)
    if "callback_query" in update:
        cb = update["callback_query"]
        cb_id = cb.get("id")
        data = cb.get("data", "")
        chat_id = str(cb.get("message", {}).get("chat", {}).get("id", ""))

        reply_msg = "Action processed."
        if data.startswith("done:"):
            task_id = data.split(":", 1)[1]
            task = db.query(TaskModel).filter_by(id=task_id).first()
            if task:
                task.status = "done"
                db.add(TaskHistory(task_id=task.id, change="status_done", old_value="open", new_value="done", by="user"))
                db.commit()
                reply_msg = f"✅ Marked *{task.title}* as done!"
        elif data.startswith("snooze:"):
            parts = data.split(":")
            if len(parts) == 3:
                task_id, hours = parts[1], int(parts[2])
                task = db.query(TaskModel).filter_by(id=task_id).first()
                if task and task.due_at:
                    task.due_at += timedelta(hours=hours)
                    db.add(TaskHistory(task_id=task.id, change="snoozed", old_value="", new_value=f"+{hours}h", by="user"))
                    db.commit()
                    reply_msg = f"⏰ Snoozed *{task.title}* by {hours}h."

        # Answer callback query + send confirmation
        if bot_token and cb_id:
            try:
                with httpx.Client(timeout=5.0) as client:
                    client.post(f"https://api.telegram.org/bot{bot_token}/answerCallbackQuery", json={"callback_query_id": cb_id})
            except Exception:
                pass
        if chat_id:
            notifier.send_text(reply_msg, chat_id=chat_id, bot_token=bot_token)
        return True

    # 2. Handle Slash Commands
    msg_obj = update.get("message") or update.get("channel_post")
    if not msg_obj:
        return False

    chat_id = str(msg_obj.get("chat", {}).get("id", ""))
    text = (msg_obj.get("text") or "").strip()

    # Auto-register chat_id only if not already claimed by another user
    if chat_id and msg_obj.get("chat", {}).get("type") == "private" and not user.telegram_chat_id:
        claimed = db.query(User).filter(User.telegram_chat_id == chat_id).first()
        if not claimed:
            user.telegram_chat_id = chat_id
            db.commit()
            logger.info(f"Registered user.telegram_chat_id={chat_id}")

    if not text.startswith("/"):
        return False

    cmd_parts = text.split()
    cmd = cmd_parts[0].split("@")[0].lower()

    if cmd == "/login":
        if msg_obj.get("chat", {}).get("type") != "private":
            notifier.send_text("⚠️ For privacy, please send `/login <email> <password>` in a private DM with me.", chat_id=chat_id, bot_token=bot_token)
            return True
        if len(cmd_parts) < 3:
            notifier.send_text("Usage: `/login your@email.com your_password`", chat_id=chat_id, bot_token=bot_token)
            return True
        login_email = cmd_parts[1].strip().lower()
        login_pw = " ".join(cmd_parts[2:])
        target = db.query(User).filter(User.email.ilike(login_email)).first()
        if not target or not verify_password(login_pw, target.password_hash):
            notifier.send_text("❌ Invalid email or password.", chat_id=chat_id, bot_token=bot_token)
            return True
        _link_telegram_chat(db, target, chat_id)
        notifier.send_text(
            f"✅ *Logged in & Linked!*\n\n"
            f"👤 Account: *{target.full_name or target.email}* (`{target.email}`)\n"
            f"🎓 Role: `{(target.role or 'student').upper()}`\n\n"
            "All deadlines, reminders, and Google Calendar syncs from this chat now go to your personal account!",
            chat_id=chat_id,
            bot_token=bot_token
        )
        return True

    if cmd == "/whoami":
        notifier.send_text(
            f"👤 *Linked Account:* *{user.full_name or user.email}*\n"
            f"📧 Email: `{user.email}`\n"
            f"🎓 Role: `{(user.role or 'student').upper()}`\n"
            f"⚙️ Mode: `{user.mode.upper()}`",
            chat_id=chat_id,
            bot_token=bot_token
        )
        return True

    if cmd in ("/start", "/connect"):
        # Support 1-click dashboard deep link: /start link_<sig>_<user_id>
        if len(cmd_parts) >= 2 and cmd_parts[1].startswith("link_"):
            linked_uid = verify_telegram_link_code(cmd_parts[1])
            if linked_uid:
                target = db.query(User).filter_by(id=linked_uid).first()
                if target:
                    _link_telegram_chat(db, target, chat_id)
                    notifier.send_text(
                        f"✅ *Telegram Linked to {target.full_name or target.email}!*\n\n"
                        f"📧 `{target.email}` (`{(target.role or 'student').upper()}`)\n"
                        "Send any deadline message here and I will sync it to your personal calendar & reminders!",
                        chat_id=chat_id,
                        bot_token=bot_token
                    )
                    return True
            notifier.send_text("⚠️ Link invalid. Open the web dashboard → Connectors to generate a fresh link, or use `/login <email> <password>`.", chat_id=chat_id, bot_token=bot_token)
            return True

        claimed = db.query(User).filter(User.telegram_chat_id == chat_id).first()
        if not claimed:
            user.telegram_chat_id = chat_id
            db.commit()
        notifier.send_text(
            "👋 *Universal Deadline Agent Connected!*\n\n"
            f"👤 Linked Account: `{user.email}` (`{(user.role or 'student').upper()}`)\n"
            f"Current Mode: `{user.mode.upper()}`\n"
            "Forward messages, files, or add me to groups. I will extract deadlines, sync your calendar, and remind you.\n\n"
            "Commands:\n"
            "/login `<email> <password>` - Switch/link your student account\n"
            "/whoami - Show linked account\n"
            "/upcoming - Next deadlines\n"
            "/today - Today's items\n"
            "/done `<id>` - Mark done\n"
            "/snooze `<id>` `2h` - Snooze\n"
            "/mode `<autopilot|ask_first|digest>` - Switch mode\n"
            "/sources - Connected sources",
            chat_id=chat_id,
            bot_token=bot_token
        )
        return True

    if cmd == "/upcoming":
        tasks = (
            db.query(TaskModel)
            .filter(TaskModel.user_id == user.id, TaskModel.status == "open")
            .order_by(TaskModel.due_at.asc())
            .limit(10)
            .all()
        )
        if not tasks:
            notifier.send_text("🎉 No upcoming deadlines!", chat_id=chat_id, bot_token=bot_token)
        else:
            lines = ["📅 *Upcoming Deadlines:*\n"]
            for t in tasks:
                due_s = t.due_at.strftime("%d %b %I:%M %p") if t.due_at else "TBD"
                lines.append(f"• `{t.id[:6]}` *{t.title}* — `{due_s}`")
            notifier.send_text("\n".join(lines), chat_id=chat_id, bot_token=bot_token)
        return True

    if cmd == "/today":
        now = datetime.utcnow()
        end_of_day = now.replace(hour=23, minute=59, second=59)
        tasks = (
            db.query(TaskModel)
            .filter(
                TaskModel.user_id == user.id,
                TaskModel.status == "open",
                TaskModel.due_at <= end_of_day
            )
            .order_by(TaskModel.due_at.asc())
            .all()
        )
        if not tasks:
            notifier.send_text("✨ Nothing due today!", chat_id=chat_id, bot_token=bot_token)
        else:
            lines = ["📌 *Today's Items:*\n"]
            for t in tasks:
                due_s = t.due_at.strftime("%I:%M %p") if t.due_at else "All day"
                lines.append(f"• `{t.id[:6]}` *{t.title}* — `{due_s}`")
            notifier.send_text("\n".join(lines), chat_id=chat_id, bot_token=bot_token)
        return True

    if cmd == "/done" and len(cmd_parts) >= 2:
        prefix = cmd_parts[1]
        task = db.query(TaskModel).filter(TaskModel.user_id == user.id, TaskModel.id.startswith(prefix)).first()
        if task:
            task.status = "done"
            db.commit()
            notifier.send_text(f"✅ Marked *{task.title}* as done!", chat_id=chat_id, bot_token=bot_token)
        else:
            notifier.send_text(f"❌ Task starting with `{prefix}` not found.", chat_id=chat_id, bot_token=bot_token)
        return True

    if cmd == "/snooze" and len(cmd_parts) >= 2:
        prefix = cmd_parts[1]
        hours = 2
        if len(cmd_parts) >= 3:
            try:
                hours = int(cmd_parts[2].lower().replace("h", ""))
            except Exception:
                hours = 2
        task = db.query(TaskModel).filter(TaskModel.user_id == user.id, TaskModel.id.startswith(prefix)).first()
        if task and task.due_at:
            task.due_at += timedelta(hours=hours)
            db.commit()
            notifier.send_text(f"⏰ Snoozed *{task.title}* by {hours}h.", chat_id=chat_id, bot_token=bot_token)
        else:
            notifier.send_text(f"❌ Task starting with `{prefix}` not found.", chat_id=chat_id, bot_token=bot_token)
        return True

    if cmd == "/mode" and len(cmd_parts) >= 2:
        new_mode = cmd_parts[1].lower()
        if new_mode in ("autopilot", "ask_first", "digest"):
            user.mode = new_mode
            db.commit()
            notifier.send_text(f"⚙️ Mode switched to `{new_mode}`.", chat_id=chat_id, bot_token=bot_token)
        else:
            notifier.send_text("Usage: `/mode autopilot` | `/mode ask_first` | `/mode digest`", chat_id=chat_id, bot_token=bot_token)
        return True

    if cmd == "/sources":
        conns = db.query(ConnectorModel).filter_by(user_id=user.id).all()
        if not conns:
            notifier.send_text("No external connectors configured yet.", chat_id=chat_id, bot_token=bot_token)
        else:
            lines = ["🔌 *Connected Sources:*\n"] + [f"• *{c.type}* (`{c.status}`)" for c in conns]
            notifier.send_text("\n".join(lines), chat_id=chat_id, bot_token=bot_token)
        return True

    return False
