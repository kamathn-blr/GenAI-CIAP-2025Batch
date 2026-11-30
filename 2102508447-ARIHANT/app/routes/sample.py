from __future__ import annotations

from fastapi import APIRouter, Depends
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User
from app.periods import today_for
from app.security import current_user
from app.services import sample as svc
from app.services.profile import get_profile

router = APIRouter()


@router.post("/sample/load")
def load(user: User = Depends(current_user), db: Session = Depends(get_db)):
    profile = get_profile(db, user.id)
    try:
        svc.load_sample_data(db, user.id, today_for(profile.timezone if profile else "Asia/Kolkata"))
    except ValueError:
        pass    # already has data (for example a double click): nothing to do
    return RedirectResponse("/dashboard", status_code=303)


@router.post("/sample/remove")
def remove(user: User = Depends(current_user), db: Session = Depends(get_db)):
    svc.remove_sample_data(db, user.id)
    return RedirectResponse("/history?month=all", status_code=303)
