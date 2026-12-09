import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";
import {
  normalizeAllowedHosts,
  normalizeBase,
  normalizeHost,
  normalizePort,
} from "./vite.security";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");

  const port = normalizePort(process.env.PORT || env.VITE_PORT, 5173);
  const host = normalizeHost(process.env.HOST || env.VITE_HOST);
  const allowedHosts = normalizeAllowedHosts(env.VITE_ALLOWED_HOSTS || host);

  const base = normalizeBase(env.VITE_CONTEXT);

  // Record the base the bundle was built with so server.js serves assets from
  // the same prefix the HTML references, regardless of the runtime env.
  const emitContext: Plugin = {
    name: "emit-context",
    apply: "build",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "context.json",
        source: JSON.stringify({ context: base }),
      });
    },
  };

  return {
    plugins: [react(), tailwindcss(), emitContext],
    base,
    envPrefix: ["VITE_CONTEXT", "VITE_API_BASE_URL"],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },

    server: { host, port, allowedHosts },
  };
});
