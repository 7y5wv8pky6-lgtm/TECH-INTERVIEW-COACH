/** Scriptable AI provider for tests. Each task returns its default unless a scripted response is queued. */
import type { AIProvider, StructuredRequest, StructuredResult } from "../../netlify/functions/_lib/ai/types";

type Responder = (req: StructuredRequest) => unknown | Promise<unknown>;

export const goodQuestion = (n = 1) => ({
  prompt: `שאלה ${n}: מה ההבדל בין ירושה להרכבה?`,
  topic: "ignored-by-server",
  difficulty: "hard",
  evaluationGoal: "Explains is-a vs has-a and trade-offs",
});

export const goodAnalysis = (over: Record<string, unknown> = {}) => ({
  relevance: "relevant",
  scores: { correctness: 80, communication: 70, problemSolving: 60, completeness: 50 },
  rationale: "תשובה טובה",
  strengths: ["הסבר ברור"],
  improvements: ["להוסיף דוגמה"],
  nextStep: "next_question",
  followUpQuestion: null,
  ...over,
});

export const goodReport = () => ({
  summary: "ביצועים טובים. זהו משוב לתרגול בלבד.",
  strengths: ["הסברים ברורים"],
  gaps: ["חסרות דוגמאות"],
  recommendations: ["לתרגל דוגמאות קוד", "לחזור על מבני נתונים"],
});

export class FakeAIProvider implements AIProvider {
  readonly name = "fake";
  readonly calls: StructuredRequest[] = [];
  private queue: Partial<Record<StructuredRequest["task"], Responder[]>> = {};
  private questionCount = 0;

  /** Queue a one-off response (value, or function; throw inside to simulate failures). */
  next(task: StructuredRequest["task"], responder: Responder | unknown): this {
    (this.queue[task] ??= []).push(typeof responder === "function" ? (responder as Responder) : () => responder);
    return this;
  }

  callsFor(task: StructuredRequest["task"]) {
    return this.calls.filter((c) => c.task === task);
  }

  async completeStructured(req: StructuredRequest): Promise<StructuredResult> {
    this.calls.push(req);
    const scripted = this.queue[req.task]?.shift();
    if (scripted) return { data: await scripted(req), model: "fake-model" };
    if (req.task === "question") return { data: goodQuestion(++this.questionCount), model: "fake-model" };
    if (req.task === "analysis") return { data: goodAnalysis(), model: "fake-model" };
    return { data: goodReport(), model: "fake-model" };
  }
}
