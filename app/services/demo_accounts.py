"""One-click demo accounts (one per role) for local testing.

Enabled by default (DEMO_LOGIN_ENABLED=false turns it off). Accounts are created on first use and
only these three emails are ever touched — other users' passwords never change.
"""

import secrets
from typing import Dict, List, NamedTuple

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import NotFoundError
from app.core.security import hash_password
from app.db.base import utcnow
from app.models import User, UserSettings
from app.models.enums import UserRole
from app.schemas.auth import TokenResponse
from app.services.auth_service import _issue_token, get_user_by_email


class DemoAccount(NamedTuple):
    role: UserRole
    full_name: str
    email: str
    description: str


DEMO_ACCOUNTS: Dict[UserRole, DemoAccount] = {
    UserRole.ADMIN: DemoAccount(
        UserRole.ADMIN, "Demo Admin", "demo.admin@agripulse.dev", "Users, Snowflake sync, everything"
    ),
    UserRole.AGRONOMIST: DemoAccount(
        UserRole.AGRONOMIST, "Demo Agronomist", "demo.agronomist@agripulse.dev", "Review and decide on investigations"
    ),
    UserRole.FIELD_MANAGER: DemoAccount(
        UserRole.FIELD_MANAGER, "Demo Field Manager", "demo.manager@agripulse.dev", "Monitor fields, alerts, investigate"
    ),
}


def enabled() -> bool:
    return get_settings().demo_login_enabled


def list_accounts() -> List[DemoAccount]:
    return list(DEMO_ACCOUNTS.values()) if enabled() else []


def demo_login(db: Session, role: UserRole) -> TokenResponse:
    if not enabled():
        raise NotFoundError("Demo sign-in is disabled", code="demo_disabled")
    account = DEMO_ACCOUNTS[role]
    user = get_user_by_email(db, account.email)
    if user is None:
        password = get_settings().demo_user_password or secrets.token_urlsafe(16)  # noqa: S105
        user = User(
            full_name=account.full_name,
            email=account.email,
            password_hash=hash_password(password),
            role=account.role,
        )
        user.settings = UserSettings()
        db.add(user)
    # Keep the demo account usable even if someone changed its role or deactivated it.
    user.role = account.role
    user.is_active = True
    user.last_login_at = utcnow()
    db.commit()
    db.refresh(user)
    return _issue_token(user)
