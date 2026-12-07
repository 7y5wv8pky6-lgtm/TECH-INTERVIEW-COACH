/**
 * Shared API contract between frontend/ and netlify/functions/.
 * RULE (CLAUDE.md §2.1): types, constants and validation schemas only.
 * No secrets, no environment access, no runtime dependencies on Node or the browser.
 */
import type {
  Difficulty,
  ExperienceLevel,
  Language,
  QuestionKind,
  QuestionStatus,
  Relevance,
  RubricDimension,
  SessionStatus,
} from "./domain";

/** All browser → server traffic goes through this prefix (routed in netlify.toml). */
export const API_PREFIX = "/api" as const;

/** Uniform error body returned by every function. */
export interface ApiError {
  error: {
    code: ApiErrorCode;
    message: string;
    /** Stable message key (shared/messages.ts) — `message` is its translation for the request language. */
    key?: string;
    /** Per-field validation messages, translated (BAD_REQUEST from schema validation). */
    fields?: Record<string, string>;
    /** Per-field message keys. */
    fieldKeys?: Record<string, string>;
  };
}

export type ApiErrorCode =
  | "BAD_REQUEST"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "METHOD_NOT_ALLOWED"
  | "CONFLICT"
  | "PROFILE_INCOMPLETE"
  | "UNSUPPORTED_MEDIA_TYPE"
  | "AI_UNAVAILABLE"
  | "AI_INVALID_OUTPUT"
  | "INTERNAL";

/** GET /api/health */
export interface HealthResponse {
  status: "ok";
  service: "tech-interview-coach";
  version: string;
  time: string; // ISO-8601
  /**
   * Whether each backend dependency has its configuration present.
   * Booleans only — never values, never variable names of secrets.
   */
  config: {
    ai: boolean;
    database: boolean;
    auth: boolean;
  };
  /** Live connectivity checks. No error details are exposed. */
  checks: {
    database: DependencyCheck;
  };
}

export type DependencyCheck = "ok" | "error" | "not_configured";

// ---------------------------------------------------------------------------
// Auth & profile (stage 3)
// ---------------------------------------------------------------------------
/** A user as the client sees it — never includes the password hash. */
export interface PublicUser {
  id: string;
  email: string;
  name: string;
  createdAt: string; // ISO-8601
}

export interface PublicProfile {
  targetRole: string;
  experienceLevel: ExperienceLevel;
  language: Language;
  topics: string[];
  updatedAt: string; // ISO-8601
}

/** POST /api/auth/register (201), POST /api/auth/login (200), GET /api/me (200) */
export interface SessionResponse {
  user: PublicUser;
  profile: PublicProfile | null;
  /** T-03: an interview cannot start until this is true. */
  profileComplete: boolean;
}

/** GET/PUT /api/profile */
export interface ProfileResponse {
  profile: PublicProfile | null;
  profileComplete: boolean;
}

// ---------------------------------------------------------------------------
// Interviews (stage 4)
// ---------------------------------------------------------------------------

/**
 * What the client should do next (the server owns the interview state machine):
 * - answer:          show currentQuestion and wait for an answer / skip / finish
 * - advance:         call POST /api/interviews/:id/next (generate the next question, or retry an analysis
 *                    that failed — the answer itself is already saved)
 * - finish:          limits reached (questions or time) → call POST /api/interviews/:id/finish
 * - generate_report: interview completed but the report is missing → POST /api/interviews/:id/report
 * - view_report:     report ready → GET /api/interviews/:id/report
 * - none:            closed without a report (e.g. no answers were given)
 */
export type InterviewNextAction = "answer" | "advance" | "finish" | "generate_report" | "view_report" | "none";

export interface InterviewSessionDTO {
  id: string;
  status: SessionStatus;
  targetRole: string;
  experienceLevel: ExperienceLevel;
  language: Language;
  topics: string[];
  difficulty: Difficulty;
  durationMinutes: number;
  maxQuestions: number;
  startedAt: string;
  endedAt: string | null;
}

export interface InterviewQuestionDTO {
  id: string;
  position: number;
  kind: QuestionKind;
  /** A follow-up created because the previous answer was off-topic or unclear (PRD §3.2). */
  isClarification: boolean;
  topic: string;
  difficulty: Difficulty;
  prompt: string;
  status: QuestionStatus;
}

export interface InterviewStateResponse {
  session: InterviewSessionDTO;
  currentQuestion: InterviewQuestionDTO | null;
  progress: {
    mainAsked: number;
    maxQuestions: number;
    answered: number;
    skipped: number;
    elapsedSeconds: number;
    remainingSeconds: number;
    timeUp: boolean;
  };
  next: InterviewNextAction;
  hasReport: boolean;
}

export interface InterviewSummaryDTO {
  id: string;
  status: SessionStatus;
  targetRole: string;
  difficulty: Difficulty;
  startedAt: string;
  endedAt: string | null;
  questionCount: number;
  answeredCount: number;
  overallScore: number | null;
}

/** GET /api/interviews */
export interface InterviewListResponse {
  interviews: InterviewSummaryDTO[];
}

export interface RubricItemDTO {
  dimension: RubricDimension;
  weight: number; // 0..1
}

export interface ReportItemDTO {
  questionId: string;
  position: number;
  kind: QuestionKind;
  isClarification: boolean;
  topic: string;
  prompt: string;
  status: QuestionStatus;
  /** False when a later clarified answer replaced this one in the score. */
  countedInScore: boolean;
  answer: string | null;
  analysis: {
    relevance: Relevance;
    scores: Record<RubricDimension, number>;
    weightedScore: number;
    rationale: string;
    strengths: string[];
    improvements: string[];
  } | null;
}

/** GET/POST /api/interviews/:id/report */
export interface ReportResponse {
  session: InterviewSessionDTO;
  report: {
    overallScore: number;
    dimensionScores: Record<RubricDimension, number>;
    summary: string;
    strengths: string[];
    gaps: string[];
    recommendations: string[];
    createdAt: string;
  };
  rubric: RubricItemDTO[];
  items: ReportItemDTO[];
}
