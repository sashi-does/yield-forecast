import math
from typing import Generic, List, Literal, TypeVar

from pydantic import BaseModel, ConfigDict

T = TypeVar("T")

SortDir = Literal["asc", "desc"]


class ApiModel(BaseModel):
    model_config = ConfigDict(from_attributes=True, use_enum_values=True)


class Page(ApiModel, Generic[T]):
    items: List[T]
    total: int
    page: int
    page_size: int
    pages: int

    @classmethod
    def build(cls, items: List[T], total: int, page: int, page_size: int) -> "Page[T]":
        return cls(
            items=items,
            total=total,
            page=page,
            page_size=page_size,
            pages=max(1, math.ceil(total / page_size)) if page_size else 1,
        )


class Message(ApiModel):
    detail: str
