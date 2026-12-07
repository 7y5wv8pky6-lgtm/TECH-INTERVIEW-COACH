/**
 * Vitest global setup: starts a throwaway PostgreSQL 17 (same major as Supabase) and applies all migrations.
 * Tests receive its URL through `inject("testDatabaseUrl")`. Never touches the real Supabase database.
 */
import EmbeddedPostgres from "embedded-postgres";
import { chmodSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import postgres from "postgres";
import type { GlobalSetupContext } from "vitest/node";
// @ts-expect-error — plain ESM script without type declarations
import { runMigrations } from "../../scripts/migrate.mjs";

declare module "vitest" {
  export interface ProvidedContext {
    testDatabaseUrl: string;
  }
}

export default async function setup({ provide }: GlobalSetupContext) {
  const dir = mkdtempSync(join(tmpdir(), "tic-pg-"));
  chmodSync(dir, 0o755); // when running as root, initdb runs as a separate "postgres" user
  const port = 55000 + Math.floor(Math.random() * 5000);
  const pg = new EmbeddedPostgres({
    databaseDir: join(dir, "data"),
    user: "postgres",
    password: "postgres",
    port,
    persistent: false,
    createPostgresUser: true, // needed when tests run as root (CI containers)
    onLog: () => {},
    onError: () => {},
  });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase("tic_test");

  const url = `postgres://postgres:postgres@localhost:${port}/tic_test`;

  // Recreate Supabase's client-facing roles so the migration's lockdown block is exercised.
  const admin = postgres(url, { onnotice: () => {} });
  await admin`create role anon nologin`;
  await admin`create role authenticated nologin`;
  await admin.end();

  await runMigrations(url, { log: () => {} });
  provide("testDatabaseUrl", url);

  return async () => {
    await pg.stop();
    rmSync(dir, { recursive: true, force: true });
  };
}
