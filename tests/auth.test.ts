import { SignJWT } from "jose";
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it, vi } from "vitest";
import authHandler from "../netlify/functions/auth";
import meHandler from "../netlify/functions/me";
import profileHandler from "../netlify/functions/profile";
import { createDb, setDb, type Sql } from "../netlify/functions/_lib/db";
import { verifyPassword } from "../netlify/functions/_lib/password";
import type { ApiError, ProfileResponse, SessionResponse } from "../shared/api";
import { call, cookieFrom } from "./helpers/http";

const SECRET = "test-secret-that-is-definitely-longer-than-32-chars";
let sql: Sql;

beforeAll(() => {
  sql = createDb(inject("testDatabaseUrl"));
  setDb(sql);
});
afterAll(async () => {
  setDb(null);
  await sql.end();
});
beforeEach(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  vi.stubEnv("APP_ORIGIN", "https://coach.example.com");
  await sql`truncate app.users cascade`;
});

const DANA = { name: "Dana Levi", email: "Dana@Example.com", password: "Secret123" };
const PROFILE = { targetRole: "Backend Developer", experienceLevel: "0-2", language: "he", topics: ["OOP", "מבני נתונים"] };

const register = (body: unknown = DANA) => call(authHandler, "/api/auth/register", { body });
const login = (body: unknown) => call(authHandler, "/api/auth/login", { body });

async function registeredCookie(): Promise<string> {
  const res = await register();
  expect(res.status).toBe(201);
  return cookieFrom(res);
}

// ---------------------------------------------------------------------------
describe("registration (FR-01)", () => {
  it("T-01: creates the account, sets a secure session cookie and needs a profile next", async () => {
    const res = await register();
    expect(res.status).toBe(201);
    const body = (await res.json()) as SessionResponse;
    expect(body.user).toMatchObject({ email: "dana@example.com", name: "Dana Levi" });
    expect(body.user).not.toHaveProperty("passwordHash");
    expect(body.profile).toBeNull();
    expect(body.profileComplete).toBe(false);

    const setCookie = res.headers.get("set-cookie")!;
    expect(setCookie).toMatch(/^tic_session=[\w-]+\.[\w-]+\.[\w-]+;/);
    for (const attr of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/", "Max-Age=604800"]) {
      expect(setCookie).toContain(attr);
    }
  });

  it("stores only a scrypt hash, never the plain password", async () => {
    await register();
    const [row] = await sql<{ passwordHash: string }[]>`select password_hash from app.users`;
    expect(row!.passwordHash).toMatch(/^scrypt\$131072\$8\$1\$/);
    expect(row!.passwordHash).not.toContain(DANA.password);
    expect(await verifyPassword(DANA.password, row!.passwordHash)).toBe(true);
    expect(await verifyPassword("wrong-pass1", row!.passwordHash)).toBe(false);
  });

  it("T-02: rejects an existing email (any case) with 409 and creates no duplicate", async () => {
    await register();
    const res = await register({ ...DANA, email: "DANA@example.COM" });
    expect(res.status).toBe(409);
    const body = (await res.json()) as ApiError;
    expect(body.error.code).toBe("CONFLICT");
    expect(body.error.fields?.email).toBeTruthy();
    expect(res.headers.get("set-cookie")).toBeNull();
    expect((await sql`select count(*)::int as n from app.users`)[0]!.n).toBe(1);
  });

  it("returns per-field messages for invalid input", async () => {
    const res = await register({ name: " ", email: "not-an-email", password: "short" });
    expect(res.status).toBe(400);
    const { error } = (await res.json()) as ApiError;
    expect(Object.keys(error.fields ?? {}).sort()).toEqual(["email", "name", "password"]);
  });

  it("enforces password strength (letter + digit, min 8)", async () => {
    for (const password of ["12345678", "abcdefgh", "Ab1"]) {
      const res = await register({ ...DANA, password });
      expect(res.status, password).toBe(400);
    }
  });

  it("rejects non-JSON bodies and malformed JSON", async () => {
    const form = await call(authHandler, "/api/auth/register", {
      body: "name=a&email=b",
      headers: { "content-type": "application/x-www-form-urlencoded" },
    });
    expect(form.status).toBe(415);
    const bad = await call(authHandler, "/api/auth/register", { body: "{not json" });
    expect(bad.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
describe("login & logout (FR-01)", () => {
  it("logs in an existing user with any email casing", async () => {
    await register();
    const res = await login({ email: "DANA@EXAMPLE.COM", password: DANA.password });
    expect(res.status).toBe(200);
    expect(((await res.json()) as SessionResponse).user.email).toBe("dana@example.com");
    expect(res.headers.get("set-cookie")).toContain("HttpOnly");
  });

  it("rejects a wrong password and an unknown email with the same generic message", async () => {
    await register();
    const wrong = await login({ email: DANA.email, password: "Wrong1234" });
    const unknown = await login({ email: "nobody@example.com", password: "Wrong1234" });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    const [a, b] = [(await wrong.json()) as ApiError, (await unknown.json()) as ApiError];
    expect(a.error.message).toBe(b.error.message);
    expect(wrong.headers.get("set-cookie")).toBeNull();
  });

  it("logout clears the cookie", async () => {
    const res = await call(authHandler, "/api/auth/logout", { method: "POST" });
    expect(res.status).toBe(204);
    expect(res.headers.get("set-cookie")).toMatch(/^tic_session=;.*Max-Age=0/);
  });

  it("only allows POST and known sub-routes", async () => {
    expect((await call(authHandler, "/api/auth/login")).status).toBe(405);
    expect((await call(authHandler, "/api/auth/whatever", { method: "POST", body: {} })).status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
describe("session cookie & /api/me", () => {
  it("returns the current user with a valid cookie", async () => {
    const cookie = await registeredCookie();
    const res = await call(meHandler, "/api/me", { cookie });
    expect(res.status).toBe(200);
    expect(((await res.json()) as SessionResponse).user.email).toBe("dana@example.com");
  });

  it("returns 401 without a cookie, with a tampered token, or with a token signed by another key", async () => {
    const cookie = await registeredCookie();
    const [name, token] = cookie.split("=") as [string, string];
    const [h, p, s] = token.split(".");
    const forged = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("00000000-0000-0000-0000-000000000000")
      .setIssuer("tech-interview-coach")
      .setAudience("tech-interview-coach:web")
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode("attacker-key-attacker-key-attacker-key"));

    for (const c of [undefined, `${name}=${h}.${p}.${s}x`, `${name}=${forged}`, `${name}=garbage`]) {
      const res = await call(meHandler, "/api/me", { cookie: c });
      expect(res.status, String(c)).toBe(401);
    }
  });

  it("rejects an expired token", async () => {
    const [row] = await sql<{ id: string }[]>`
      insert into app.users (email, name, password_hash) values ('old@example.com', 'Old', 'x') returning id`;
    const id = row!.id;
    const expired = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(id)
      .setIssuer("tech-interview-coach")
      .setAudience("tech-interview-coach:web")
      .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(new TextEncoder().encode(SECRET));
    expect((await call(meHandler, "/api/me", { cookie: `tic_session=${expired}` })).status).toBe(401);
  });

  it("locks out a deleted account immediately even though its token is still valid", async () => {
    const cookie = await registeredCookie();
    await sql`delete from app.users`;
    expect((await call(meHandler, "/api/me", { cookie })).status).toBe(401);
  });

  it("fails closed (500, not 200) when JWT_SECRET is missing or too short", async () => {
    vi.stubEnv("JWT_SECRET", "short");
    const res = await register();
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("short");
    // Nothing was written, so fixing the config and retrying works (no false "email exists").
    expect((await sql`select count(*)::int as n from app.users`)[0]!.n).toBe(0);
  });

  it("omits Secure on plain-http localhost so local dev works", async () => {
    vi.stubEnv("APP_ORIGIN", "http://localhost:8888");
    const res = await register();
    expect(res.headers.get("set-cookie")).not.toContain("Secure");
  });
});

// ---------------------------------------------------------------------------
describe("profile (FR-02)", () => {
  it("requires authentication", async () => {
    expect((await call(profileHandler, "/api/profile")).status).toBe(401);
    expect((await call(profileHandler, "/api/profile", { method: "PUT", body: PROFILE })).status).toBe(401);
  });

  it("T-03 groundwork: incomplete until required fields are saved; invalid input is rejected per field", async () => {
    const cookie = await registeredCookie();
    const empty = (await (await call(profileHandler, "/api/profile", { cookie })).json()) as ProfileResponse;
    expect(empty).toEqual({ profile: null, profileComplete: false });

    const res = await call(profileHandler, "/api/profile", {
      method: "PUT",
      cookie,
      body: { targetRole: "", experienceLevel: "10+", language: "fr", topics: [] },
    });
    expect(res.status).toBe(400);
    const { error } = (await res.json()) as ApiError;
    expect(Object.keys(error.fields ?? {}).sort()).toEqual(["experienceLevel", "language", "targetRole", "topics"]);
  });

  it("saves the profile and keeps it after logging in again (PRD §9)", async () => {
    const cookie = await registeredCookie();
    const put = await call(profileHandler, "/api/profile", {
      method: "PUT",
      cookie,
      body: { ...PROFILE, topics: ["OOP", "OOP", " מבני נתונים "] },
    });
    expect(put.status).toBe(200);
    const saved = (await put.json()) as ProfileResponse;
    expect(saved.profileComplete).toBe(true);
    expect(saved.profile).toMatchObject({ ...PROFILE });

    await call(authHandler, "/api/auth/logout", { method: "POST" });
    const again = await login({ email: DANA.email, password: DANA.password });
    const body = (await again.json()) as SessionResponse;
    expect(body.profileComplete).toBe(true);
    expect(body.profile).toMatchObject(PROFILE);
  });

  it("ignores any userId in the body — writes only to the signed-in user's profile", async () => {
    const victimRes = await register({ ...DANA, email: "victim@example.com" });
    const victim = ((await victimRes.json()) as SessionResponse).user;
    const attackerCookie = cookieFrom(await register({ ...DANA, email: "attacker@example.com" }));

    await call(profileHandler, "/api/profile", {
      method: "PUT",
      cookie: attackerCookie,
      body: { ...PROFILE, userId: victim.id, targetRole: "Hacked" },
    });
    const [victimProfile] = await sql`select 1 from app.user_profiles where user_id = ${victim.id}`;
    expect(victimProfile).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
describe("CSRF defence", () => {
  it("rejects state-changing requests from a foreign Origin", async () => {
    const cookie = await registeredCookie();
    const res = await call(profileHandler, "/api/profile", {
      method: "PUT",
      cookie,
      body: PROFILE,
      headers: { origin: "https://evil.example" },
    });
    expect(res.status).toBe(403);
    expect((await sql`select count(*)::int as n from app.user_profiles`)[0]!.n).toBe(0);
  });

  it("accepts requests from the configured app origin", async () => {
    const res = await call(authHandler, "/api/auth/register", {
      body: DANA,
      headers: { origin: "https://coach.example.com" },
    });
    expect(res.status).toBe(201);
  });
});

describe("account deletion (FR-09)", () => {
  it("requires the correct password, then deletes the account and all data and signs out", async () => {
    const cookie = await registeredCookie();
    await call(profileHandler, "/api/profile", { method: "PUT", cookie, body: PROFILE });

    const wrong = await call(meHandler, "/api/me", { method: "DELETE", cookie, body: { password: "Nope1234" } });
    expect(wrong.status).toBe(400);
    expect(((await wrong.json()) as ApiError).error.fieldKeys?.password).toBe("v.password.wrong");
    expect((await sql`select count(*)::int as n from app.users`)[0]!.n).toBe(1);

    const ok = await call(meHandler, "/api/me", { method: "DELETE", cookie, body: { password: DANA.password } });
    expect(ok.status).toBe(204);
    expect(ok.headers.get("set-cookie")).toMatch(/Max-Age=0/);
    expect((await sql`select count(*)::int as n from app.users`)[0]!.n).toBe(0);
    expect((await sql`select count(*)::int as n from app.user_profiles`)[0]!.n).toBe(0);
    expect((await call(meHandler, "/api/me", { cookie })).status).toBe(401);
    // The email can be registered again.
    expect((await register()).status).toBe(201);
  });

  it("rejects deletion from a foreign origin", async () => {
    const cookie = await registeredCookie();
    const res = await call(meHandler, "/api/me", {
      method: "DELETE",
      cookie,
      body: { password: DANA.password },
      headers: { origin: "https://evil.example" },
    });
    expect(res.status).toBe(403);
  });
});
