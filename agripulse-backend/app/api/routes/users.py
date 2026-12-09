from typing import List

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_admin
from app.core.errors import NotFoundError, WorkflowError
from app.db.session import get_db
from app.models import User
from app.schemas.auth import AdminUserUpdate, ProfileUpdate, UserOut
from app.services import auth_service

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me", response_model=UserOut)
def get_me(user: User = Depends(get_current_user)):
    return user


@router.patch("/me", response_model=UserOut)
def update_me(data: ProfileUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return auth_service.update_profile(db, user, data)


@router.get("", response_model=List[UserOut])
def list_users(_: User = Depends(require_admin), db: Session = Depends(get_db)):
    return db.scalars(select(User).order_by(User.full_name)).all()


@router.patch("/{user_id}", response_model=UserOut)
def admin_update_user(
    user_id: int, data: AdminUserUpdate, admin: User = Depends(require_admin), db: Session = Depends(get_db)
):
    target = db.get(User, user_id)
    if target is None:
        raise NotFoundError("User not found")
    if target.id == admin.id and (data.is_active is False or (data.role and data.role != admin.role)):
        raise WorkflowError("You cannot deactivate or change the role of your own account")
    for key, value in data.model_dump(exclude_unset=True).items():
        if value is not None:
            setattr(target, key, value)
    db.commit()
    db.refresh(target)
    return target
