from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.api.deps import CurrentSession, get_current_session, get_current_user
from app.db.session import get_db
from app.models import User
from app.schemas.auth import (
    ChangePasswordRequest,
    DemoAccountOut,
    DemoAccountsResponse,
    DemoLoginRequest,
    LoginRequest,
    MeResponse,
    RegisterRequest,
    SessionInfo,
    TokenResponse,
    UserOut,
)
from app.services import auth_service, demo_accounts

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(data: RegisterRequest, db: Session = Depends(get_db)):
    return auth_service.register(db, data)


@router.post("/login", response_model=TokenResponse)
def login(data: LoginRequest, db: Session = Depends(get_db)):
    return auth_service.login(db, data.email, data.password)


@router.get("/demo-accounts", response_model=DemoAccountsResponse)
def list_demo_accounts():
    """Demo accounts offered on the login page (empty unless DEMO_LOGIN_ENABLED=true)."""
    return DemoAccountsResponse(
        enabled=demo_accounts.enabled(),
        accounts=[DemoAccountOut(**a._asdict()) for a in demo_accounts.list_accounts()],
    )


@router.post("/demo-login", response_model=TokenResponse)
def demo_login(data: DemoLoginRequest, db: Session = Depends(get_db)):
    """Sign in as the demo account for a role (created on first use)."""
    return demo_accounts.demo_login(db, data.role)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(session: CurrentSession = Depends(get_current_session), db: Session = Depends(get_db)):
    auth_service.revoke_token(db, session.user.id, session.jti, session.expires_at)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/refresh", response_model=TokenResponse)
def refresh(session: CurrentSession = Depends(get_current_session), db: Session = Depends(get_db)):
    """Exchange a valid token for a new one; the old token is revoked."""
    token = auth_service.refresh(session.user)
    auth_service.revoke_token(db, session.user.id, session.jti, session.expires_at)
    return token


@router.get("/me", response_model=MeResponse)
def me(session: CurrentSession = Depends(get_current_session)):
    return MeResponse(
        user=UserOut.model_validate(session.user),
        session=SessionInfo(issued_at=session.issued_at, expires_at=session.expires_at),
    )


@router.post("/change-password", response_model=TokenResponse)
def change_password(
    data: ChangePasswordRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Changes the password and returns a fresh token; all previously issued tokens become invalid."""
    return auth_service.change_password(db, user, data)
