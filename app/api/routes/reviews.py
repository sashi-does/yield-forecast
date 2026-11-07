from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_reviewer
from app.db.session import get_db
from app.models import User
from app.models.enums import ReviewStatus
from app.schemas.common import Page
from app.schemas.suggestion import ReviewSuggestion
from app.schemas.workflow import ReviewCounts, ReviewDecisionRequest, ReviewDetail, ReviewListItem
from app.services import review_service

router = APIRouter(prefix="/reviews", tags=["reviews"])


@router.get("", response_model=Page[ReviewListItem])
def list_reviews(
    status: Optional[ReviewStatus] = None,
    search: Optional[str] = Query(None, max_length=100),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return review_service.list_reviews(db, page, page_size, status, search)


@router.get("/counts", response_model=ReviewCounts)
def review_counts(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return review_service.counts(db)


@router.get("/{review_id}", response_model=ReviewDetail)
def get_review(review_id: int, _: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return review_service.detail(db, review_id)


@router.get("/{review_id}/suggestion", response_model=ReviewSuggestion)
def get_suggestion(review_id: int, _: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Advisory suggested decision: rules on the evidence + how similar past cases were decided."""
    return review_service.suggestion(db, review_id)


@router.post("/{review_id}/start", response_model=ReviewDetail)
def start_review(review_id: int, user: User = Depends(require_reviewer), db: Session = Depends(get_db)):
    return review_service.start(db, review_id, user)


@router.post("/{review_id}/decision", response_model=ReviewDetail)
def decide(
    review_id: int, data: ReviewDecisionRequest, user: User = Depends(require_reviewer), db: Session = Depends(get_db)
):
    return review_service.decide(db, review_id, data, user)
