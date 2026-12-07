#!/usr/bin/env node
/**
 * Applies SQL migrations from db/migrations/ in filename order, each in its own transaction.
 * Tracks applied files (with checksums) in app.schema_migrations; refuses to run if an
 * already-applied migration file was edited. A transaction-scoped advisory lock prevents concurrent runs.
 *
 * Usage:
 *   npm run db:migrate            # uses DATABASE_URL from .env / environment
 *   npm run db:migrate -- --status
 *
 * For Supabase, use the connection string from: Project → Connect.
 * The transaction pooler (port 6543) works; the session pooler (5432) or direct connection also work.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "db", "migrations");
const LOCK_KEY = 727_001; // arbitrary, stable

export function sslFor(url) {
  const host = new URL(url).hostname;
  return ["localhost", "127.0.0.1", "::1"].includes(host) ? false : "require";
}

function listMigrations(dir) {
  return readdirSync(dir)
    .filter((f) => /^\d{4}_[\w-]+\.sql$/.test(f))
    .sort()
    .map((name) => {
      const sql = readFileSync(join(dir, name), "utf8");
      return { name, sql, checksum: createHash("sha256").update(sql).digest("hex") };
    });
}

/**
 * @param {string} url
 * @param {{ dir?: string, log?: (msg: string) => void, statusOnly?: boolean }} [opts]
 * @returns {Promise<string[]>} names of newly applied migrations
 */
export async function runMigrations(url, opts = {}) {
  const { dir = MIGRATIONS_DIR, log = console.log, statusOnly = false } = opts;
  const sql = postgres(url, { ssl: sslFor(url), max: 1, prepare: false, onnotice: () => {} });
  const applied = [];
  try {
    await sql`create schema if not exists app`;
    await sql`
      create table if not exists app.schema_migrations (
        name       text primary key,
        checksum   text not null,
        applied_at timestamptz not null default now()
      )`;
    await sql`alter table app.schema_migrations enable row level security`;

    const done = new Map((await sql`select name, checksum from app.schema_migrations`).map((r) => [r.name, r.checksum]));

    for (const m of listMigrations(dir)) {
      const prev = done.get(m.name);
      if (prev) {
        if (prev !== m.checksum) {
          throw new Error(`Migration ${m.name} was modified after being applied. Create a new migration instead.`);
        }
        continue;
      }
      if (statusOnly) {
        log(`  pending  ${m.name}`);
        continue;
      }
      // Transaction-scoped lock: safe through Supabase's transaction pooler (a session lock is not).
      const ran = await sql.begin(async (tx) => {
        await tx`select pg_advisory_xact_lock(${LOCK_KEY})`;
        const [already] = await tx`select 1 from app.schema_migrations where name = ${m.name}`;
        if (already) return false; // applied concurrently by another runner
        await tx.unsafe(m.sql);
        await tx`insert into app.schema_migrations (name, checksum) values (${m.name}, ${m.checksum})`;
        return true;
      });
      if (ran) {
        applied.push(m.name);
        log(`  applied  ${m.name}`);
      }
    }
    if (!statusOnly && applied.length === 0) log("  up to date");
    return applied;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

// CLI entry
if (import.meta.url === `file://${process.argv[1]}`) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("✗ DATABASE_URL is not set (add it to .env — see .env.example).");
    process.exit(1);
  }
  const statusOnly = process.argv.includes("--status");
  console.log(statusOnly ? "Migration status:" : "Running migrations:");
  runMigrations(url, { statusOnly })
    .then(() => console.log("✓ Done."))
    .catch((err) => {
      // Never print the connection string.
      console.error(`✗ Migration failed: ${err.message}`);
      process.exit(1);
    });
}
