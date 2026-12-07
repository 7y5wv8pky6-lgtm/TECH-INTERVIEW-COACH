/**
 * InterviewService — the interview state machine (PRD §3 happy path + §3.2 edge cases).
 *
 * Design rules:
 *  - The server owns the state; the client is told what to do next (`next`).
 *  - At most ONE AI call per request, so each request fits Netlify's ~10s synchronous limit.
 *  - Answers are saved BEFORE the AI is called (FR-10). If the AI fails, the answer stays saved and
 *    `next` becomes "advance", so POST /next retries the analysis without re-sending the answer (T-07).
 *  - Only validated AI output is stored (T-06).
 *  - The AI never receives name/email — only practice settings and the interview text.
 */
import type {
  InterviewNextAction,
  InterviewQuestionDTO,
  InterviewStateResponse,
  ReportItemDTO,
  ReportResponse,
} from "../../../../shared/api";
import { RUBRIC_DIMENSIONS, type Difficulty } from "../../../../shared/domain";
import type { AIInterviewService } from "../ai/aiInterviewService";
import { AIInvalidOutputError, AIUnavailableError } from "../ai/types";
import { aggregate, RUBRIC, weightedScore, type Scores } from "../ai/rubric";
import { isProfileComplete } from "../dto";
import { NotFoundError, NothingToReportError, ProfileIncompleteError, QuestionNotCurrentError, SessionNotActiveError } from "../errors";
import type { InterviewContext } from "../prompts/interview";
import type {
  Answer,
  AnswerAnalysis,
  InterviewRepository,
  InterviewSession,
  Question,
} from "../repositories/interviewRepository";
import type { UserRepository } from "../repositories/userRepository";
import { toSessionDTO } from "./dto";

/** At most this many follow-ups (incl. clarifications) per main question — prevents endless loops. */
export const MAX_FOLLOW_UPS_PER_QUESTION = 2;

/** Main-question budget per interview length (pending decision D-07; easy to change here). */
export function questionsForDuration(minutes: number): number {
  return Math.max(3, Math.round(minutes / 2.5)); // 10→4, 20→8, 30→12
}

type AnalysisRow = AnswerAnalysis & { questionId: string };

interface Snapshot {
  session: InterviewSession;
  questions: Question[];
  answers: Answer[];
  analyses: AnalysisRow[];
  hasReport: boolean;
}

export class InterviewService {
  constructor(
    private readonly repo: InterviewRepository,
    private readonly users: UserRepository,
    private readonly ai: AIInterviewService,
    private readonly now: () => Date = () => new Date(),
  ) {}

  // -------------------------------------------------------------------------
  // Commands
  // -------------------------------------------------------------------------

  /** FR-02/FR-03 + T-03: starts an interview from the saved profile and asks the first question. */
  async start(userId: string, input: { durationMinutes: number; difficulty: Difficulty }): Promise<InterviewStateResponse> {
    const profile = await this.users.getProfile(userId);
    if (!profile || !isProfileComplete(profile)) throw new ProfileIncompleteError();

    // One active interview at a time: earlier unfinished ones are marked "abandoned" (PRD §3.2, leaving mid-way).
    for (const s of await this.repo.getHistory(userId, { limit: 100 })) {
      if (s.status === "in_progress") await this.repo.finishSession(userId, s.id, "abandoned");
    }

    const session = await this.repo.createSession(userId, {
      targetRole: profile.targetRole,
      experienceLevel: profile.experienceLevel,
      language: profile.language,
      topics: profile.topics,
      difficulty: input.difficulty,
      durationMinutes: input.durationMinutes,
      maxQuestions: questionsForDuration(input.durationMinutes),
    });

    try {
      await this.generateMainQuestion(userId, await this.snapshot(userId, session.id));
    } catch (e) {
      // AI failure: the session exists; the client sees next="advance" and retries via POST /next.
      if (!(e instanceof AIUnavailableError || e instanceof AIInvalidOutputError)) throw e;
    }
    return this.state(userId, session.id);
  }

  /** FR-04/FR-05: save the answer first, then analyse it (may add a follow-up question). */
  async submitAnswer(userId: string, sessionId: string, questionId: string, text: string): Promise<InterviewStateResponse> {
    const snap = await this.snapshot(userId, sessionId);
    this.assertActive(snap);
    const question = this.assertCurrent(snap, questionId);

    const answer = await this.repo.saveAnswer(userId, question.id, text); // persisted before any AI call
    if (!answer) throw new NotFoundError();

    await this.analyze(userId, await this.snapshot(userId, sessionId), question, answer); // AI errors propagate; answer is safe
    return this.state(userId, sessionId);
  }

  /** FR-06: skip the current question. No AI call; the client then calls /next. */
  async skip(userId: string, sessionId: string, questionId: string): Promise<InterviewStateResponse> {
    const snap = await this.snapshot(userId, sessionId);
    this.assertActive(snap);
    const question = this.assertCurrent(snap, questionId);
    if (!(await this.repo.skipQuestion(userId, question.id))) throw new QuestionNotCurrentError();
    return this.state(userId, sessionId);
  }

  /**
   * Moves the interview forward by one step: retries a pending analysis, or generates the next main
   * question. Idempotent when there is already a question waiting for an answer.
   */
  async advance(userId: string, sessionId: string): Promise<InterviewStateResponse> {
    const snap = await this.snapshot(userId, sessionId);
    this.assertActive(snap);

    if (!pendingQuestion(snap.questions)) {
      const unanalysed = this.unanalysedAnswer(snap);
      if (unanalysed) {
        await this.analyze(userId, snap, unanalysed.question, unanalysed.answer);
      } else if (!this.limitsReached(snap)) {
        await this.generateMainQuestion(userId, snap);
      }
    }
    return this.state(userId, sessionId);
  }

  /** FR-06/FR-07: end the interview and produce the report from valid analyses. */
  async finish(userId: string, sessionId: string): Promise<InterviewStateResponse> {
    const snap = await this.snapshot(userId, sessionId);
    if (snap.session.status === "in_progress") {
      // Nothing analysed → nothing to report: mark as not completed (PRD §3.2).
      const status = snap.analyses.length > 0 ? "completed" : "abandoned";
      await this.repo.finishSession(userId, sessionId, status);
    }
    const after = await this.snapshot(userId, sessionId);
    if (after.session.status === "completed" && !after.hasReport) {
      await this.generateReport(userId, after); // AI errors propagate; state shows next="generate_report"
    }
    return this.state(userId, sessionId);
  }

  /** Creates the report for a completed interview if it is missing (retry after an AI failure). */
  async ensureReport(userId: string, sessionId: string): Promise<ReportResponse> {
    const snap = await this.snapshot(userId, sessionId);
    if (snap.session.status === "in_progress") throw new SessionNotActiveError();
    if (!snap.hasReport) await this.generateReport(userId, snap);
    return this.report(userId, sessionId);
  }

  // -------------------------------------------------------------------------
  // Queries
  // -------------------------------------------------------------------------

  async state(userId: string, sessionId: string): Promise<InterviewStateResponse> {
    const snap = await this.snapshot(userId, sessionId);
    const { session, questions } = snap;
    const elapsed = Math.max(0, Math.floor((this.now().getTime() - session.startedAt.getTime()) / 1000));
    const total = session.durationMinutes * 60;
    const current = session.status === "in_progress" ? pendingQuestion(questions) : null;

    return {
      session: toSessionDTO(session),
      currentQuestion: current ? this.toQuestionDTO(current, snap) : null,
      progress: {
        mainAsked: questions.filter((q) => q.kind === "main").length,
        maxQuestions: session.maxQuestions,
        answered: questions.filter((q) => q.status === "answered").length,
        skipped: questions.filter((q) => q.status === "skipped").length,
        elapsedSeconds: elapsed,
        remainingSeconds: Math.max(0, total - elapsed),
        timeUp: elapsed >= total,
      },
      next: this.nextAction(snap, current),
      hasReport: snap.hasReport,
    };
  }

  /** GET report: 404 until the report exists ("a missing/invalid report is never shown"). */
  async report(userId: string, sessionId: string): Promise<ReportResponse> {
    const snap = await this.snapshot(userId, sessionId);
    const report = await this.repo.getReport(userId, sessionId);
    if (!report) throw new NotFoundError();

    const latest = latestAnalysisByQuestion(snap);
    const counted = scoredQuestionIds(snap, latest);
    const items: ReportItemDTO[] = snap.questions.map((q) => {
      const answer = latestAnswer(snap.answers, q.id);
      const a = latest.get(q.id);
      return {
        questionId: q.id,
        position: q.position,
        kind: q.kind,
        isClarification: this.isClarification(q, snap),
        topic: q.topic,
        prompt: q.prompt,
        status: q.status,
        countedInScore: counted.has(q.id),
        answer: answer?.text ?? null,
        analysis: a
          ? {
              relevance: a.relevance,
              scores: a.scores as Scores,
              weightedScore: weightedScore(a.scores as Scores),
              rationale: a.rationale,
              strengths: a.strengths,
              improvements: a.improvement,
            }
          : null,
      };
    });

    return {
      session: toSessionDTO(snap.session),
      report: {
        overallScore: report.overallScore,
        dimensionScores: report.dimensionScores as Scores,
        summary: report.summary,
        strengths: report.strengths,
        gaps: report.gaps,
        recommendations: report.recommendations,
        createdAt: report.createdAt.toISOString(),
      },
      rubric: RUBRIC_DIMENSIONS.map((d) => ({ dimension: d, weight: RUBRIC[d].weight })),
      items,
    };
  }

  // -------------------------------------------------------------------------
  // Internals
  // -------------------------------------------------------------------------

  private async snapshot(userId: string, sessionId: string): Promise<Snapshot> {
    const session = await this.repo.getSession(userId, sessionId);
    if (!session) throw new NotFoundError(); // also covers other users' sessions (T-08)
    const [questions, answers, analyses, report] = await Promise.all([
      this.repo.listQuestions(userId, sessionId),
      this.repo.listAnswers(userId, sessionId),
      this.repo.listAnalyses(userId, sessionId),
      this.repo.getReport(userId, sessionId),
    ]);
    return { session, questions, answers, analyses, hasReport: report !== null };
  }

  private assertActive(snap: Snapshot): void {
    if (snap.session.status !== "in_progress") throw new SessionNotActiveError();
  }

  private assertCurrent(snap: Snapshot, questionId: string): Question {
    const current = pendingQuestion(snap.questions);
    if (!current || current.id !== questionId) {
      if (!snap.questions.some((q) => q.id === questionId)) throw new NotFoundError();
      throw new QuestionNotCurrentError();
    }
    return current;
  }

  private timeUp(session: InterviewSession): boolean {
    return this.now().getTime() - session.startedAt.getTime() >= session.durationMinutes * 60_000;
  }

  private limitsReached(snap: Snapshot): boolean {
    const mainAsked = snap.questions.filter((q) => q.kind === "main").length;
    return mainAsked >= snap.session.maxQuestions || this.timeUp(snap.session);
  }

  /** The latest answer that has no analysis yet (e.g. the AI failed after the answer was saved). */
  private unanalysedAnswer(snap: Snapshot): { question: Question; answer: Answer } | null {
    const analysed = new Set(snap.analyses.map((a) => a.answerId));
    const lastAnswered = [...snap.questions].reverse().find((q) => q.status === "answered");
    if (!lastAnswered) return null;
    const answer = latestAnswer(snap.answers, lastAnswered.id);
    return answer && !analysed.has(answer.id) ? { question: lastAnswered, answer } : null;
  }

  private nextAction(snap: Snapshot, current: Question | null): InterviewNextAction {
    const { session } = snap;
    if (session.status !== "in_progress") {
      if (snap.hasReport) return "view_report";
      return session.status === "completed" ? "generate_report" : "none";
    }
    if (current) return "answer";
    if (this.unanalysedAnswer(snap)) return "advance";
    return this.limitsReached(snap) ? "finish" : "advance";
  }

  private context(session: InterviewSession): InterviewContext {
    return {
      targetRole: session.targetRole,
      experienceLevel: session.experienceLevel,
      language: session.language,
      difficulty: session.difficulty,
    };
  }

  private async generateMainQuestion(userId: string, snap: Snapshot): Promise<void> {
    const mains = snap.questions.filter((q) => q.kind === "main");
    // Topics rotate so every chosen topic is covered (PRD: questions match the selected topics).
    const topic = snap.session.topics[mains.length % snap.session.topics.length]!;
    const { output } = await this.ai.generateQuestion({
      ...this.context(snap.session),
      topic,
      previousQuestions: snap.questions.map((q) => q.prompt),
      questionNumber: mains.length + 1,
      totalQuestions: snap.session.maxQuestions,
    });
    await this.repo.addQuestion(userId, snap.session.id, {
      kind: "main",
      topic: output.topic,
      difficulty: output.difficulty,
      prompt: output.prompt,
      evaluationGoal: output.evaluationGoal,
    });
  }

  private async analyze(userId: string, snap: Snapshot, question: Question, answer: Answer): Promise<void> {
    const chain = ancestry(question, snap.questions); // root … question
    const root = chain[0]!;
    const depth = chain.length - 1;
    const followUpsAllowed = depth < MAX_FOLLOW_UPS_PER_QUESTION && !this.timeUp(snap.session);

    const thread = chain.slice(0, -1).map((q) => ({
      question: q.prompt,
      answer: latestAnswer(snap.answers, q.id)?.text ?? "(skipped)",
    }));
    // Earlier attempts at this same question count as context too.
    const earlierAttempts = snap.answers.filter((a) => a.questionId === question.id && a.id !== answer.id);
    for (const a of earlierAttempts) thread.push({ question: question.prompt, answer: a.text });

    const { output, model } = await this.ai.analyzeAnswer({
      ...this.context(snap.session),
      question: question.prompt,
      evaluationGoal: root.evaluationGoal,
      answer: answer.text,
      thread,
      followUpsAllowed,
    });

    await this.repo.saveAnalysis(userId, answer.id, {
      relevance: output.relevance,
      scores: output.scores,
      rationale: output.rationale,
      strengths: output.strengths,
      improvement: output.improvements,
      nextStep: output.nextStep,
      model,
    });

    if (output.nextStep !== "next_question" && output.followUpQuestion && followUpsAllowed) {
      await this.repo.addQuestion(userId, snap.session.id, {
        kind: "follow_up",
        parentQuestionId: question.id,
        topic: question.topic,
        difficulty: question.difficulty,
        prompt: output.followUpQuestion,
        evaluationGoal: root.evaluationGoal,
      });
    }
  }

  private async generateReport(userId: string, snap: Snapshot): Promise<void> {
    const latest = latestAnalysisByQuestion(snap);
    const counted = scoredQuestionIds(snap, latest);
    if (counted.size === 0) throw new NothingToReportError();

    const items = snap.questions
      .filter((q) => counted.has(q.id))
      .map((q) => {
        const a = latest.get(q.id)!;
        return {
          topic: q.topic,
          question: q.prompt,
          answer: latestAnswer(snap.answers, q.id)?.text ?? "",
          scores: a.scores as Scores,
          weightedScore: weightedScore(a.scores as Scores),
          strengths: a.strengths,
          improvements: a.improvement,
        };
      });

    const { dimensionScores, overallScore } = aggregate(items.map((i) => i.scores));
    const { output, model } = await this.ai.createReport({
      ...this.context(snap.session),
      items,
      overallScore,
      dimensionScores,
    });

    await this.repo.saveReport(userId, snap.session.id, {
      overallScore,
      dimensionScores,
      strengths: output.strengths,
      gaps: output.gaps,
      recommendations: output.recommendations,
      summary: output.summary,
      model,
    });
  }

  private isClarification(q: Question, snap: Snapshot): boolean {
    if (q.kind !== "follow_up" || !q.parentQuestionId) return false;
    const parentAnswer = latestAnswer(snap.answers, q.parentQuestionId);
    const a = parentAnswer && snap.analyses.find((x) => x.answerId === parentAnswer.id);
    return a?.nextStep === "clarify";
  }

  private toQuestionDTO(q: Question, snap: Snapshot): InterviewQuestionDTO {
    return {
      id: q.id,
      position: q.position,
      kind: q.kind,
      isClarification: this.isClarification(q, snap),
      topic: q.topic,
      difficulty: q.difficulty,
      prompt: q.prompt,
      status: q.status,
    };
  }
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
function pendingQuestion(questions: Question[]): Question | null {
  return [...questions].reverse().find((q) => q.status === "pending") ?? null;
}

function latestAnswer(answers: Answer[], questionId: string): Answer | undefined {
  return answers.filter((a) => a.questionId === questionId).sort((a, b) => b.attempt - a.attempt)[0];
}

/** Question chain from the main question down to `q` (follow-ups point at their parent). */
function ancestry(q: Question, all: Question[]): Question[] {
  const byId = new Map(all.map((x) => [x.id, x]));
  const chain = [q];
  let cur = q;
  while (cur.parentQuestionId && byId.has(cur.parentQuestionId)) {
    cur = byId.get(cur.parentQuestionId)!;
    chain.unshift(cur);
  }
  return chain;
}

/**
 * Questions whose analysis counts toward the score. An unclear/off-topic answer that received a
 * clarification which was then answered and analysed is superseded by the clarified answer — the
 * candidate should not be penalised twice for the same question.
 */
function scoredQuestionIds(snap: Snapshot, latest: Map<string, AnalysisRow>): Set<string> {
  const ids = new Set(latest.keys());
  for (const q of snap.questions) {
    if (q.kind === "follow_up" && q.parentQuestionId && latest.has(q.id)) {
      if (latest.get(q.parentQuestionId)?.nextStep === "clarify") ids.delete(q.parentQuestionId);
    }
  }
  return ids;
}

/** For each question, the analysis of its latest analysed attempt. */
function latestAnalysisByQuestion(snap: Snapshot): Map<string, AnalysisRow> {
  const attempt = new Map(snap.answers.map((a) => [a.id, a.attempt]));
  const out = new Map<string, AnalysisRow>();
  for (const a of snap.analyses) {
    const prev = out.get(a.questionId);
    if (!prev || (attempt.get(a.answerId) ?? 0) > (attempt.get(prev.answerId) ?? 0)) out.set(a.questionId, a);
  }
  return out;
}
