from datetime import datetime, timezone

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AuthError, ConflictError, ForbiddenError
from app.core.security import create_access_token, hash_password, verify_password
from app.db.base import utcnow
from app.models import RevokedToken, User, UserSettings
from app.models.enums import UserRole
from app.schemas.auth import ChangePasswordRequest, ProfileUpdate, RegisterRequest, TokenResponse, UserOut


def _issue_token(user: User) -> TokenResponse:
    token = create_access_token(user.id, user.role.value)
    return TokenResponse(access_token=token["token"], expires_at=token["expires_at"], user=UserOut.model_validate(user))


def get_user_by_email(db: Session, email: str):
    return db.scalar(select(User).where(func.lower(User.email) == email.lower()))


def register(db: Session, data: RegisterRequest) -> TokenResponse:
    if get_user_by_email(db, data.email):
        raise ConflictError("An account with this email already exists", code="email_taken")
    if data.role == UserRole.ADMIN:
        has_users = db.scalar(select(func.count(User.id))) > 0
        if has_users and not get_settings().allow_admin_self_registration:
            raise ForbiddenError("Admin accounts must be granted by an existing administrator")

    user = User(
        full_name=data.full_name,
        email=data.email.lower(),
        password_hash=hash_password(data.password),
        role=data.role,
        last_login_at=utcnow(),
    )
    user.settings = UserSettings()
    db.add(user)
    db.commit()
    db.refresh(user)
    return _issue_token(user)


def login(db: Session, email: str, password: str) -> TokenResponse:
    user = get_user_by_email(db, email.strip())
    # Registration already reveals whether an email exists, so a generic message here
    # only hid *why* sign-in failed (unknown account vs. wrong password).
    if user is None:
        verify_password(password, hash_password("timing-equaliser"))
        raise AuthError(
            "No account found for this email. Check the address or create an account.",
            code="account_not_found",
        )
    if not verify_password(password, user.password_hash):
        raise AuthError("Incorrect password for this account.", code="wrong_password")
    if not user.is_active:
        raise ForbiddenError("This account has been deactivated", code="inactive_user")
    user.last_login_at = utcnow()
    db.commit()
    return _issue_token(user)


def refresh(user: User) -> TokenResponse:
    """Issue a fresh token for an already authenticated session (sliding expiry)."""
    if not user.is_active:
        raise ForbiddenError("This account has been deactivated", code="inactive_user")
    return _issue_token(user)


def revoke_token(db: Session, user_id: int, jti: str, expires_at: datetime) -> None:
    db.execute(delete(RevokedToken).where(RevokedToken.expires_at < datetime.now(timezone.utc)))
    if db.get(RevokedToken, jti) is None:
        db.add(RevokedToken(jti=jti, user_id=user_id, expires_at=expires_at))
    db.commit()


def is_token_revoked(db: Session, jti: str) -> bool:
    return db.get(RevokedToken, jti) is not None


def change_password(db: Session, user: User, data: ChangePasswordRequest) -> TokenResponse:
    if not verify_password(data.current_password, user.password_hash):
        raise AuthError("Current password is incorrect", code="invalid_password")
    if verify_password(data.new_password, user.password_hash):
        raise ConflictError("New password must differ from the current one", code="password_reused")
    user.password_hash = hash_password(data.new_password)
    # Tokens issued before this instant become invalid (see deps.get_current_session).
    user.password_changed_at = utcnow().replace(microsecond=0)
    db.commit()
    return _issue_token(user)


def update_profile(db: Session, user: User, data: ProfileUpdate) -> User:
    if data.email and data.email.lower() != user.email:
        if get_user_by_email(db, data.email):
            raise ConflictError("An account with this email already exists", code="email_taken")
        user.email = data.email.lower()
    if data.full_name:
        user.full_name = data.full_name.strip()
    db.commit()
    db.refresh(user)
    return user
