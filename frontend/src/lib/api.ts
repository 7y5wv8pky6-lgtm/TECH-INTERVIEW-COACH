/**
 * The ONLY network layer of the client (CLAUDE.md §2.2).
 * Every request goes to same-origin /api/* — never to an AI provider, database or external API.
 * The session lives in an HttpOnly cookie that this code cannot (and should not) read.
 */
import {
  API_PREFIX,
  type ApiError,
  type HealthResponse,
  type InterviewListResponse,
  type InterviewStateResponse,
  type ProfileResponse,
  type ReportResponse,
  type SessionResponse,
} from "../../../shared/api";
import { message, type UiLang } from "../../../shared/messages";
import type { LoginInput, ProfileInput, RegisterInput, StartInterviewInput } from "../../../shared/schemas";

/** Set by the I18nProvider; sent as Accept-Language so API messages arrive in the UI language. */
let apiLang: UiLang = "he";
export function setApiLanguage(lang: UiLang) {
  apiLang = lang;
}

export class ApiRequestError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

async function request<T>(path: `/${string}`, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(`${API_PREFIX}${path}`, {
      ...rest,
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        "Accept-Language": apiLang,
        ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(rest.headers ?? {}),
      },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch {
    throw new ApiRequestError(0, "NETWORK", message(apiLang, "e.network"));
  }

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    throw new ApiRequestError(res.status, "BAD_RESPONSE", message(apiLang, "e.badResponse"));
  }

  if (!res.ok) {
    const err = (body as ApiError | null)?.error;
    throw new ApiRequestError(
      res.status,
      err?.code ?? "UNKNOWN",
      err?.message ?? message(apiLang, "e.server"),
      err?.fields ?? {},
    );
  }
  return body as T;
}

export const api = {
  health: (signal?: AbortSignal) => request<HealthResponse>("/health", { signal }),

  register: (input: RegisterInput) => request<SessionResponse>("/auth/register", { method: "POST", json: input }),
  login: (input: LoginInput) => request<SessionResponse>("/auth/login", { method: "POST", json: input }),
  logout: () => request<void>("/auth/logout", { method: "POST" }),
  me: (signal?: AbortSignal) => request<SessionResponse>("/me", { signal }),

  getProfile: () => request<ProfileResponse>("/profile"),
  saveProfile: (input: ProfileInput) => request<ProfileResponse>("/profile", { method: "PUT", json: input }),
  deleteAccount: (password: string) => request<void>("/me", { method: "DELETE", json: { password } }),

  listInterviews: () => request<InterviewListResponse>("/interviews"),
  startInterview: (input: StartInterviewInput) =>
    request<InterviewStateResponse>("/interviews", { method: "POST", json: input }),
  interview: (id: string) => request<InterviewStateResponse>(`/interviews/${id}`),
  answer: (id: string, questionId: string, text: string) =>
    request<InterviewStateResponse>(`/interviews/${id}/answer`, { method: "POST", json: { questionId, text } }),
  skip: (id: string, questionId: string) =>
    request<InterviewStateResponse>(`/interviews/${id}/skip`, { method: "POST", json: { questionId } }),
  advance: (id: string) => request<InterviewStateResponse>(`/interviews/${id}/next`, { method: "POST" }),
  finish: (id: string) => request<InterviewStateResponse>(`/interviews/${id}/finish`, { method: "POST" }),
  report: (id: string) => request<ReportResponse>(`/interviews/${id}/report`),
  generateReport: (id: string) => request<ReportResponse>(`/interviews/${id}/report`, { method: "POST" }),
  deleteInterview: (id: string) => request<void>(`/interviews/${id}`, { method: "DELETE" }),
};

/** AI failures where anything already saved stays saved — the UI offers a retry. */
export const isAIError = (e: unknown) =>
  e instanceof ApiRequestError && (e.code === "AI_UNAVAILABLE" || e.code === "AI_INVALID_OUTPUT");
