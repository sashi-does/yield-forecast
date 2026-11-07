const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost"]);

export const normalizeBase = (input?: string) => {
  if (!input || input === "/") return "/";
  const segments = input
    .split("/")
    .map((segment) => segment.trim())
    .filter(Boolean);

  if (segments.some((segment) => !/^[A-Za-z0-9_-]+$/.test(segment))) {
    throw new Error("Invalid VITE_CONTEXT.");
  }

  return segments.length > 0 ? `/${segments.join("/")}` : "/";
};

export const normalizePort = (input: string | undefined, fallback: number) => {
  const candidate = `${input ?? ""}`.trim();
  if (!/^\d+$/.test(candidate)) {
    return fallback;
  }

  const parsed = Number.parseInt(candidate, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

export const normalizeHost = (input?: string) => {
  const candidate = `${input ?? ""}`.trim() || "127.0.0.1";
  if (!LOOPBACK_HOSTS.has(candidate)) {
    return "127.0.0.1";
  }
  return candidate;
};

export const normalizeAllowedHosts = (input?: string) => {
  if (!input) {
    return Array.from(LOOPBACK_HOSTS);
  }

  const allowedHosts = input
    .split(",")
    .map((host) => host.trim())
    .filter((host) => LOOPBACK_HOSTS.has(host));

  return allowedHosts.length > 0
    ? Array.from(new Set(allowedHosts))
    : Array.from(LOOPBACK_HOSTS);
};
