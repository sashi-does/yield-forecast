# ---------- Builder Stage ----------
FROM node:24-alpine AS builder
WORKDIR /app

# Enable corepack (pnpm support)
RUN corepack enable

# Copy dependency files first (better layer caching)
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./

# Install dependencies deterministically and prefer pnpm's local store when the layer is reused.
RUN pnpm install --frozen-lockfile

# Copy remaining source files
COPY src ./src
COPY public ./public
COPY tsconfig.json tsconfig.app.json tsconfig.node.json tsconfig.test.json vite.config.ts vite.security.ts index.html server.js ./

# Keep build args after dependency install so CONTEXT/port changes do not invalidate pnpm install.
ARG CONTEXT="/"
ARG DEFAULT_PORT="3005"
# Same-origin path to the FastAPI backend (its context is /yield-api, routes under /api).
ARG API_BASE_URL="/yield-api/api"

ENV PORT=$DEFAULT_PORT
ENV VITE_CONTEXT=$CONTEXT
ENV VITE_API_BASE_URL=$API_BASE_URL

# Build the Vite app
RUN pnpm build


# ---------- Runner Stage ----------
FROM node:24-alpine AS runner
WORKDIR /app

# Create non-root user
RUN addgroup -g 10001 -S calibo \
 && adduser -u 10001 -S -G calibo -h /home/calibo calibo

ARG CONTEXT="/"

ENV NODE_ENV=production
ENV PORT=3005
# The deploy pipeline does not pass VITE_CONTEXT at runtime; keep it aligned with the build.
ENV VITE_CONTEXT=$CONTEXT

# Enable corepack
RUN corepack enable

# Copy only package files for prod install
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./

# Install production dependencies deterministically before pruning pnpm's runtime store.
RUN pnpm install --frozen-lockfile --production \
 && pnpm store prune

# Copy built app from builder
COPY --chown=calibo:calibo --from=builder /app/dist ./dist
COPY --chown=calibo:calibo --from=builder /app/server.js ./server.js

USER calibo

CMD ["node", "server.js"]
