from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Callable

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.errors import AuthError, ForbiddenError
from app.core.security import decode_access_token
from app.db.session import get_db
from app.models import User
from app.models.enums import UserRole
from app.services.auth_service import is_token_revoked

_bearer = HTTPBearer(auto_error=False)


@dataclass
class CurrentSession:
    user: User
    jti: str
    issued_at: datetime
    expires_at: datetime


def get_current_session(
    credentials: HTTPAuthorizationCredentials = Depends(_bearer),
    db: Session = Depends(get_db),
) -> CurrentSession:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise AuthError("Not authenticated", code="not_authenticated")
    try:
        payload = decode_access_token(credentials.credentials)
    except jwt.ExpiredSignatureError:
        raise AuthError("Session expired, please sign in again", code="token_expired")
    except jwt.PyJWTError:
        raise AuthError("Invalid authentication token", code="invalid_token")

    if is_token_revoked(db, payload["jti"]):
        raise AuthError("Session has been signed out", code="token_revoked")

    user = db.get(User, int(payload["sub"]))
    if user is None or not user.is_active:
        raise AuthError("User no longer has access", code="invalid_user")

    issued_at = datetime.fromtimestamp(payload["iat"], tz=timezone.utc)
    changed = user.password_changed_at
    if changed is not None:
        if changed.tzinfo is None:
            changed = changed.replace(tzinfo=timezone.utc)
        if issued_at < changed:
            raise AuthError("Password changed, please sign in again", code="token_stale")

    return CurrentSession(
        user=user,
        jti=payload["jti"],
        issued_at=issued_at,
        expires_at=datetime.fromtimestamp(payload["exp"], tz=timezone.utc),
    )


def get_current_user(session: CurrentSession = Depends(get_current_session)) -> User:
    return session.user


def require_roles(*roles: UserRole) -> Callable[..., User]:
    allowed = set(roles)

    def _checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in allowed:
            names = ", ".join(r.value.replace("_", " ").title() for r in roles)
            raise ForbiddenError(f"This action requires one of the following roles: {names}")
        return user

    return _checker


# Role model:
#   Field Manager - field operations: alerts, investigations, sending for review, implementing decisions
#   Agronomist    - expert review: starts and decides reviews, may add notes/observations to investigations
#   Admin         - everything, plus user management and the Snowflake sync
require_admin = require_roles(UserRole.ADMIN)
require_reviewer = require_roles(UserRole.AGRONOMIST, UserRole.ADMIN)
require_field_ops = require_roles(UserRole.FIELD_MANAGER, UserRole.ADMIN)
