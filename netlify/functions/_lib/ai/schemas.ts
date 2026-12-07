/**
 * Output contracts for every AI task (PRD §10), defined twice on purpose:
 *  1. JSON Schema (strict) — sent to OpenAI Structured Outputs so the model is constrained to the shape.
 *  2. zod — validates the response on our side anyway (Structured Outputs guarantees shape, not sense:
 *     ranges, non-empty text, cross-field rules). Anything failing is rejected (T-06).
 */
import { z } from "zod";
import { DIFFICULTIES, NEXT_STEPS, RELEVANCE, RUBRIC_DIMENSIONS } from "../../../../shared/domain";

const text = (max: number) => z.string().trim().min(1).max(max);

// ---------------------------------------------------------------------------
// 1. Question generation
// ---------------------------------------------------------------------------
export const questionOutput = z.object({
  prompt: text(1500),
  topic: text(80),
  difficulty: z.enum(DIFFICULTIES),
  evaluationGoal: text(400),
});
export type QuestionOutput = z.infer<typeof questionOutput>;

export const questionJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["prompt", "topic", "difficulty", "evaluationGoal"],
  properties: {
    prompt: { type: "string", description: "The interview question, in the interview language." },
    topic: { type: "string", description: "The topic this question covers (one of the requested topics)." },
    difficulty: { type: "string", enum: [...DIFFICULTIES] },
    evaluationGoal: { type: "string", description: "What a strong answer must demonstrate (for the evaluator)." },
  },
} as const;

// ---------------------------------------------------------------------------
// 2. Answer analysis + follow-up decision
// ---------------------------------------------------------------------------
const score = z.number().int().min(0).max(100);

export const analysisOutput = z
  .object({
    relevance: z.enum(RELEVANCE),
    scores: z.object(Object.fromEntries(RUBRIC_DIMENSIONS.map((d) => [d, score])) as Record<
      (typeof RUBRIC_DIMENSIONS)[number],
      typeof score
    >),
    rationale: text(1200),
    strengths: z.array(text(300)).max(5),
    improvements: z.array(text(300)).max(5),
    nextStep: z.enum(NEXT_STEPS),
    followUpQuestion: z.string().trim().max(1000).nullable(),
  })
  .superRefine((v, ctx) => {
    const needsQuestion = v.nextStep === "follow_up" || v.nextStep === "clarify";
    if (needsQuestion && !v.followUpQuestion) {
      ctx.addIssue({ code: "custom", path: ["followUpQuestion"], message: "required for follow_up/clarify" });
    }
    if (v.relevance !== "relevant" && v.nextStep === "follow_up") {
      ctx.addIssue({ code: "custom", path: ["nextStep"], message: "irrelevant/unclear answers must use clarify or next_question" });
    }
  });
export type AnalysisOutput = z.infer<typeof analysisOutput>;

export const analysisJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["relevance", "scores", "rationale", "strengths", "improvements", "nextStep", "followUpQuestion"],
  properties: {
    relevance: { type: "string", enum: [...RELEVANCE] },
    scores: {
      type: "object",
      additionalProperties: false,
      required: [...RUBRIC_DIMENSIONS],
      properties: Object.fromEntries(
        RUBRIC_DIMENSIONS.map((d) => [d, { type: "integer", description: "0-100" }]),
      ),
    },
    rationale: { type: "string", description: "Brief justification of the scores, based only on the answer text." },
    strengths: { type: "array", items: { type: "string" } },
    improvements: { type: "array", items: { type: "string" } },
    nextStep: { type: "string", enum: [...NEXT_STEPS] },
    followUpQuestion: {
      type: ["string", "null"],
      description: "Required when nextStep is follow_up or clarify; otherwise null.",
    },
  },
} as const;

// ---------------------------------------------------------------------------
// 3. Final report (scores are computed on the server; the model writes the narrative)
// ---------------------------------------------------------------------------
export const reportOutput = z.object({
  summary: text(1500),
  strengths: z.array(text(300)).min(1).max(5),
  gaps: z.array(text(300)).min(1).max(5),
  recommendations: z.array(text(400)).min(1).max(6),
});
export type ReportOutput = z.infer<typeof reportOutput>;

export const reportJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "strengths", "gaps", "recommendations"],
  properties: {
    summary: { type: "string" },
    strengths: { type: "array", items: { type: "string" } },
    gaps: { type: "array", items: { type: "string" } },
    recommendations: { type: "array", items: { type: "string" } },
  },
} as const;
