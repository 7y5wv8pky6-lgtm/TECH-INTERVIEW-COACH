import type { z } from "zod";
import type { ApiError, ApiErrorCode } from "../../../shared/api";
import { langFromHeader, message, type MessageKey, type UiLang } from "../../../shared/messages";
import { fieldErrors } from "../../../shared/schemas";
import { optionalEnv } from "./env";
import { AIInvalidOutputError, AIUnavailableError } from "./ai/types";
import {
  EmailAlreadyExistsError,
  EmptyAnswerError,
  InvalidDataError,
  NotFoundError,
  NothingToReportError,
  ProfileIncompleteError,
  QuestionNotCurrentError,
  SessionNotActiveError,
} from "./errors";

const STATUS_BY_CODE: Record<ApiErrorCode, number> = {
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  CONFLICT: 409,
  PROFILE_INCOMPLETE: 409,
  UNSUPPORTED_MEDIA_TYPE: 415,
  AI_UNAVAILABLE: 503,
  AI_INVALID_OUTPUT: 502,
  INTERNAL: 500,
};

const BASE_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

const MAX_BODY_BYTES = 64 * 1024;

export function json<T>(body: T, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...BASE_HEADERS, ...headers },
  });
}

/** The UI language of a request (Accept-Language; default Hebrew). */
export const langOf = (req: Request): UiLang => langFromHeader(req.headers.get("accept-language"));

/**
 * Uniform error response. `key` is a stable message key (shared/messages.ts); the human message and
 * field messages are translated into the request's language.
 */
export function error(
  req: Request,
  code: ApiErrorCode,
  key: MessageKey,
  headers: Record<string, string> = {},
  fields?: Record<string, MessageKey>,
): Response {
  const lang = langOf(req);
  const translated = fields
    ? Object.fromEntries(Object.entries(fields).map(([f, k]) => [f, message(lang, k)]))
    : undefined;
  const body: ApiError = {
    error: { code, key, message: message(lang, key), ...(translated ? { fields: translated, fieldKeys: fields } : {}) },
  };
  return json(body, STATUS_BY_CODE[code], headers);
}

/** Rejects any HTTP method not in the allowed list. Returns null when allowed. */
export function allowMethods(req: Request, methods: string[]): Response | null {
  if (methods.includes(req.method)) return null;
  return error(req, "METHOD_NOT_ALLOWED", "e.method", { Allow: methods.join(", ") });
}

const STATE_CHANGING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * CSRF defence in depth (together with SameSite=Lax cookies and JSON-only bodies):
 * state-changing requests must come from our own origin. Browsers always send Origin on such requests.
 */
export function checkOrigin(req: Request): Response | null {
  if (!STATE_CHANGING.has(req.method)) return null;
  const origin = req.headers.get("origin");
  if (!origin) return null; // non-browser clients (curl, tests) — still subject to auth
  const allowed = new Set([new URL(req.url).origin]);
  const appOrigin = optionalEnv("appOrigin");
  if (appOrigin) allowed.add(appOrigin.replace(/\/$/, ""));
  return allowed.has(origin) ? null : error(req, "FORBIDDEN", "e.origin");
}

/**
 * Reads and validates a JSON body. Returns the parsed data or a ready 4xx Response.
 * Requiring application/json also blocks "simple" cross-site form posts.
 */
export async function readJson<S extends z.ZodTypeAny>(req: Request, schema: S): Promise<z.output<S> | Response> {
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return error(req, "UNSUPPORTED_MEDIA_TYPE", "e.contentType");
  }
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) return error(req, "BAD_REQUEST", "e.tooLarge");
  let raw: unknown;
  try {
    raw = text ? JSON.parse(text) : {};
  } catch {
    return error(req, "BAD_REQUEST", "e.invalidJson");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return error(req, "BAD_REQUEST", "e.invalidData", {}, fieldErrors(parsed.error));
  return parsed.data;
}

/** The part of the path after the function name: /api/auth/login → "login". */
export function subpath(req: Request, fnName: string): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  const i = segments.lastIndexOf(fnName);
  return i === -1 ? "" : segments.slice(i + 1).join("/");
}

/**
 * Wraps a handler: runs the origin check, maps domain errors to API errors, and turns unexpected
 * exceptions into a generic 500. Internal details are logged without secrets and never returned.
 */
export function withErrorHandling(
  handler: (req: Request) => Promise<Response> | Response,
): (req: Request) => Promise<Response> {
  return async (req) => {
    try {
      const forbidden = checkOrigin(req);
      if (forbidden) return forbidden;
      return await handler(req);
    } catch (err) {
      if (err instanceof EmailAlreadyExistsError) return error(req, "CONFLICT", "e.emailTaken", {}, { email: "v.email.taken" });
      if (err instanceof InvalidDataError) return error(req, "BAD_REQUEST", "e.invalidData");
      if (err instanceof EmptyAnswerError) return error(req, "BAD_REQUEST", "v.answer.required", {}, { text: "v.answer.required" });
      if (err instanceof SessionNotActiveError) return error(req, "CONFLICT", "e.sessionEnded");
      if (err instanceof NotFoundError) return error(req, "NOT_FOUND", "e.notFound");
      if (err instanceof ProfileIncompleteError) return error(req, "PROFILE_INCOMPLETE", "e.profileIncomplete");
      if (err instanceof QuestionNotCurrentError) return error(req, "CONFLICT", "e.questionNotCurrent");
      if (err instanceof NothingToReportError) return error(req, "CONFLICT", "e.nothingToReport");
      // AI failures: whatever was saved before the call stays saved (FR-10).
      if (err instanceof AIUnavailableError) {
        console.error(`[ai-unavailable] ${err.reason}`);
        return error(req, "AI_UNAVAILABLE", "e.aiUnavailable");
      }
      if (err instanceof AIInvalidOutputError) return error(req, "AI_INVALID_OUTPUT", "e.aiInvalid");
      const name = err instanceof Error ? err.name : "UnknownError";
      console.error(`[function-error] ${req.method} ${new URL(req.url).pathname} ${name}`);
      return error(req, "INTERNAL", "e.server");
    }
  };
}
