/**
 * Interview data (PRD §7: InterviewSession, Question, Answer, FeedbackReport; InterviewRepository).
 *
 * AUTHORIZATION RULE (PRD §8, T-08): every method takes the authenticated userId (from the server-side
 * session, never from the client) and scopes its query to rows owned by that user. A row that exists but
 * belongs to someone else is indistinguishable from a missing row: methods return null / false.
 */
import type {
  Difficulty,
  ExperienceLevel,
  Language,
  NextStep,
  QuestionKind,
  Relevance,
  QuestionStatus,
  SessionStatus,
} from "../../../../shared/domain";
import type { Sql } from "../db";
import { EmptyAnswerError, SessionNotActiveError, mapDbError } from "../errors";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
export interface InterviewSession {
  id: string;
  userId: string;
  status: SessionStatus;
  targetRole: string;
  experienceLevel: ExperienceLevel;
  language: Language;
  topics: string[];
  difficulty: Difficulty;
  durationMinutes: number;
  maxQuestions: number;
  startedAt: Date;
  endedAt: Date | null;
  lastActivityAt: Date;
}

export interface NewSession {
  targetRole: string;
  experienceLevel: ExperienceLevel;
  language: Language;
  topics: string[];
  difficulty: Difficulty;
  durationMinutes: number;
  maxQuestions: number;
}

export interface SessionSummary {
  id: string;
  status: SessionStatus;
  targetRole: string;
  difficulty: Difficulty;
  startedAt: Date;
  endedAt: Date | null;
  questionCount: number;
  answeredCount: number;
  overallScore: number | null;
}

export interface Question {
  id: string;
  sessionId: string;
  position: number;
  kind: QuestionKind;
  parentQuestionId: string | null;
  topic: string;
  difficulty: Difficulty;
  prompt: string;
  evaluationGoal: string | null;
  status: QuestionStatus;
  createdAt: Date;
}

export interface NewQuestion {
  kind?: QuestionKind;
  parentQuestionId?: string | null;
  topic: string;
  difficulty: Difficulty;
  prompt: string;
  evaluationGoal?: string | null;
}

export interface Answer {
  id: string;
  questionId: string;
  attempt: number;
  text: string;
  submittedAt: Date;
}

export interface AnswerAnalysis {
  answerId: string;
  relevance: Relevance;
  scores: Record<string, number>;
  rationale: string;
  strengths: string[];
  improvement: string[];
  nextStep: NextStep;
  model: string | null;
  createdAt: Date;
}

export interface FeedbackReport {
  id: string;
  sessionId: string;
  overallScore: number;
  dimensionScores: Record<string, number>;
  strengths: string[];
  gaps: string[];
  recommendations: string[];
  summary: string;
  model: string | null;
  createdAt: Date;
}

const SESSION_COLS = `id, user_id, status, target_role, experience_level, language, topics, difficulty,
  duration_minutes, max_questions, started_at, ended_at, last_activity_at`;

// ---------------------------------------------------------------------------
// Repository
// ---------------------------------------------------------------------------
export class InterviewRepository {
  constructor(private readonly sql: Sql) {}

  // ----- sessions ----------------------------------------------------------

  async createSession(userId: string, input: NewSession): Promise<InterviewSession> {
    try {
      const [s] = await this.sql<InterviewSession[]>`
        insert into app.interview_sessions
          (user_id, target_role, experience_level, language, topics, difficulty, duration_minutes, max_questions)
        values (${userId}, ${input.targetRole}, ${input.experienceLevel}, ${input.language},
                ${this.sql.array(input.topics)}::text[], ${input.difficulty}, ${input.durationMinutes},
                ${input.maxQuestions})
        returning ${this.sql.unsafe(SESSION_COLS)}`;
      return s!;
    } catch (e) {
      return mapDbError(e);
    }
  }

  async getSession(userId: string, sessionId: string): Promise<InterviewSession | null> {
    const [s] = await this.sql<InterviewSession[]>`
      select ${this.sql.unsafe(SESSION_COLS)} from app.interview_sessions
      where id = ${sessionId} and user_id = ${userId}`;
    return s ?? null;
  }

  /** FR-08: the user's own interviews, newest first. */
  async getHistory(userId: string, opts: { limit?: number; offset?: number } = {}): Promise<SessionSummary[]> {
    const limit = Math.min(Math.max(opts.limit ?? 20, 1), 100);
    const offset = Math.max(opts.offset ?? 0, 0);
    const rows = await this.sql<SessionSummary[]>`
      select s.id, s.status, s.target_role, s.difficulty, s.started_at, s.ended_at,
             count(q.id)::int                                   as question_count,
             count(q.id) filter (where q.status = 'answered')::int as answered_count,
             r.overall_score::float8                            as overall_score
      from app.interview_sessions s
      left join app.questions q        on q.session_id = s.id
      left join app.feedback_reports r on r.session_id = s.id
      where s.user_id = ${userId}
      group by s.id, r.overall_score
      order by s.created_at desc
      limit ${limit} offset ${offset}`;
    return rows;
  }

  /** FR-06: user ends (completed) or leaves (abandoned) an in-progress session. */
  async finishSession(
    userId: string,
    sessionId: string,
    status: Exclude<SessionStatus, "in_progress">,
  ): Promise<InterviewSession | null> {
    const [s] = await this.sql<InterviewSession[]>`
      update app.interview_sessions
      set status = ${status}, ended_at = now(), last_activity_at = now()
      where id = ${sessionId} and user_id = ${userId} and status = 'in_progress'
      returning ${this.sql.unsafe(SESSION_COLS)}`;
    return s ?? null;
  }

  /** FR-09 / T-09: deletes the session and (cascade) its questions, answers, analyses and report. */
  async deleteSession(userId: string, sessionId: string): Promise<boolean> {
    const rows = await this.sql`
      delete from app.interview_sessions where id = ${sessionId} and user_id = ${userId} returning id`;
    return rows.length === 1;
  }

  // ----- questions ---------------------------------------------------------

  /**
   * Appends a question at the next position. Locks the session row so concurrent requests
   * cannot create two questions with the same position.
   */
  async addQuestion(userId: string, sessionId: string, q: NewQuestion): Promise<Question | null> {
    try {
      return await this.sql.begin(async (tx) => {
        const [session] = await tx<{ status: SessionStatus }[]>`
          select status from app.interview_sessions
          where id = ${sessionId} and user_id = ${userId} for update`;
        if (!session) return null;
        if (session.status !== "in_progress") throw new SessionNotActiveError();

        if (q.parentQuestionId) {
          const [parent] = await tx`
            select 1 from app.questions where id = ${q.parentQuestionId} and session_id = ${sessionId}`;
          if (!parent) return null;
        }

        const [question] = await tx<Question[]>`
          insert into app.questions (session_id, position, kind, parent_question_id, topic, difficulty, prompt, evaluation_goal)
          values (
            ${sessionId},
            (select coalesce(max(position), 0) + 1 from app.questions where session_id = ${sessionId}),
            ${q.kind ?? (q.parentQuestionId ? "follow_up" : "main")},
            ${q.parentQuestionId ?? null}, ${q.topic}, ${q.difficulty}, ${q.prompt}, ${q.evaluationGoal ?? null})
          returning *`;
        await tx`update app.interview_sessions set last_activity_at = now() where id = ${sessionId}`;
        return question!;
      });
    } catch (e) {
      if (e instanceof SessionNotActiveError) throw e;
      return mapDbError(e);
    }
  }

  async listQuestions(userId: string, sessionId: string): Promise<Question[]> {
    return this.sql<Question[]>`
      select q.* from app.questions q
      join app.interview_sessions s on s.id = q.session_id
      where q.session_id = ${sessionId} and s.user_id = ${userId}
      order by q.position`;
  }

  /** FR-06: skip a pending question. */
  async skipQuestion(userId: string, questionId: string): Promise<Question | null> {
    const [q] = await this.sql<Question[]>`
      update app.questions q set status = 'skipped'
      from app.interview_sessions s
      where q.id = ${questionId} and s.id = q.session_id and s.user_id = ${userId}
        and s.status = 'in_progress' and q.status = 'pending'
      returning q.*`;
    return q ?? null;
  }

  // ----- answers -----------------------------------------------------------

  /**
   * FR-10: persists the answer BEFORE any AI call. Each submission is a new attempt.
   * Returns null if the question does not exist or is not the user's.
   */
  async saveAnswer(userId: string, questionId: string, text: string): Promise<Answer | null> {
    const trimmed = text.trim();
    if (!trimmed) throw new EmptyAnswerError();
    try {
      return await this.sql.begin(async (tx) => {
        const [owner] = await tx<{ sessionId: string; status: SessionStatus }[]>`
          select s.id as session_id, s.status from app.questions q
          join app.interview_sessions s on s.id = q.session_id
          where q.id = ${questionId} and s.user_id = ${userId}
          for update of q`;
        if (!owner) return null;
        if (owner.status !== "in_progress") throw new SessionNotActiveError();

        const [answer] = await tx<Answer[]>`
          insert into app.answers (question_id, attempt, text)
          values (${questionId},
                  (select coalesce(max(attempt), 0) + 1 from app.answers where question_id = ${questionId}),
                  ${trimmed})
          returning *`;
        await tx`update app.questions set status = 'answered' where id = ${questionId}`;
        await tx`update app.interview_sessions set last_activity_at = now() where id = ${owner.sessionId}`;
        return answer!;
      });
    } catch (e) {
      if (e instanceof SessionNotActiveError) throw e;
      return mapDbError(e);
    }
  }

  async listAnswers(userId: string, sessionId: string): Promise<Answer[]> {
    return this.sql<Answer[]>`
      select a.* from app.answers a
      join app.questions q on q.id = a.question_id
      join app.interview_sessions s on s.id = q.session_id
      where s.id = ${sessionId} and s.user_id = ${userId}
      order by q.position, a.attempt`;
  }

  /** All analyses of a session's answers (any attempt), oldest first. */
  async listAnalyses(userId: string, sessionId: string): Promise<(AnswerAnalysis & { questionId: string })[]> {
    return this.sql<(AnswerAnalysis & { questionId: string })[]>`
      select an.*, a.question_id from app.answer_analyses an
      join app.answers a on a.id = an.answer_id
      join app.questions q on q.id = a.question_id
      join app.interview_sessions s on s.id = q.session_id
      where s.id = ${sessionId} and s.user_id = ${userId}
      order by q.position, a.attempt`;
  }

  // ----- AI analysis & report (inputs must already be validated by the AI layer) -----

  async saveAnalysis(
    userId: string,
    answerId: string,
    a: Omit<AnswerAnalysis, "answerId" | "createdAt">,
  ): Promise<AnswerAnalysis | null> {
    try {
      const [row] = await this.sql<AnswerAnalysis[]>`
        insert into app.answer_analyses (answer_id, relevance, scores, rationale, strengths, improvement, next_step, model)
        select ${answerId}, ${a.relevance}, ${this.sql.json(a.scores)}, ${a.rationale}, ${this.sql.array(a.strengths)}::text[],
               ${this.sql.array(a.improvement)}::text[], ${a.nextStep}, ${a.model}
        where exists (
          select 1 from app.answers an
          join app.questions q on q.id = an.question_id
          join app.interview_sessions s on s.id = q.session_id
          where an.id = ${answerId} and s.user_id = ${userId})
        on conflict (answer_id) do update set
          relevance = excluded.relevance, scores = excluded.scores, rationale = excluded.rationale, strengths = excluded.strengths,
          improvement = excluded.improvement, next_step = excluded.next_step, model = excluded.model,
          created_at = now()
        returning *`;
      return row ?? null;
    } catch (e) {
      return mapDbError(e);
    }
  }

  /** At most one report per session (PRD §7); regenerating replaces it. */
  async saveReport(
    userId: string,
    sessionId: string,
    r: Omit<FeedbackReport, "id" | "sessionId" | "createdAt">,
  ): Promise<FeedbackReport | null> {
    try {
      const [row] = await this.sql<FeedbackReport[]>`
        insert into app.feedback_reports
          (session_id, overall_score, dimension_scores, strengths, gaps, recommendations, summary, model)
        select ${sessionId}, ${r.overallScore}, ${this.sql.json(r.dimensionScores)},
               ${this.sql.array(r.strengths)}::text[], ${this.sql.array(r.gaps)}::text[],
               ${this.sql.array(r.recommendations)}::text[], ${r.summary}, ${r.model}
        where exists (select 1 from app.interview_sessions where id = ${sessionId} and user_id = ${userId})
        on conflict (session_id) do update set
          overall_score = excluded.overall_score, dimension_scores = excluded.dimension_scores,
          strengths = excluded.strengths, gaps = excluded.gaps, recommendations = excluded.recommendations,
          summary = excluded.summary, model = excluded.model, created_at = now()
        returning id, session_id, overall_score::float8 as overall_score, dimension_scores, strengths, gaps,
                  recommendations, summary, model, created_at`;
      return row ?? null;
    } catch (e) {
      return mapDbError(e);
    }
  }

  async getReport(userId: string, sessionId: string): Promise<FeedbackReport | null> {
    const [row] = await this.sql<FeedbackReport[]>`
      select r.id, r.session_id, r.overall_score::float8 as overall_score, r.dimension_scores, r.strengths,
             r.gaps, r.recommendations, r.summary, r.model, r.created_at
      from app.feedback_reports r
      join app.interview_sessions s on s.id = r.session_id
      where r.session_id = ${sessionId} and s.user_id = ${userId}`;
    return row ?? null;
  }
}
