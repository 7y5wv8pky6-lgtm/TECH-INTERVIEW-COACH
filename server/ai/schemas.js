// מבני הפלט שה-AI חייב להחזיר (PRD פרק 10).
// לכל משימה יש JSON Schema שנשלח ל-OpenAI (Structured Outputs)
// וסכמת zod שבודקת שוב בשרת. פלט שלא עובר בדיקה נדחה.
import { z } from "zod";

const score = z.number().int().min(0).max(10);
const strList = (min = 0) => z.array(z.string().trim().min(1)).min(min).max(6);

export const questionOutput = z.object({
  prompt: z.string().trim().min(5).max(1000),
  topic: z.string().min(1),
  difficulty: z.enum(["easy", "medium", "hard"]),
  evaluationGoal: z.string().trim().min(1).max(500),
});

export const analysisOutput = z.object({
  isRelevant: z.boolean(),
  needsClarification: z.boolean(),
  scores: z.object({
    correctness: score,
    communication: score,
    problemSolving: score,
    completeness: score,
  }),
  rationale: z.string().trim().min(1).max(1500),
  strengths: strList(),
  improvement: strList(),
  nextStep: z.enum(["follow_up", "next_question"]),
  followUpQuestion: z.string().trim().max(1000).nullable(),
});

export const reportOutput = z.object({
  summary: z.string().trim().min(1).max(2000),
  strengths: strList(1),
  gaps: strList(1),
  recommendations: strList(1),
});

// ---- JSON Schema עבור OpenAI (strict: כל השדות חובה, בלי שדות נוספים) ----
const str = { type: "string" };
const arr = { type: "array", items: str };
const obj = (properties) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const intScore = { type: "integer", minimum: 0, maximum: 10 };

export const jsonSchemas = {
  question: obj({
    prompt: str,
    topic: str,
    difficulty: { type: "string", enum: ["easy", "medium", "hard"] },
    evaluationGoal: str,
  }),
  analysis: obj({
    isRelevant: { type: "boolean" },
    needsClarification: { type: "boolean" },
    scores: obj({
      correctness: intScore,
      communication: intScore,
      problemSolving: intScore,
      completeness: intScore,
    }),
    rationale: str,
    strengths: arr,
    improvement: arr,
    nextStep: { type: "string", enum: ["follow_up", "next_question"] },
    followUpQuestion: { type: ["string", "null"] },
  }),
  report: obj({ summary: str, strengths: arr, gaps: arr, recommendations: arr }),
};
