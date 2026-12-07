#!/usr/bin/env node
/**
 * Enforces the architecture rules in CLAUDE.md. Runs before every build (`npm run build`).
 * Exits with code 1 and a list of violations when a rule is broken.
 *
 * Usage: node scripts/check-architecture.mjs [projectRoot]
 */
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, sep } from "node:path";

const ROOT = process.argv[2] ?? process.cwd();

/** Packages that talk to AI providers, databases or privileged external APIs — server-only. */
export const FORBIDDEN_CLIENT_PACKAGES = [
  "openai",
  "@anthropic-ai/sdk",
  "@google/generative-ai",
  "@google/genai",
  "groq-sdk",
  "cohere-ai",
  "@mistralai/mistralai",
  "ai",
  "@ai-sdk/openai",
  "pg",
  "postgres",
  "@neondatabase/serverless",
  "@netlify/neon",
  "@supabase/supabase-js",
  "mysql2",
  "mongodb",
  "mongoose",
  "prisma",
  "@prisma/client",
  "drizzle-orm",
  "kysely",
  "firebase-admin",
  "jsonwebtoken",
  "jose",
  "bcrypt",
  "bcryptjs",
  "@netlify/functions",
];

const CODE_EXT = /\.(m?[jt]sx?|cjs)$/;
const SECRET_NAME = /(KEY|SECRET|TOKEN|PASSWORD|PASS|DATABASE|DB_|PRIVATE|CREDENTIAL)/i;

function walk(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "dist" || name.startsWith(".")) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walk(full));
    else if (CODE_EXT.test(name)) out.push(full);
  }
  return out;
}

function importsOf(src) {
  const specs = [];
  const re = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|require\s*\(\s*['"]([^'"]+)['"]\s*\)|import\s*['"]([^'"]+)['"]/g;
  let m;
  while ((m = re.exec(src))) specs.push(m[1] ?? m[2] ?? m[3] ?? m[4]);
  return specs;
}

function pkgName(spec) {
  if (spec.startsWith(".") || spec.startsWith("/")) return null;
  const parts = spec.split("/");
  return spec.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

export function checkArchitecture(root) {
  const violations = [];
  const rel = (p) => relative(root, p).split(sep).join("/");
  const add = (file, rule) => violations.push(`${rel(file)}: ${rule}`);

  // Rule A — frontend/package.json must not depend on server-only packages.
  const fePkgPath = join(root, "frontend", "package.json");
  if (existsSync(fePkgPath)) {
    const pkg = JSON.parse(readFileSync(fePkgPath, "utf8"));
    const deps = { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies };
    for (const name of Object.keys(deps)) {
      if (FORBIDDEN_CLIENT_PACKAGES.includes(name)) {
        add(fePkgPath, `server-only package "${name}" in frontend dependencies (CLAUDE.md §2.2)`);
      }
    }
  }

  // Rule B — client code and shared code.
  const clientFiles = walk(join(root, "frontend", "src"));
  const sharedFiles = walk(join(root, "shared"));
  for (const file of [...clientFiles, ...sharedFiles]) {
    const src = readFileSync(file, "utf8");
    const isShared = rel(file).startsWith("shared/");
    for (const spec of importsOf(src)) {
      const name = pkgName(spec);
      if (name && FORBIDDEN_CLIENT_PACKAGES.includes(name)) {
        add(file, `imports server-only package "${name}" (CLAUDE.md §2.2)`);
      }
      if (spec.includes("netlify/functions")) {
        add(file, `imports backend code "${spec}" (CLAUDE.md §2.1)`);
      }
      if (isShared && name && !name.startsWith("node:")) {
        // shared/ stays dependency-free in stage 1; validation libs (e.g. zod) may be allow-listed later.
        if (!["zod"].includes(name)) add(file, `shared/ may not import runtime package "${name}" (CLAUDE.md §2.1)`);
      }
      if (isShared && name?.startsWith("node:")) add(file, `shared/ may not import Node built-ins (CLAUDE.md §2.1)`);
    }
    if (/\bprocess\.env\b/.test(src)) add(file, "reads process.env outside Netlify Functions (CLAUDE.md §2.3)");
    if (isShared && /import\.meta\.env/.test(src)) add(file, "shared/ may not read environment (CLAUDE.md §2.1)");
    for (const m of src.matchAll(/import\.meta\.env\.(\w+)/g)) {
      if (SECRET_NAME.test(m[1])) add(file, `client reads secret-looking variable "${m[1]}" (CLAUDE.md §2.3)`);
    }
    // Absolute URLs passed to fetch/axios/XHR from the browser.
    if (/\b(fetch|axios(\.\w+)?|open)\s*\(\s*[`'"]https?:\/\//.test(src) || /new\s+WebSocket\s*\(\s*[`'"]wss?:\/\//.test(src)) {
      add(file, "client calls an absolute external URL — use /api/* (CLAUDE.md §2.2)");
    }
  }

  // Rule C — backend code.
  const fnRoot = join(root, "netlify", "functions");
  for (const file of walk(fnRoot)) {
    const src = readFileSync(file, "utf8");
    const r = rel(file);
    if (/\bprocess\.env\b/.test(src) && r !== "netlify/functions/_lib/env.ts") {
      add(file, "reads process.env directly — use _lib/env.ts (CLAUDE.md §2.3)");
    }
    for (const spec of importsOf(src)) {
      if (spec.includes("frontend/")) add(file, `backend imports frontend code "${spec}" (CLAUDE.md §2.1)`);
    }
  }

  // Rule D — .env.example must not expose secrets through browser-visible prefixes.
  const envExample = join(root, ".env.example");
  if (existsSync(envExample)) {
    for (const line of readFileSync(envExample, "utf8").split("\n")) {
      const m = line.match(/^\s*((?:VITE_|REACT_APP_|NEXT_PUBLIC_)\w+)\s*=/);
      if (m && SECRET_NAME.test(m[1])) add(envExample, `secret behind browser-visible prefix "${m[1]}" (CLAUDE.md §2.3)`);
    }
  }

  // Rule E — netlify.toml must route /api/* to functions and declare the functions dir.
  const tomlPath = join(root, "netlify.toml");
  if (!existsSync(tomlPath)) {
    violations.push("netlify.toml: missing (CLAUDE.md §2.1)");
  } else {
    const toml = readFileSync(tomlPath, "utf8");
    if (!/functions\s*=\s*"netlify\/functions"/.test(toml)) add(tomlPath, 'must set functions = "netlify/functions"');
    if (!/from\s*=\s*"\/api\/\*"[\s\S]*?to\s*=\s*"\/\.netlify\/functions\/:splat"/.test(toml)) {
      add(tomlPath, "must redirect /api/* to /.netlify/functions/:splat");
    }
  }

  // Rule F — production CSP must lock browser network access to same-origin.
  const viteConfig = join(root, "frontend", "vite.config.ts");
  if (existsSync(viteConfig)) {
    const src = readFileSync(viteConfig, "utf8");
    if (!src.includes(`"connect-src 'self'"`)) add(viteConfig, "production CSP must include connect-src 'self' (CLAUDE.md §2.2)");
  }

  return violations;
}

// CLI entry
const isCli = import.meta.url === `file://${process.argv[1]}`;
if (isCli) {
  const violations = checkArchitecture(ROOT);
  if (violations.length) {
    console.error(`✗ Architecture check failed (${violations.length}):`);
    for (const v of violations) console.error(`  - ${v}`);
    process.exit(1);
  }
  console.log("✓ Architecture check passed (CLAUDE.md §2).");
}
