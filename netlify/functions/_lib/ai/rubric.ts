/**
 * Evaluation rubric (PRD §10.1). A planning assumption to be calibrated with a lecturer/expert.
 * Weighted scores are computed HERE, on the server — never trusted from the model's arithmetic.
 */
import { RUBRIC_DIMENSIONS, type RubricDimension } from "../../../../shared/domain";

export const RUBRIC: Record<RubricDimension, { weight: number; description: string }> = {
  correctness: { weight: 0.4, description: "Professional correctness: accuracy and understanding of the concepts" },
  communication: { weight: 0.25, description: "Explanation & communication: clarity, structure, understandable explanation" },
  problemSolving: { weight: 0.25, description: "Thinking & problem solving: reasoning process and trade-offs considered" },
  completeness: { weight: 0.1, description: "Completeness: addresses the main parts of the question" },
};

export type Scores = Record<RubricDimension, number>;

const round1 = (n: number) => Math.round(n * 10) / 10;

export function weightedScore(scores: Scores): number {
  return round1(RUBRIC_DIMENSIONS.reduce((sum, d) => sum + scores[d] * RUBRIC[d].weight, 0));
}

/** Per-dimension average and overall weighted score across analyses. */
export function aggregate(all: Scores[]): { dimensionScores: Scores; overallScore: number } {
  if (all.length === 0) throw new Error("aggregate() needs at least one analysis");
  const dimensionScores = Object.fromEntries(
    RUBRIC_DIMENSIONS.map((d) => [d, round1(all.reduce((s, x) => s + x[d], 0) / all.length)]),
  ) as Scores;
  return { dimensionScores, overallScore: weightedScore(dimensionScores) };
}

export function rubricForPrompt(): string {
  return RUBRIC_DIMENSIONS.map(
    (d) => `- ${d} (weight ${Math.round(RUBRIC[d].weight * 100)}%): ${RUBRIC[d].description}`,
  ).join("\n");
}

// Weights must sum to 1 — fail fast on a bad edit.
const total = RUBRIC_DIMENSIONS.reduce((s, d) => s + RUBRIC[d].weight, 0);
if (Math.abs(total - 1) > 1e-9) throw new Error(`Rubric weights must sum to 1 (got ${total})`);
