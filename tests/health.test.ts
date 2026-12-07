import { afterEach, describe, expect, inject, it, vi } from "vitest";
import handler from "../netlify/functions/health";
import { closeDb } from "../netlify/functions/_lib/db";
import type { HealthResponse } from "../shared/api";

const call = (method = "GET") => handler(new Request("http://localhost:8888/api/health", { method }));

afterEach(async () => {
  vi.unstubAllEnvs();
  await closeDb();
});

describe("GET /api/health", () => {
  it("returns ok with the shared contract shape", async () => {
    vi.stubEnv("DATABASE_URL", "");
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(res.headers.get("cache-control")).toBe("no-store");

    const body = (await res.json()) as HealthResponse;
    expect(body.status).toBe("ok");
    expect(body.service).toBe("tech-interview-coach");
    expect(new Date(body.time).toString()).not.toBe("Invalid Date");
    expect(Object.keys(body.config).sort()).toEqual(["ai", "auth", "database"]);
    expect(body.checks.database).toBe("not_configured");
  });

  it("reports config presence as booleans only and never leaks values", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test-SHOULD-NOT-LEAK");
    vi.stubEnv("OPENAI_MODEL", "test-model");
    vi.stubEnv("DATABASE_URL", inject("testDatabaseUrl"));
    vi.stubEnv("JWT_SECRET", "");

    const res = await call();
    const raw = await res.text();
    expect(raw).not.toContain("SHOULD-NOT-LEAK");
    expect(raw).not.toContain("OPENAI_API_KEY");
    expect(raw).not.toContain("postgres://");

    const body = JSON.parse(raw) as HealthResponse;
    expect(body.config).toEqual({ ai: true, database: true, auth: false });
    expect(body.checks.database).toBe("ok");
  });

  it("reports a database error without details when the DB is unreachable", async () => {
    vi.stubEnv("DATABASE_URL", "postgres://u:SHOULD-NOT-LEAK@localhost:1/none");
    const res = await call();
    const raw = await res.text();
    expect(res.status).toBe(200);
    expect(raw).not.toContain("SHOULD-NOT-LEAK");
    expect((JSON.parse(raw) as HealthResponse).checks.database).toBe("error");
  });

  it("rejects non-GET methods with 405 and the uniform error body", async () => {
    const res = await call("POST");
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("GET");
    const body = await res.json();
    expect(body).toEqual({ error: { code: "METHOD_NOT_ALLOWED", key: "e.method", message: expect.any(String) } });
  });
});
