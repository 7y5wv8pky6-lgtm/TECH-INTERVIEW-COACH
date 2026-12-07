import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/**
 * Content-Security-Policy, injected as a <meta> tag in PRODUCTION builds only.
 * `connect-src 'self'` makes the browser itself refuse any request that is not same-origin,
 * so the client physically cannot call an AI provider, database or external API (CLAUDE.md §2.2).
 * Not applied in dev because Vite's React Fast Refresh needs an inline script.
 * (frame-ancestors is not supported in <meta>; X-Frame-Options in netlify.toml covers it.)
 */
export const CSP = [
  "default-src 'self'",
  "connect-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

function cspMeta(): Plugin {
  return {
    name: "csp-meta",
    apply: "build",
    transformIndexHtml: () => [
      { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: CSP }, injectTo: "head-prepend" },
    ],
  };
}

// Only variables prefixed VITE_ reach the browser bundle. Never put secrets behind that prefix (CLAUDE.md §2.3).
export default defineConfig({
  plugins: [react(), cspMeta()],
  server: {
    port: 5173,
    strictPort: true,
    // Allow importing the shared contract from ../shared
    fs: { allow: [".."] },
  },
  build: {
    outDir: "dist",
    sourcemap: false,
  },
});
