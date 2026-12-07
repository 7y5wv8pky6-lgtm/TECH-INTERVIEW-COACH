import { cpSync, mkdtempSync, rmSync, writeFileSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { createDb, type Sql } from "../netlify/functions/_lib/db";
// @ts-expect-error — plain ESM script without type declarations
import { runMigrations } from "../scripts/migrate.mjs";

const MIGRATIONS = resolve(__dirname, "..", "db", "migrations");
let sql: Sql;

beforeAll(() => {
  sql = createDb(inject("testDatabaseUrl"));
});
afterAll(() => sql.end());

describe("migration runner", () => {
  it("records every migration file and is idempotent", async () => {
    const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort();
    const rows = await sql<{ name: string }[]>`select name from app.schema_migrations order by name`;
    expect(rows.map((r) => r.name)).toEqual(files);
    expect(await runMigrations(inject("testDatabaseUrl"), { log: () => {} })).toEqual([]);
  });

  it("refuses to run when an applied migration was edited", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tic-mig-"));
    try {
      cpSync(MIGRATIONS, dir, { recursive: true });
      const f = join(dir, "0001_init.sql");
      writeFileSync(f, readFileSync(f, "utf8") + "\n-- edited\n");
      await expect(runMigrations(inject("testDatabaseUrl"), { dir, log: () => {} })).rejects.toThrow(/modified/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("Supabase lockdown (CLAUDE.md §2.2)", () => {
  it("gives Supabase's anon/authenticated roles no access to the app schema or its tables", async () => {
    for (const role of ["anon", "authenticated"]) {
      const [s] = await sql`select has_schema_privilege(${role}, 'app', 'USAGE') as ok`;
      expect(s!.ok, `${role} schema usage`).toBe(false);
      const tables = await sql<{ t: string; sel: boolean; ins: boolean }[]>`
        select tablename as t,
               has_table_privilege(${role}, 'app.' || tablename, 'SELECT') as sel,
               has_table_privilege(${role}, 'app.' || tablename, 'INSERT') as ins
        from pg_tables where schemaname = 'app'`;
      expect(tables.length).toBeGreaterThan(0);
      for (const t of tables) expect([t.t, t.sel, t.ins]).toEqual([t.t, false, false]);
    }
  });
});
