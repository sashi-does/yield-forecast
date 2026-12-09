# ==============================
# Builder Stage
# ==============================
# Debian (glibc) images: snowflake-connector-python ships manylinux wheels only, no musl.
FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim AS builder

WORKDIR /app

# Copy dependency and package metadata files required by hatchling
COPY pyproject.toml uv.lock README.md ./
COPY app ./app

# Install runtime dependencies from uv.lock for reproducible builds
RUN uv sync --frozen --no-dev


# ==============================
# Runtime Stage
# ==============================
FROM python:3.12-slim-bookworm AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# Backward-compatible env names
ENV CONTEXT="" \
    PORT=8000

WORKDIR /app

# Create restricted non-root user with fixed UID/GID for Kubernetes compatibility
RUN groupadd --system --gid 1001 calibo \
    && useradd --system --uid 1001 --gid calibo \
       --home-dir /app --no-create-home \
       --shell /usr/sbin/nologin calibo

# Copy virtual environment from builder
COPY --from=builder --chown=calibo:calibo /app/.venv /app/.venv

# Copy application source
COPY --from=builder --chown=calibo:calibo /app/app /app/app

# Restrictive application permissions: readable/executable, not writable
RUN chmod 755 /app \
    && find /app/app -type d -exec chmod 755 {} \; \
    && find /app/app -name "*.py" -exec chmod 644 {} \;

# Use virtual environment
ENV PATH="/app/.venv/bin:$PATH"

# Switch to non-root user
USER calibo

# Production command
CMD ["sh", "-c", "exec gunicorn app.main:app -k uvicorn.workers.UvicornWorker --bind 0.0.0.0:${PORT:-8000} --workers ${WEB_CONCURRENCY:-2} --timeout ${GUNICORN_TIMEOUT:-60}"]
