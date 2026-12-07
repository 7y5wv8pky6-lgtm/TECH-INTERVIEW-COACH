/**
 * Domain constants shared by client and server.
 * Must stay in sync with the CHECK constraints in db/migrations/0001_init.sql
 * (tests/db.repositories.test.ts asserts that the database rejects values outside these lists).
 */

export const EXPERIENCE_LEVELS = ["0-2", "3-5", "6+"] as const;
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];

export const LANGUAGES = ["he", "en"] as const;
export type Language = (typeof LANGUAGES)[number];

export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const SESSION_STATUSES = ["in_progress", "completed", "abandoned"] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

export const QUESTION_KINDS = ["main", "follow_up"] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];

export const QUESTION_STATUSES = ["pending", "answered", "skipped"] as const;
export type QuestionStatus = (typeof QUESTION_STATUSES)[number];

/** What the AI recommends after analysing an answer (PRD §10). */
export const NEXT_STEPS = ["follow_up", "next_question", "clarify"] as const;
export type NextStep = (typeof NEXT_STEPS)[number];

/** How the AI judged the answer's relevance to the question (PRD §3.2 edge cases). */
export const RELEVANCE = ["relevant", "off_topic", "unclear"] as const;
export type Relevance = (typeof RELEVANCE)[number];

/** Rubric dimensions (PRD §10.1). Weights live on the server (_lib/ai/rubric.ts). */
export const RUBRIC_DIMENSIONS = ["correctness", "communication", "problemSolving", "completeness"] as const;
export type RubricDimension = (typeof RUBRIC_DIMENSIONS)[number];

/** Interview length options (PRD §15 suggestion: 10/20/30 minutes). */
export const DURATION_OPTIONS = [10, 20, 30] as const;
export type DurationOption = (typeof DURATION_OPTIONS)[number];

export const LIMITS = {
  nameMax: 100,
  targetRoleMax: 100,
  topicsMin: 1,
  topicsMax: 10,
  answerMax: 10_000,
  promptMax: 4_000,
  durationMinutes: { min: 5, max: 60 },
  maxQuestions: { min: 1, max: 30 },
} as const;
