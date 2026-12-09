# AgriPulse Web — Field Risk & Yield Intelligence

React frontend for AgriPulse. It talks only to the AgriPulse FastAPI backend
(`pod-vertex-yield-forecasting-backend`), never to the database directly.

React 19 · TypeScript · Vite 8 · Tailwind v4 · TanStack Query · React Router · Recharts · Lucide ·
Vitest + Testing Library · Express (production static server) · pnpm

## Run locally

Requires Node 24 (see `.nvmrc`) and pnpm (the version is pinned by `packageManager`).

```bash
cp .env.example .env     # VITE_API_BASE_URL=http://localhost:8000/api
pnpm install
pnpm dev                 # http://localhost:5173
```

Start the backend first (see its README) and make sure its `CORS_ORIGINS` includes
`http://localhost:5173`.

### Demo Login Credentials

| Role | Email | Password |
|---|---|---|
| **Admin** | `admin@agripulse.dev` | `Admin@123456` |
| **Agronomist** | `maya.chen@agripulse.dev` | `Admin@123456` |
| **Field Manager** | `sam.patel@agripulse.dev` | `Admin@123456` |

Login URL: `http://localhost:5173/login`

| Command | Purpose |
|---|---|
| `pnpm build` | typecheck (`tsc -b`) + production build to `dist/` |
| `pnpm start` | serve `dist/` with `server.js` (Express, helmet CSP, SPA fallback) |
| `pnpm test` / `pnpm test:coverage` | Vitest (tests live in `src/test/`) |
| `pnpm typecheck` | TypeScript only |
| `pnpm lint` / `pnpm format` | Biome |

## Environment variables

| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | FastAPI base URL including `/api`, no trailing slash. Read at **build** time. Docker build arg `API_BASE_URL`, default `/yield-api/api`. |
| `VITE_CONTEXT` | URL sub-path the app is served under (Docker build arg `CONTEXT`; `/` locally). Sets Vite `base` and the router basename. |
| `PORT` | port for `server.js` (default `3005`) |

## Deployment notes

- The production server (`server.js`) sends a strict CSP: scripts, styles and fonts must be same-origin.
  That is why the Inter font is bundled via `@fontsource/inter` and the pre-paint theme script lives in
  `public/theme-init.js` instead of inline in `index.html`.
- The CSP's `connect-src 'self'` means the browser can only call an API on the **same origin** as the
  frontend (e.g. both behind one ingress host, API at `/<backend-context>/api`).

## Project layout

```text
src/
  api/         typed endpoint clients + query keys
  config/      env (VITE_API_BASE_URL)
  lib/         api-client (auth header, 401 handling, errors), formatting, labels, validation
  context/     Auth, Preferences (theme/score format), Toasts
  components/  ui/ (Button, Card, DataTable, Modal, Filters…), risk/, charts/, layout/
  pages/       one folder per section
  test/        Vitest tests
public/        favicon, theme-init.js
server.js      production static server
```
