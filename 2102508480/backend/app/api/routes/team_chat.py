from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Set
from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from pydantic import BaseModel
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, get_team_membership
from app.core.config import get_settings
from app.core.security import decode_access_token
from app.database.session import get_db
from app.models.collaboration import TeamChatReadReceipt, TeamMessage
from app.models.team import TeamMember
from app.models.user import User
from app.schemas.collaboration import (
    MarkReadRequest,
    ReadReceiptOut,
    ReplyPreviewOut,
    TeamMessageCreate,
    TeamMessageOut,
)
from app.utils.notifications import create_notification

router = APIRouter(tags=["Team Communication"])


class CallInviteRequest(BaseModel):
    mode: str = "video"
    target_user_id: Optional[str] = None


class TeamConnectionManager:
    """In-memory WebSocket connection registry for real-time team chat & WebRTC call signaling."""

    def __init__(self):
        # team_id -> user_id -> set of active WebSocket connections
        self.connections: Dict[str, Dict[str, Set[WebSocket]]] = defaultdict(lambda: defaultdict(set))
        # team_id -> user_id -> participant dict
        self.active_calls: Dict[str, Dict[str, dict]] = defaultdict(dict)
        # team_id -> list of recent call invite dicts (expires after 45s) for REST fallback
        self.recent_invites: Dict[str, List[dict]] = defaultdict(list)

    async def connect(self, team_id: str, user_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self.connections[team_id][user_id].add(websocket)
        await self.broadcast_presence(team_id)

    async def disconnect(self, team_id: str, user_id: str, websocket: WebSocket) -> None:
        user_sockets = self.connections.get(team_id, {}).get(user_id)
        if user_sockets and websocket in user_sockets:
            user_sockets.remove(websocket)
        if user_sockets is not None and len(user_sockets) == 0:
            self.connections[team_id].pop(user_id, None)
            if user_id in self.active_calls.get(team_id, {}):
                self.active_calls[team_id].pop(user_id, None)
                await self.broadcast_to_team(
                    team_id,
                    {
                        "type": "call_peer_left",
                        "user_id": user_id,
                        "call_participants": list(self.active_calls.get(team_id, {}).values()),
                    },
                )
        if not self.connections.get(team_id):
            self.connections.pop(team_id, None)
            if not self.active_calls.get(team_id):
                self.active_calls.pop(team_id, None)
        else:
            await self.broadcast_presence(team_id)

    def online_user_ids(self, team_id: str) -> List[str]:
        return list(self.connections.get(team_id, {}).keys())

    def record_invite(self, team_id: str, from_user: dict, mode: str, target_user_id: Optional[str]) -> None:
        now = datetime.now(timezone.utc)
        cutoff = now - timedelta(seconds=45)
        self.recent_invites[team_id] = [
            inv for inv in self.recent_invites.get(team_id, [])
            if inv["created_at"] > cutoff and inv["from_user"]["user_id"] != from_user["user_id"]
        ]
        self.recent_invites[team_id].append(
            {
                "team_id": team_id,
                "from_user": from_user,
                "mode": mode,
                "target_user_id": target_user_id,
                "created_at": now,
            }
        )

    def get_pending_invite_for(self, team_id: str, user_id: str) -> Optional[dict]:
        now = datetime.now(timezone.utc)
        cutoff = now - timedelta(seconds=45)
        fresh = [inv for inv in self.recent_invites.get(team_id, []) if inv["created_at"] > cutoff]
        self.recent_invites[team_id] = fresh
        for inv in reversed(fresh):
            if inv["from_user"]["user_id"] == user_id:
                continue
            if inv["target_user_id"] is None or inv["target_user_id"] == user_id:
                return {
                    "team_id": inv["team_id"],
                    "from_user": inv["from_user"],
                    "mode": inv["mode"],
                }
        return None

    async def send_to_user(self, team_id: str, user_id: str, payload: dict) -> None:
        sockets = list(self.connections.get(team_id, {}).get(user_id, set()))
        for ws in sockets:
            try:
                await ws.send_json(payload)
            except Exception:
                pass

    async def broadcast_to_team(self, team_id: str, payload: dict, exclude_user_id: Optional[str] = None) -> None:
        members = self.connections.get(team_id, {})
        for uid, sockets in list(members.items()):
            if exclude_user_id and uid == exclude_user_id:
                continue
            for ws in list(sockets):
                try:
                    await ws.send_json(payload)
                except Exception:
                    pass

    async def broadcast_presence(self, team_id: str) -> None:
        await self.broadcast_to_team(
            team_id,
            {
                "type": "presence",
                "online_users": self.online_user_ids(team_id),
                "call_participants": list(self.active_calls.get(team_id, {}).values()),
            },
        )


manager = TeamConnectionManager()


def _serialize_message(msg: TeamMessage) -> TeamMessageOut:
    reply_preview = None
    if msg.reply_to:
        reply_preview = ReplyPreviewOut(
            id=msg.reply_to.id,
            sender_name=msg.reply_to.sender.full_name if msg.reply_to.sender else "Teammate",
            message_type=msg.reply_to.message_type,
            content=msg.reply_to.content,
            gif_url=msg.reply_to.gif_url,
        )
    return TeamMessageOut(
        id=msg.id,
        team_id=msg.team_id,
        sender_id=msg.sender_id,
        sender_name=msg.sender.full_name if msg.sender else "Teammate",
        sender_avatar=msg.sender.avatar_url if msg.sender else None,
        recipient_id=msg.recipient_id,
        reply_to_id=msg.reply_to_id,
        reply_to=reply_preview,
        message_type=msg.message_type,
        content=msg.content,
        gif_url=msg.gif_url,
        created_at=msg.created_at,
    )


@router.get("/team-chat/{team_id}/messages", response_model=List[TeamMessageOut])
def list_team_messages(
    team_id: str,
    dm_user_id: Optional[str] = Query(None),
    limit: int = Query(80, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    get_team_membership(db, team_id, current_user.id)

    query = (
        db.query(TeamMessage)
        .options(
            joinedload(TeamMessage.sender),
            joinedload(TeamMessage.reply_to).joinedload(TeamMessage.sender),
        )
        .filter(TeamMessage.team_id == team_id)
    )
    if dm_user_id:
        query = query.filter(
            or_(
                and_(TeamMessage.sender_id == current_user.id, TeamMessage.recipient_id == dm_user_id),
                and_(TeamMessage.sender_id == dm_user_id, TeamMessage.recipient_id == current_user.id),
            )
        )
    else:
        query = query.filter(TeamMessage.recipient_id.is_(None))

    rows = query.order_by(TeamMessage.created_at.desc()).limit(limit).all()
    rows.reverse()
    return [_serialize_message(r) for r in rows]


@router.post("/team-chat/{team_id}/messages", response_model=TeamMessageOut, status_code=status.HTTP_201_CREATED)
async def send_team_message(
    team_id: str,
    payload: TeamMessageCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    get_team_membership(db, team_id, current_user.id)

    clean_content = payload.content.strip()
    clean_gif_url = payload.gif_url.strip() if payload.gif_url else None
    if payload.message_type == "gif":
        if not clean_gif_url or not clean_gif_url.startswith(("https://", "http://")):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="A valid GIF URL is required.")
        if not clean_content:
            clean_content = "Sent a GIF"
    elif not clean_content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Message content cannot be empty.")

    if payload.recipient_id:
        recipient_member = (
            db.query(TeamMember)
            .filter(TeamMember.team_id == team_id, TeamMember.user_id == payload.recipient_id)
            .first()
        )
        if not recipient_member:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Recipient is not in this team.")

    if payload.reply_to_id:
        reply_target = (
            db.query(TeamMessage)
            .filter(TeamMessage.id == payload.reply_to_id, TeamMessage.team_id == team_id)
            .first()
        )
        if not reply_target:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Original message to reply to was not found.")

    msg = TeamMessage(
        team_id=team_id,
        sender_id=current_user.id,
        recipient_id=payload.recipient_id,
        reply_to_id=payload.reply_to_id,
        message_type=payload.message_type,
        content=clean_content,
        gif_url=clean_gif_url,
    )
    db.add(msg)

    if payload.recipient_id and payload.recipient_id != current_user.id and payload.message_type in ("text", "gif"):
        create_notification(
            db,
            user_id=payload.recipient_id,
            notif_type="team_message",
            title=f"Message from {current_user.full_name}",
            message=msg.content[:140],
            link=f"/chat?teamId={team_id}&dm={current_user.id}",
        )

    db.commit()
    loaded = (
        db.query(TeamMessage)
        .options(
            joinedload(TeamMessage.sender),
            joinedload(TeamMessage.reply_to).joinedload(TeamMessage.sender),
        )
        .filter(TeamMessage.id == msg.id)
        .first()
    )
    out = _serialize_message(loaded)
    event_payload = {"type": "chat_message", "message": out.model_dump(mode="json")}

    if payload.recipient_id:
        await manager.send_to_user(team_id, current_user.id, event_payload)
        if payload.recipient_id != current_user.id:
            await manager.send_to_user(team_id, payload.recipient_id, event_payload)
    else:
        await manager.broadcast_to_team(team_id, event_payload)

    return out


@router.get("/team-chat/{team_id}/receipts", response_model=List[ReadReceiptOut])
def get_read_receipts(
    team_id: str,
    dm_user_id: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    get_team_membership(db, team_id, current_user.id)

    if dm_user_id:
        rows = (
            db.query(TeamChatReadReceipt)
            .options(joinedload(TeamChatReadReceipt.user))
            .filter(
                TeamChatReadReceipt.team_id == team_id,
                TeamChatReadReceipt.user_id == dm_user_id,
                TeamChatReadReceipt.chat_scope == f"dm:{current_user.id}",
            )
            .all()
        )
    else:
        rows = (
            db.query(TeamChatReadReceipt)
            .options(joinedload(TeamChatReadReceipt.user))
            .filter(
                TeamChatReadReceipt.team_id == team_id,
                TeamChatReadReceipt.chat_scope == "channel",
                TeamChatReadReceipt.user_id != current_user.id,
            )
            .all()
        )

    return [
        ReadReceiptOut(
            user_id=r.user_id,
            user_name=r.user.full_name if r.user else "Teammate",
            avatar_url=r.user.avatar_url if r.user else None,
            last_read_at=r.last_read_at,
        )
        for r in rows
    ]


@router.post("/team-chat/{team_id}/read", response_model=ReadReceiptOut)
async def mark_chat_read(
    team_id: str,
    payload: MarkReadRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    get_team_membership(db, team_id, current_user.id)
    chat_scope = f"dm:{payload.dm_user_id}" if payload.dm_user_id else "channel"
    now = datetime.now(timezone.utc)

    receipt = (
        db.query(TeamChatReadReceipt)
        .filter(
            TeamChatReadReceipt.team_id == team_id,
            TeamChatReadReceipt.user_id == current_user.id,
            TeamChatReadReceipt.chat_scope == chat_scope,
        )
        .first()
    )
    if receipt:
        receipt.last_read_at = now
    else:
        receipt = TeamChatReadReceipt(
            team_id=team_id,
            user_id=current_user.id,
            chat_scope=chat_scope,
            last_read_at=now,
        )
        db.add(receipt)

    db.commit()
    db.refresh(receipt)

    out = ReadReceiptOut(
        user_id=current_user.id,
        user_name=current_user.full_name,
        avatar_url=current_user.avatar_url,
        last_read_at=receipt.last_read_at,
    )
    event = {
        "type": "read_receipt",
        "team_id": team_id,
        "dm_user_id": payload.dm_user_id,
        "receipt": out.model_dump(mode="json"),
    }
    if payload.dm_user_id:
        await manager.send_to_user(team_id, payload.dm_user_id, event)
    else:
        await manager.broadcast_to_team(team_id, event, exclude_user_id=current_user.id)

    return out


@router.post("/team-chat/{team_id}/call-invite", status_code=status.HTTP_200_OK)
async def send_call_invite_notification(
    team_id: str,
    payload: CallInviteRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    get_team_membership(db, team_id, current_user.id)
    mode = payload.mode if payload.mode in ("audio", "video") else "video"
    user_info = {
        "user_id": current_user.id,
        "full_name": current_user.full_name,
        "avatar_url": current_user.avatar_url,
    }

    manager.record_invite(team_id, user_info, mode, payload.target_user_id)

    if payload.target_user_id:
        target_ids = [payload.target_user_id] if payload.target_user_id != current_user.id else []
    else:
        target_ids = [
            tm.user_id
            for tm in db.query(TeamMember).filter(TeamMember.team_id == team_id).all()
            if tm.user_id != current_user.id
        ]

    for uid in target_ids:
        create_notification(
            db,
            user_id=uid,
            notif_type="incoming_call",
            title=f"Incoming {mode} call from {current_user.full_name}",
            message=f"{current_user.full_name} is calling in Team Chat. Click to join.",
            link=f"/chat?teamId={team_id}",
        )
    db.commit()

    invite_event = {
        "type": "call_invite",
        "team_id": team_id,
        "from_user": user_info,
        "mode": mode,
    }
    if payload.target_user_id:
        await manager.send_to_user(team_id, payload.target_user_id, invite_event)
    else:
        await manager.broadcast_to_team(team_id, invite_event, exclude_user_id=current_user.id)

    return {"notified_count": len(target_ids)}


@router.get("/team-chat/ice-servers")
def get_ice_servers(current_user: User = Depends(get_current_user)):
    """Return WebRTC STUN + optional TURN relay configuration for cross-WiFi calls."""
    settings = get_settings()
    servers: List[Dict[str, Any]] = [
        {"urls": ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"]},
        {"urls": ["stun:stun1.l.google.com:19302", "stun:stun2.l.google.com:19302"]},
    ]
    if settings.turn_url_list:
        turn_entry: Dict[str, Any] = {"urls": settings.turn_url_list}
        if settings.TURN_USERNAME:
            turn_entry["username"] = settings.TURN_USERNAME
        if settings.TURN_CREDENTIAL:
            turn_entry["credential"] = settings.TURN_CREDENTIAL
        servers.append(turn_entry)
    return {"iceServers": servers, "turn_configured": bool(settings.turn_url_list)}


@router.get("/team-chat/{team_id}/online")
def get_team_online_status(
    team_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    get_team_membership(db, team_id, current_user.id)
    return {
        "online_users": manager.online_user_ids(team_id),
        "call_participants": list(manager.active_calls.get(team_id, {}).values()),
        "pending_invite": manager.get_pending_invite_for(team_id, current_user.id),
    }


@router.websocket("/ws/teams/{team_id}")
async def team_websocket(
    websocket: WebSocket,
    team_id: str,
    token: str = Query(...),
    db: Session = Depends(get_db),
):
    payload = decode_access_token(token)
    if not payload or "sub" not in payload:
        await websocket.close(code=4001)
        return

    user_id = str(payload["sub"])
    try:
        user = db.query(User).filter(User.id == user_id, User.is_active.is_(True)).first()
        membership = (
            db.query(TeamMember)
            .filter(TeamMember.team_id == team_id, TeamMember.user_id == user_id)
            .first()
        )
        if not user or not membership:
            await websocket.close(code=4003)
            return
        user_info = {
            "user_id": user.id,
            "full_name": user.full_name,
            "avatar_url": user.avatar_url,
        }
    finally:
        # Release DB connection before keeping WebSocket open
        db.close()

    await manager.connect(team_id, user_id, websocket)
    try:
        while True:
            data: Dict[str, Any] = await websocket.receive_json()
            msg_type = data.get("type")

            if msg_type == "ping":
                await websocket.send_json({"type": "pong"})

            elif msg_type == "typing":
                target_id = data.get("recipient_id")
                typing_event = {
                    "type": "typing",
                    "user_id": user_id,
                    "user_name": user_info["full_name"],
                    "recipient_id": target_id,
                    "is_typing": bool(data.get("is_typing", True)),
                }
                if target_id:
                    await manager.send_to_user(team_id, target_id, typing_event)
                else:
                    await manager.broadcast_to_team(team_id, typing_event, exclude_user_id=user_id)

            elif msg_type == "call_join":
                mode = data.get("mode", "video")
                participant = {
                    **user_info,
                    "mode": mode,
                    "audio": bool(data.get("audio", True)),
                    "video": bool(data.get("video", mode == "video")),
                }
                manager.active_calls[team_id][user_id] = participant
                await manager.broadcast_to_team(
                    team_id,
                    {
                        "type": "call_peer_joined",
                        "participant": participant,
                        "call_participants": list(manager.active_calls[team_id].values()),
                    },
                    exclude_user_id=user_id,
                )
                await manager.broadcast_presence(team_id)

            elif msg_type == "call_invite":
                target_id = data.get("target_user_id")
                mode = data.get("mode", "video")
                manager.record_invite(team_id, user_info, mode, target_id)
                invite_event = {
                    "type": "call_invite",
                    "team_id": team_id,
                    "from_user": user_info,
                    "mode": mode,
                }
                if target_id:
                    await manager.send_to_user(team_id, target_id, invite_event)
                else:
                    await manager.broadcast_to_team(team_id, invite_event, exclude_user_id=user_id)

            elif msg_type == "call_decline":
                target_id = data.get("target_user_id")
                decline_event = {
                    "type": "call_decline",
                    "from_user": user_info,
                }
                if target_id:
                    await manager.send_to_user(team_id, target_id, decline_event)

            elif msg_type == "call_leave":
                manager.active_calls.get(team_id, {}).pop(user_id, None)
                await manager.broadcast_to_team(
                    team_id,
                    {
                        "type": "call_peer_left",
                        "user_id": user_id,
                        "call_participants": list(manager.active_calls.get(team_id, {}).values()),
                    },
                    exclude_user_id=user_id,
                )
                await manager.broadcast_presence(team_id)

            elif msg_type == "media_state":
                if user_id in manager.active_calls.get(team_id, {}):
                    manager.active_calls[team_id][user_id]["audio"] = bool(data.get("audio", True))
                    manager.active_calls[team_id][user_id]["video"] = bool(data.get("video", False))
                await manager.broadcast_to_team(
                    team_id,
                    {
                        "type": "media_state",
                        "user_id": user_id,
                        "audio": bool(data.get("audio", True)),
                        "video": bool(data.get("video", False)),
                    },
                    exclude_user_id=user_id,
                )

            elif msg_type in ("webrtc_offer", "webrtc_answer", "webrtc_ice_candidate"):
                target_id = data.get("target_user_id")
                if target_id:
                    await manager.send_to_user(
                        team_id,
                        target_id,
                        {
                            "type": msg_type,
                            "from_user_id": user_id,
                            "from_user": user_info,
                            "sdp": data.get("sdp"),
                            "candidate": data.get("candidate"),
                        },
                    )
    except WebSocketDisconnect:
        await manager.disconnect(team_id, user_id, websocket)
    except Exception:
        await manager.disconnect(team_id, user_id, websocket)
