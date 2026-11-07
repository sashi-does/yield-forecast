from datetime import datetime
from typing import Optional

from pydantic import EmailStr, Field, field_validator, model_validator

from app.models.enums import UserRole
from app.schemas.common import ApiModel

PASSWORD_MIN = 8


def _check_password_strength(value: str) -> str:
    if len(value) < PASSWORD_MIN:
        raise ValueError(f"Password must be at least {PASSWORD_MIN} characters")
    if not any(c.isalpha() for c in value) or not any(c.isdigit() for c in value):
        raise ValueError("Password must contain both letters and numbers")
    return value


class UserOut(ApiModel):
    id: int
    full_name: str
    email: str
    role: UserRole
    is_active: bool
    created_at: datetime
    last_login_at: Optional[datetime] = None


class RegisterRequest(ApiModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(max_length=128)
    confirm_password: str
    role: UserRole

    @field_validator("full_name")
    @classmethod
    def _strip_name(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 2:
            raise ValueError("Full name is required")
        return v

    @field_validator("password")
    @classmethod
    def _strength(cls, v: str) -> str:
        return _check_password_strength(v)

    @model_validator(mode="after")
    def _passwords_match(self) -> "RegisterRequest":
        if self.password != self.confirm_password:
            raise ValueError("Passwords do not match")
        return self


class LoginRequest(ApiModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class ChangePasswordRequest(ApiModel):
    current_password: str = Field(min_length=1)
    new_password: str = Field(max_length=128)
    confirm_password: str

    @field_validator("new_password")
    @classmethod
    def _strength(cls, v: str) -> str:
        return _check_password_strength(v)

    @model_validator(mode="after")
    def _passwords_match(self) -> "ChangePasswordRequest":
        if self.new_password != self.confirm_password:
            raise ValueError("Passwords do not match")
        return self


class SessionInfo(ApiModel):
    issued_at: datetime
    expires_at: datetime


class TokenResponse(ApiModel):
    access_token: str
    token_type: str = "bearer"
    expires_at: datetime
    user: UserOut


class MeResponse(ApiModel):
    user: UserOut
    session: SessionInfo


class ProfileUpdate(ApiModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    email: Optional[EmailStr] = None


class AdminUserUpdate(ApiModel):
    role: Optional[UserRole] = None
    is_active: Optional[bool] = None


class DemoAccountOut(ApiModel):
    role: UserRole
    full_name: str
    email: str
    description: str


class DemoAccountsResponse(ApiModel):
    enabled: bool
    accounts: list[DemoAccountOut]


class DemoLoginRequest(ApiModel):
    role: UserRole
