import express from "express";
import helmet from "helmet";
import fs from "node:fs";
import path from "node:path";
import rateLimit from "express-rate-limit";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

const DEFAULT_PORT = 3005;
const resolvePort = (input) => {
  const parsed = Number.parseInt(`${input ?? DEFAULT_PORT}`.trim(), 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_PORT;
};

const normalizeContext = (input) => {
  if (!input || input === "/") return "/";
  const trimmed = input.trim();
  const normalized = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  const sanitized = normalized.replace(/\/+$/, "");
  if (!/^\/[a-zA-Z0-9/_-]*$/.test(sanitized)) {
    throw new Error("Invalid VITE_CONTEXT.");
  }
  return sanitized;
};

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const distPath = path.join(__dirname, "dist");

// Asset URLs in index.html are baked in at build time, so the build context is
// authoritative. A different runtime VITE_CONTEXT would make every asset
// request fall through to the SPA fallback and return HTML.
const readBuildContext = () => {
  try {
    const raw = fs.readFileSync(path.join(distPath, "context.json"), "utf8");
    return JSON.parse(raw).context;
  } catch {
    return undefined;
  }
};

const PORT = resolvePort(process.env.PORT);
const buildContext = readBuildContext();
const runtimeContext = process.env.VITE_CONTEXT;
const CONTEXT = normalizeContext(buildContext ?? runtimeContext ?? "/");

if (
  buildContext !== undefined &&
  runtimeContext !== undefined &&
  normalizeContext(runtimeContext) !== CONTEXT
) {
  console.warn(
    `[server] VITE_CONTEXT "${runtimeContext}" differs from build context "${CONTEXT}"; using build context.`,
  );
}
const contextForRegex = CONTEXT === "/" ? "" : CONTEXT;

app.disable("x-powered-by");
app.set("trust proxy", 1);

app.use(
  helmet({
    crossOriginOpenerPolicy: { policy: "same-origin" },
    frameguard: { action: "deny" },
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "blob:"],
        connectSrc: ["'self'", "ws:", "wss:"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: null,
      },
    },
    hsts:
      process.env.NODE_ENV === "production"
        ? { maxAge: 31536000, includeSubDomains: true }
        : false,
    referrerPolicy: { policy: "no-referrer" },
  })
);

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
});

app.use(limiter);

// This service is read-only; rejecting mutating methods prevents CSRF abuse.
app.use((req, res, next) => {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    return res.status(405).json({ error: "Method not allowed." });
  }
  return next();
});

// Serve static assets
app.use(
  CONTEXT,
  express.static(distPath, {
    dotfiles: "deny",
    index: false,
    redirect: false,
  }),
);

// SPA fallback using RegExp (NO path-to-regexp parsing)
app.get(new RegExp(`^${escapeRegExp(contextForRegex)}(?:/.*)?$`), (_, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.sendFile(path.join(distPath, "index.html"));
});

app.use((error, _req, res, next) => {
  console.error("[server] Unhandled error.");
  if (res.headersSent) {
    return next(error);
  }
  return res.status(500).json({ error: "Internal server error." });
});

app.listen(PORT, () => {
  console.log("[server] Listening.");
});
