/**
 * Request validation schemas — used by the server (authoritative) and by the client (UX only).
 * Error messages are message KEYS (see shared/messages.ts), translated by whichever side shows them.
 */
import { z } from "zod";
import { DIFFICULTIES, DURATION_OPTIONS, EXPERIENCE_LEVELS, LANGUAGES, LIMITS } from "./domain";
import { isMessageKey, type MessageKey } from "./messages";

const email = z
  .string({ required_error: "v.email.required" })
  .trim()
  .min(1, "v.email.required")
  .max(254, "v.email.tooLong")
  .email("v.email.invalid")
  .transform((v) => v.toLowerCase());

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

const newPassword = z
  .string({ required_error: "v.password.required" })
  .min(PASSWORD_MIN, "v.password.min")
  .max(PASSWORD_MAX, "v.password.max")
  .regex(/\p{L}/u, "v.password.letter")
  .regex(/\d/, "v.password.digit");

export const registerSchema = z.object({
  name: z
    .string({ required_error: "v.name.required" })
    .trim()
    .min(1, "v.name.required")
    .max(LIMITS.nameMax, "v.name.tooLong"),
  email,
  password: newPassword,
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email,
  // No strength rules on login — just presence and an upper bound.
  password: z.string({ required_error: "v.password.required" }).min(1, "v.password.required").max(PASSWORD_MAX),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const profileSchema = z.object({
  targetRole: z
    .string({ required_error: "v.targetRole.required" })
    .trim()
    .min(1, "v.targetRole.required")
    .max(LIMITS.targetRoleMax, "v.targetRole.tooLong"),
  experienceLevel: z.enum(EXPERIENCE_LEVELS, { errorMap: () => ({ message: "v.experience.required" }) }),
  language: z.enum(LANGUAGES, { errorMap: () => ({ message: "v.language.required" }) }),
  topics: z
    .array(z.string().trim().min(1).max(60, "v.topic.tooLong"), { required_error: "v.topics.min" })
    .transform((list) => [...new Set(list)])
    .pipe(
      z
        .array(z.string())
        .min(LIMITS.topicsMin, "v.topics.min")
        .max(LIMITS.topicsMax, "v.topics.max"),
    ),
});
export type ProfileInput = z.infer<typeof profileSchema>;

// ---------------------------------------------------------------------------
// Interview (stage 4)
// ---------------------------------------------------------------------------
export const startInterviewSchema = z.object({
  durationMinutes: z
    .number({ required_error: "v.duration.required", invalid_type_error: "v.duration.required" })
    .refine((v) => (DURATION_OPTIONS as readonly number[]).includes(v), "v.duration.required"),
  difficulty: z.enum(DIFFICULTIES, { errorMap: () => ({ message: "v.difficulty.required" }) }),
});
export type StartInterviewInput = z.infer<typeof startInterviewSchema>;

const questionId = z.string({ required_error: "v.questionId.invalid" }).uuid("v.questionId.invalid");

/** T-04: an empty/whitespace answer is rejected here, before anything is stored or sent to the AI. */
export const answerSchema = z.object({
  questionId,
  text: z
    .string({ required_error: "v.answer.required" })
    .trim()
    .min(1, "v.answer.required")
    .max(LIMITS.answerMax, "v.answer.tooLong"),
});
export type AnswerInput = z.infer<typeof answerSchema>;

export const skipSchema = z.object({ questionId });

/** Flattens a ZodError into { field: messageKey } for forms and API errors. */
export function fieldErrors(error: z.ZodError): Record<string, MessageKey> {
  const out: Record<string, MessageKey> = {};
  for (const issue of error.issues) {
    const key = issue.path[0] === undefined ? "_" : String(issue.path[0]);
    if (!(key in out)) out[key] = isMessageKey(issue.message) ? issue.message : "v.invalid";
  }
  return out;
}

/** Account deletion requires re-entering the password (FR-09). */
export const deleteAccountSchema = z.object({
  password: z.string({ required_error: "v.password.required" }).min(1, "v.password.required").max(PASSWORD_MAX),
});

/** Suggestions shown in the profile screen (free text is also allowed). */
export const ROLE_SUGGESTIONS = [
  "Backend Developer",
  "Frontend Developer",
  "Full Stack Developer",
  "Data Analyst",
  "Data Scientist",
  "DevOps Engineer",
  "QA Engineer",
  "Mobile Developer",
] as const;

export const TOPIC_SUGGESTIONS_HE = [
  "OOP",
  "מבני נתונים",
  "אלגוריתמים",
  "SQL ומסדי נתונים",
  "REST API",
  "JavaScript",
  "Python",
  "Java",
  "React",
  "מערכות הפעלה",
  "רשתות",
  "System Design",
  "Git",
  "בדיקות תוכנה",
  "ענן ו-DevOps",
] as const;

export const TOPIC_SUGGESTIONS_EN = [
  "OOP",
  "Data structures",
  "Algorithms",
  "SQL & databases",
  "REST API",
  "JavaScript",
  "Python",
  "Java",
  "React",
  "Operating systems",
  "Networking",
  "System Design",
  "Git",
  "Software testing",
  "Cloud & DevOps",
] as const;

export const TOPIC_SUGGESTIONS = { he: TOPIC_SUGGESTIONS_HE, en: TOPIC_SUGGESTIONS_EN } as const;
