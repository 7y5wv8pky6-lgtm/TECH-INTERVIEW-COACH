/**
 * PostgreSQL (Supabase) connection for Netlify Functions — the only DB entry point (CLAUDE.md §2.2).
 *
 * DATABASE_URL should be Supabase's *transaction pooler* URI (port 6543), which suits serverless:
 * many short-lived function instances share a small pool on Supabase's side.
 * Transaction mode does not support prepared statements, hence `prepare: false`.
 */
import postgres from "postgres";
import { requireEnv } from "./env";

export type Sql = postgres.Sql<Record<string, unknown>>;

let client: Sql | null = null;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

export function createDb(url: string): Sql {
  const host = new URL(url).hostname;
  return postgres(url, {
    ssl: LOCAL_HOSTS.has(host) ? false : "require",
    max: 1, // one request per function instance at a time; pooling happens in Supabase's pooler
    prepare: false, // required for the transaction pooler
    idle_timeout: 20,
    connect_timeout: 10,
    transform: postgres.camel, // snake_case columns → camelCase fields
    connection: { application_name: "tech-interview-coach" },
    onnotice: () => {},
  }) as unknown as Sql;
}

/** Lazily-created client, reused across warm invocations of the same function instance. */
export function getDb(): Sql {
  if (!client) client = createDb(requireEnv("databaseUrl"));
  return client;
}

/** Test hook: inject a client (e.g. pointing at a local Postgres). */
export function setDb(sql: Sql | null): void {
  client = sql;
}

export async function closeDb(): Promise<void> {
  if (client) {
    const c = client;
    client = null;
    await c.end({ timeout: 5 });
  }
}

/** True if the database answers `select 1` within the timeout. Never throws, never logs secrets. */
export async function pingDb(sql: Sql, timeoutMs = 3000): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), timeoutMs);
  });
  const ping = sql`select 1 as ok`.then(() => true).catch(() => false);
  try {
    return await Promise.race([ping, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
