import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
// @ts-expect-error — plain ESM script without type declarations
import { checkArchitecture } from "../scripts/check-architecture.mjs";

const PROJECT_ROOT = resolve(__dirname, "..");
const VALID_TOML = readFileSync(join(PROJECT_ROOT, "netlify.toml"), "utf8");

let dirs: string[] = [];
afterEach(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
  dirs = [];
});

/** Builds a throwaway project tree from a { path: content } map. */
function fixture(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "tic-arch-"));
  dirs.push(root);
  const all = { "netlify.toml": VALID_TOML, "frontend/package.json": '{"dependencies":{"react":"18"}}', ...files };
  for (const [path, content] of Object.entries(all)) {
    const full = join(root, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content);
  }
  return root;
}

const check = (files: Record<string, string>): string[] => checkArchitecture(fixture(files));

describe("architecture guard (CLAUDE.md §2)", () => {
  it("passes on the real project", () => {
    expect(checkArchitecture(PROJECT_ROOT)).toEqual([]);
  });

  it("passes on a minimal valid tree", () => {
    expect(check({ "frontend/src/App.tsx": 'fetch("/api/health")' })).toEqual([]);
  });

  it("blocks AI / DB SDKs in frontend dependencies", () => {
    const v = check({ "frontend/package.json": '{"dependencies":{"openai":"4","pg":"8"}}' });
    expect(v.join("\n")).toMatch(/"openai"/);
    expect(v.join("\n")).toMatch(/"pg"/);
  });

  it("blocks importing an AI SDK from client code", () => {
    const v = check({ "frontend/src/ai.ts": 'import OpenAI from "openai";' });
    expect(v).toHaveLength(1);
    expect(v[0]).toMatch(/server-only package "openai"/);
  });

  it("blocks direct calls to external URLs from the browser", () => {
    const v = check({ "frontend/src/x.ts": 'fetch("https://api.openai.com/v1/chat/completions")' });
    expect(v[0]).toMatch(/absolute external URL/);
  });

  it("blocks client imports of backend code", () => {
    const v = check({ "frontend/src/x.ts": 'import { requireEnv } from "../../netlify/functions/_lib/env";' });
    expect(v[0]).toMatch(/imports backend code/);
  });

  it("blocks secret-looking VITE_ variables in client code and .env.example", () => {
    const v = check({
      "frontend/src/x.ts": "const k = import.meta.env.VITE_OPENAI_API_KEY;",
      ".env.example": "VITE_OPENAI_API_KEY=\n",
    });
    expect(v).toHaveLength(2);
  });

  it("allows process.env only in netlify/functions/_lib/env.ts", () => {
    const v = check({
      "netlify/functions/_lib/env.ts": "export const x = process.env.A;",
      "netlify/functions/bad.ts": "const k = process.env.OPENAI_API_KEY;",
    });
    expect(v).toHaveLength(1);
    expect(v[0]).toMatch(/^netlify\/functions\/bad\.ts/);
  });

  it("keeps shared/ free of runtime dependencies and environment access", () => {
    const v = check({ "shared/x.ts": 'import fs from "node:fs"; export const a = process.env.X;' });
    expect(v.length).toBeGreaterThanOrEqual(2);
  });

  it("requires the /api/* redirect in netlify.toml", () => {
    const v = check({ "netlify.toml": '[build]\n  functions = "netlify/functions"\n' });
    expect(v[0]).toMatch(/redirect \/api\/\*/);
  });
});
