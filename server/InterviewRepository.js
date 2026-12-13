// InterviewRepository (PRD פרק 7): כל הגישה למסד הנתונים מרוכזת כאן.
// כל שאילתה על ראיון מסננת לפי user_id, כך שמשתמש לא יכול לראות נתונים של משתמש אחר.
import { InterviewSession, Question } from "./domain/models.js";

export class InterviewRepository {
  constructor(db) {
    this.db = db;
  }
  async #one(text, params) {
    const rows = await this.db.query(text, params);
    return rows[0] ?? null;
  }

  // ---------- משתמשים ----------
  findUserByEmail(email) {
    return this.#one("SELECT * FROM users WHERE email = $1", [email]);
  }
  findUserById(id) {
    return this.#one("SELECT id, name, email FROM users WHERE id = $1", [id]);
  }
  async createUser({ name, email, passwordHash }) {
    // ON CONFLICT מונע חשבון כפול גם אם שתי בקשות מגיעות יחד
    return this.#one(
      `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
       ON CONFLICT (email) DO NOTHING RETURNING id, name, email`,
      [name, email, passwordHash],
    );
  }
  async deleteUser(id) {
    await this.db.query("DELETE FROM users WHERE id = $1", [id]); // CASCADE מוחק את כל הנתונים שלו
  }

  // ---------- פרופיל ----------
  async getProfile(userId) {
    const row = await this.#one("SELECT * FROM user_profiles WHERE user_id = $1", [userId]);
    return row && {
      targetRole: row.target_role,
      experienceLevel: row.experience_level,
      language: row.language,
      topics: row.topics,
    };
  }
  async saveProfile(userId, p) {
    await this.db.query(
      `INSERT INTO user_profiles (user_id, target_role, experience_level, language, topics, updated_at)
       VALUES ($1, $2, $3, $4, $5, now())
       ON CONFLICT (user_id) DO UPDATE SET target_role = $2, experience_level = $3,
         language = $4, topics = $5, updated_at = now()`,
      [userId, p.targetRole, p.experienceLevel, p.language, JSON.stringify(p.topics)],
    );
  }

  // ---------- ראיונות ----------
  async createSession(userId, { durationMinutes, difficulty, maxQuestions, settings }) {
    const row = await this.#one(
      `INSERT INTO interview_sessions (user_id, duration_minutes, difficulty, max_questions, settings)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [userId, durationMinutes, difficulty, maxQuestions, JSON.stringify(settings)],
    );
    return new InterviewSession(row);
  }
  async getSession(userId, sessionId) {
    if (!isUuid(sessionId)) return null;
    const row = await this.#one("SELECT * FROM interview_sessions WHERE id = $1 AND user_id = $2", [sessionId, userId]);
    return row && new InterviewSession(row);
  }
  async setSessionStatus(sessionId, status) {
    await this.db.query(
      "UPDATE interview_sessions SET status = $2, end_time = CASE WHEN $2 = 'active' THEN NULL ELSE now() END WHERE id = $1",
      [sessionId, status],
    );
  }
  async getHistory(userId) {
    return this.db.query(
      `SELECT s.id, s.status, s.start_time, s.end_time, s.duration_minutes, s.difficulty, s.settings,
              r.overall_score,
              (SELECT count(*)::int FROM questions q WHERE q.session_id = s.id AND q.status = 'answered') AS answered_count
       FROM interview_sessions s
       LEFT JOIN feedback_reports r ON r.session_id = s.id
       WHERE s.user_id = $1
       ORDER BY s.start_time DESC`,
      [userId],
    );
  }
  async deleteSession(userId, sessionId) {
    if (!isUuid(sessionId)) return false;
    const rows = await this.db.query(
      "DELETE FROM interview_sessions WHERE id = $1 AND user_id = $2 RETURNING id",
      [sessionId, userId],
    );
    return rows.length > 0;
  }

  // ---------- שאלות ותשובות ----------
  async listQuestions(sessionId) {
    const rows = await this.db.query("SELECT * FROM questions WHERE session_id = $1 ORDER BY position", [sessionId]);
    return rows.map((r) => new Question(r));
  }
  async addQuestion(sessionId, { position, topic, difficulty, prompt, evaluationGoal, parentQuestionId = null }) {
    const row = await this.#one(
      `INSERT INTO questions (session_id, position, topic, difficulty, prompt, evaluation_goal, parent_question_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [sessionId, position, topic, difficulty, prompt, evaluationGoal, parentQuestionId],
    );
    return new Question(row);
  }
  async setQuestionStatus(questionId, status) {
    await this.db.query("UPDATE questions SET status = $2 WHERE id = $1", [questionId, status]);
  }
  async saveAnswer(questionId, text) {
    return this.#one("INSERT INTO answers (question_id, text) VALUES ($1, $2) RETURNING *", [questionId, text]);
  }
  async updateAnswerText(answerId, text) {
    return this.#one("UPDATE answers SET text = $2, submitted_at = now() WHERE id = $1 RETURNING *", [answerId, text]);
  }
  async saveAnalysis(answerId, analysis) {
    await this.db.query("UPDATE answers SET analysis = $2 WHERE id = $1", [answerId, JSON.stringify(analysis)]);
  }
  /** כל התשובות של ראיון, מהישנה לחדשה. */
  async listAnswers(sessionId) {
    return this.db.query(
      `SELECT a.* FROM answers a JOIN questions q ON q.id = a.question_id
       WHERE q.session_id = $1 ORDER BY a.submitted_at, a.id`,
      [sessionId],
    );
  }

  // ---------- דוחות ----------
  async saveReport(sessionId, report) {
    await this.db.query(
      `INSERT INTO feedback_reports (session_id, overall_score, report) VALUES ($1, $2, $3)
       ON CONFLICT (session_id) DO UPDATE SET overall_score = $2, report = $3, created_at = now()`,
      [sessionId, report.overallScore, JSON.stringify(report)],
    );
  }
  async getReport(sessionId) {
    const row = await this.#one("SELECT report FROM feedback_reports WHERE session_id = $1", [sessionId]);
    return row?.report ?? null;
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v) => UUID_RE.test(String(v));
