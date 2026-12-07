/**
 * Session handling: a signed JWT (HS256) stored in an HttpOnly cookie.
 * The browser can never read the token (no localStorage, no JS access) — CLAUDE.md §5.
 *
 * Every authenticated request re-loads the user from the database, so a deleted account
 * is locked out immediately even though JWTs are stateless.
 */
import { SignJWT, errors as joseErrors, jwtVerify } from "jose";
import { getDb } from "./db";
import { optionalEnv, requireEnv } from "./env";
import { error } from "./http";
import { UserRepository, type User } from "./repositories/userRepository";

export const SESSION_COOKIE = "tic_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const ISSUER = "tech-interview-coach";
const AUDIENCE = "tech-interview-coach:web";
const MIN_SECRET_LENGTH = 32;

function secretKey(): Uint8Array {
  const secret = requireEnv("jwtSecret");
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET must be at least ${MIN_SECRET_LENGTH} characters`);
  }
  return new TextEncoder().encode(secret);
}

/** Throws if auth is misconfigured. Call before any write, so a config error can't leave half-done work. */
export function assertAuthConfigured(): void {
  secretKey();
}

export async function signSession(userId: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(userId)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey());
}

/** Returns the user id, or null for a missing/invalid/expired/tampered token. */
export async function verifySession(token: string | undefined): Promise<string | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), {
      algorithms: ["HS256"],
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch (e) {
    if (e instanceof joseErrors.JOSEError) return null;
    throw e; // configuration problems (e.g. missing secret) must surface as 500, not 401
  }
}

// ---------------------------------------------------------------------------
// Cookies
// ---------------------------------------------------------------------------

/** Secure everywhere except plain-http localhost during development. */
function isSecureContext(): boolean {
  const origin = optionalEnv("appOrigin") ?? "";
  return !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

function cookie(value: string, maxAge: number): string {
  const parts = [
    `${SESSION_COOKIE}=${value}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax", // not sent on cross-site POST/PUT/DELETE → CSRF protection (plus checkOrigin)
    `Max-Age=${maxAge}`,
  ];
  if (isSecureContext()) parts.push("Secure");
  return parts.join("; ");
}

export const sessionCookie = (token: string) => cookie(token, SESSION_TTL_SECONDS);
export const clearSessionCookie = () => cookie("", 0);

export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim() || undefined;
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Guard
// ---------------------------------------------------------------------------

/**
 * Resolves the authenticated user from the session cookie.
 * Usage:  const auth = await requireUser(req); if (auth instanceof Response) return auth;
 */
export async function requireUser(req: Request): Promise<User | Response> {
  const userId = await verifySession(readCookie(req, SESSION_COOKIE));
  if (!userId) return unauthorized(req);
  const user = await new UserRepository(getDb()).findById(userId);
  if (!user) return unauthorized(req);
  return user;
}

function unauthorized(req: Request): Response {
  // Also clear a stale/invalid cookie so the browser stops sending it.
  return error(req, "UNAUTHORIZED", "e.authRequired", { "Set-Cookie": clearSessionCookie() });
}
