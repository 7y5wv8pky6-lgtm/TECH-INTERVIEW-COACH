// מחלקות הדומיין לפי פרק 7 ב-PRD (תכנון מונחה עצמים).
// המחלקות האלה מחזיקות את הכללים העסקיים; השמירה במסד נעשית ב-InterviewRepository.
import { z } from "zod";
import {
  ROLES, EXPERIENCE_LEVELS, LANGUAGES, TOPICS, DIFFICULTIES, DURATIONS, RUBRIC, MAX_ANSWER_LENGTH,
} from "./constants.js";
import { HttpError } from "../errors.js";

function parseOrThrow(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const fields = result.error.issues.map((i) => i.path.join(".") || "input");
    throw new HttpError(400, "VALIDATION", "יש שדות חסרים או לא תקינים.", { fields });
  }
  return result.data;
}

export class User {
  static registrationSchema = z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().toLowerCase().email().max(200),
    password: z.string().min(8).max(200),
  });
  static loginSchema = z.object({
    email: z.string().trim().toLowerCase().email(),
    password: z.string().min(1),
  });

  constructor({ id, name, email }) {
    this.id = id;
    this.name = name;
    this.email = email;
  }

  static validateRegistration(data) {
    return parseOrThrow(User.registrationSchema, data);
  }
  static validateLogin(data) {
    return parseOrThrow(User.loginSchema, data);
  }
  toJSON() {
    return { id: this.id, name: this.name, email: this.email };
  }
}

export class UserProfile {
  static schema = z.object({
    targetRole: z.enum(ROLES),
    experienceLevel: z.enum(EXPERIENCE_LEVELS),
    language: z.enum(LANGUAGES),
    topics: z.array(z.enum(TOPICS)).min(1).max(TOPICS.length),
  });

  constructor({ targetRole, experienceLevel, language, topics }) {
    this.targetRole = targetRole;
    this.experienceLevel = experienceLevel;
    this.language = language;
    this.topics = topics;
  }

  static validateProfile(data) {
    return new UserProfile(parseOrThrow(UserProfile.schema, data));
  }
  /** האם הפרופיל מלא מספיק כדי להתחיל ראיון (קריטריון קבלה: פרופיל). */
  isComplete() {
    return UserProfile.schema.safeParse(this).success;
  }
}

export class InterviewSession {
  static settingsSchema = z.object({
    durationMinutes: z.coerce.number().refine((v) => v in DURATIONS, "duration"),
    difficulty: z.enum(DIFFICULTIES),
  });

  constructor(row) {
    this.id = row.id;
    this.userId = row.user_id;
    this.status = row.status;
    this.durationMinutes = row.duration_minutes;
    this.difficulty = row.difficulty;
    this.maxQuestions = row.max_questions;
    this.settings = row.settings;
    this.startTime = new Date(row.start_time);
    this.endTime = row.end_time ? new Date(row.end_time) : null;
  }

  static validateSettings(data) {
    const s = parseOrThrow(InterviewSession.settingsSchema, data);
    return { ...s, maxQuestions: DURATIONS[s.durationMinutes] };
  }
  isActive() {
    return this.status === "active";
  }
  isTimeUp(now = new Date()) {
    return now.getTime() > this.startTime.getTime() + this.durationMinutes * 60_000;
  }
  /** אפשר לשאול עוד שאלה ראשית? */
  canAskMore(mainQuestionCount, now = new Date()) {
    return mainQuestionCount < this.maxQuestions && !this.isTimeUp(now);
  }
  toJSON() {
    return {
      id: this.id,
      status: this.status,
      durationMinutes: this.durationMinutes,
      difficulty: this.difficulty,
      maxQuestions: this.maxQuestions,
      settings: this.settings,
      startTime: this.startTime,
      endTime: this.endTime,
    };
  }
}

export class Question {
  constructor(row) {
    this.id = row.id;
    this.sessionId = row.session_id;
    this.position = row.position;
    this.topic = row.topic;
    this.difficulty = row.difficulty;
    this.prompt = row.prompt;
    this.evaluationGoal = row.evaluation_goal;
    this.parentQuestionId = row.parent_question_id;
    this.status = row.status;
  }
  isFollowUp() {
    return Boolean(this.parentQuestionId);
  }
  getFollowUpContext(answerText) {
    return { question: this.prompt, topic: this.topic, evaluationGoal: this.evaluationGoal, answer: answerText };
  }
  toJSON() {
    return {
      id: this.id,
      position: this.position,
      topic: this.topic,
      difficulty: this.difficulty,
      prompt: this.prompt,
      isFollowUp: this.isFollowUp(),
      status: this.status,
    };
  }
}

export class Answer {
  /** מנרמל רווחים ושורות ריקות; לא משנה את התוכן עצמו. */
  static normalizeText(text) {
    return String(text ?? "")
      .replace(/\r\n/g, "\n")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }
  static isEmpty(text) {
    return Answer.normalizeText(text).length === 0;
  }
  static validate(text) {
    const normalized = Answer.normalizeText(text);
    if (!normalized) throw new HttpError(400, "EMPTY_ANSWER", "התשובה ריקה. כתבו תשובה או דלגו על השאלה.");
    if (normalized.length > MAX_ANSWER_LENGTH) {
      throw new HttpError(400, "ANSWER_TOO_LONG", `התשובה ארוכה מדי (עד ${MAX_ANSWER_LENGTH} תווים).`);
    }
    return normalized;
  }
}

export class FeedbackReport {
  /**
   * מחשב ציונים בשרת (לא סומכים על ה-AI בחשבון).
   * @param {Array<{scores: Record<string, number>}>} analyses ניתוחים תקינים של תשובות
   */
  static calculateSummary(analyses) {
    const dims = Object.keys(RUBRIC);
    const dimensions = {};
    for (const d of dims) {
      const values = analyses.map((a) => a.scores[d]);
      dimensions[d] = values.length ? Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 10) : 0;
    }
    const overallScore = Math.round(dims.reduce((sum, d) => sum + dimensions[d] * RUBRIC[d], 0));
    return { overallScore, dimensions };
  }

  static reportSchema = z.object({
    overallScore: z.number().int().min(0).max(100),
    dimensions: z.object(Object.fromEntries(Object.keys(RUBRIC).map((d) => [d, z.number().min(0).max(100)]))),
    summary: z.string().min(1),
    strengths: z.array(z.string().min(1)).min(1),
    gaps: z.array(z.string().min(1)).min(1),
    recommendations: z.array(z.string().min(1)).min(1),
    answeredCount: z.number().int().min(1),
    skippedCount: z.number().int().min(0),
  }).passthrough();

  /** דוח חסר או פגום לא נשמר ולא מוצג (קריטריון קבלה: דוח משוב). */
  static validateReport(report) {
    const r = FeedbackReport.reportSchema.safeParse(report);
    if (!r.success) throw new HttpError(502, "INVALID_REPORT", "הדוח שנוצר לא תקין ולכן לא יוצג. נסו שוב.");
    return r.data;
  }
}
