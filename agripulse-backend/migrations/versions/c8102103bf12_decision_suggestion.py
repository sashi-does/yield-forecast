"""decision suggestion: record the suggested decision shown to the agronomist

Revision ID: c8102103bf12
Revises: e771b8a8317b
Create Date: 2026-10-07 20:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c8102103bf12'
down_revision: Union[str, None] = 'e771b8a8317b'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('decisions', sa.Column('suggested_action', sa.String(length=32), nullable=True))
    op.add_column('decisions', sa.Column('suggestion', sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column('decisions', 'suggestion')
    op.drop_column('decisions', 'suggested_action')
