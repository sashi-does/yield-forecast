from sqlalchemy.orm import Session

from app.models import User, UserSettings
from app.schemas.settings import SettingsOut, SettingsUpdate


def get_or_create(db: Session, user: User) -> UserSettings:
    if user.settings is None:
        user.settings = UserSettings()
        db.commit()
        db.refresh(user)
    return user.settings


def get_settings(db: Session, user: User) -> SettingsOut:
    return SettingsOut.model_validate(get_or_create(db, user))


def update_settings(db: Session, user: User, data: SettingsUpdate) -> SettingsOut:
    settings = get_or_create(db, user)
    for key, value in data.model_dump(exclude_unset=True).items():
        if value is None and key != "dashboard_default_season":
            continue
        setattr(settings, key, value)
    db.commit()
    return SettingsOut.model_validate(settings)
