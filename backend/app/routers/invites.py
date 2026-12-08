import hashlib
import secrets
from datetime import timedelta

from fastapi import APIRouter, HTTPException, Request
from sqlalchemy import select, update

from app.db.base import utcnow
from app.dependencies import DB, CurrentUser
from app.i18n.translator import response
from app.models import ProjectInvite, ProjectMember, User
from app.schemas import InviteAccept, InviteCreate
from app.services.permissions import membership, require_role
from app.services.serialization import invite_data

router = APIRouter(prefix="/projects/{project_id}/invites", tags=["Invites"])


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


@router.get("")
def list_invites(project_id: int, db: DB, user: CurrentUser):
    require_role(membership(db, project_id, user), "OWNER", "ADMIN")
    rows = db.scalars(
        select(ProjectInvite)
        .where(ProjectInvite.project_id == project_id, ProjectInvite.status == "PENDING")
        .order_by(ProjectInvite.created_at.desc())
    ).all()
    return {"items": [invite_data(row) for row in rows]}


@router.post("", status_code=201)
def create_invite(project_id: int, body: InviteCreate, request: Request, db: DB, user: CurrentUser):
    actor = membership(db, project_id, user, lock=True)
    require_role(actor, "OWNER", "ADMIN")
    if body.role == "ADMIN":
        require_role(actor, "OWNER")
    email = str(body.email).lower()
    target = db.scalar(select(User).where(User.email == email, User.is_active.is_(True)))
    if target and db.scalar(select(ProjectMember.id).where(ProjectMember.project_id == project_id, ProjectMember.user_id == target.id)):
        raise HTTPException(409, "CONFLICT")
    db.execute(update(ProjectInvite).where(ProjectInvite.project_id == project_id, ProjectInvite.email == email, ProjectInvite.status == "PENDING").values(status="REVOKED"))
    raw = secrets.token_urlsafe(48)
    invite = ProjectInvite(project_id=project_id, invited_by_id=user.id, email=email, role=body.role, token_hash=_hash(raw), expires_at=utcnow() + timedelta(days=7))
    db.add(invite)
    db.flush()
    return response(request, "INVITE_CREATED", {**invite_data(invite), "token": raw})


@router.delete("/{invite_id}")
def revoke_invite(project_id: int, invite_id: int, request: Request, db: DB, user: CurrentUser):
    require_role(membership(db, project_id, user, lock=True), "OWNER", "ADMIN")
    invite = db.scalar(select(ProjectInvite).where(ProjectInvite.id == invite_id, ProjectInvite.project_id == project_id, ProjectInvite.status == "PENDING"))
    if not invite:
        raise HTTPException(404, "NOT_FOUND")
    invite.status = "REVOKED"
    db.flush()
    return response(request, "INVITE_REVOKED")


accept_router = APIRouter(prefix="/invites", tags=["Invites"])


@accept_router.post("/accept")
def accept_invite(body: InviteAccept, request: Request, db: DB, user: CurrentUser):
    invite = db.scalar(select(ProjectInvite).where(ProjectInvite.token_hash == _hash(body.token), ProjectInvite.status == "PENDING"))
    if not invite or invite.expires_at <= utcnow():
        raise HTTPException(404, "NOT_FOUND")
    if invite.email != user.email.lower():
        raise HTTPException(403, "FORBIDDEN")
    if db.scalar(select(ProjectMember.id).where(ProjectMember.project_id == invite.project_id, ProjectMember.user_id == user.id)):
        invite.status = "ACCEPTED"
    else:
        db.add(ProjectMember(project_id=invite.project_id, user_id=user.id, role=invite.role))
        invite.status = "ACCEPTED"
    invite.accepted_at = utcnow()
    db.flush()
    return response(request, "INVITE_ACCEPTED", {"project_id": invite.project_id})
