/**
 * Task prompts (PRD §10). Inputs contain no personal data: no name, no email — only the practice
 * settings and the interview text itself.
 */
import type { Difficulty, ExperienceLevel, Language } from "../../../../shared/domain";
import { rubricForPrompt } from "../ai/rubric";
import type { ChatMessage } from "../ai/types";
import { asData, systemPrompt } from "./system";

export interface InterviewContext {
  targetRole: string;
  experienceLevel: ExperienceLevel;
  language: Language;
  difficulty: Difficulty;
}

const contextBlock = (c: InterviewContext) =>
  `Target role: ${c.targetRole}
Experience: ${c.experienceLevel} years
Requested difficulty: ${c.difficulty}`;

// ---------------------------------------------------------------------------
export interface QuestionPromptInput extends InterviewContext {
  topic: string;
  previousQuestions: string[];
  questionNumber: number;
  totalQuestions: number;
}

export function questionMessages(i: QuestionPromptInput): ChatMessage[] {
  const previous = i.previousQuestions.length
    ? asData("previous_questions", i.previousQuestions.map((q, n) => `${n + 1}. ${q}`).join("\n"))
    : "(none yet)";
  return [
    { role: "system", content: systemPrompt(i.language) },
    {
      role: "user",
      content: `Task: write interview question ${i.questionNumber} of about ${i.totalQuestions}.

${contextBlock(i)}
Topic for this question: ${i.topic}

Already asked in this interview (do not repeat or closely paraphrase):
${previous}

Requirements:
- One focused question a candidate can answer in writing in 2–4 minutes.
- Match the experience level and difficulty; prefer conceptual understanding and reasoning over trivia.
- No multiple choice, no code longer than 3 lines in the question.
- "topic" must be "${i.topic}". "difficulty" must be "${i.difficulty}".
- "evaluationGoal": what a strong answer must demonstrate (used later by the evaluator, not shown to the candidate).`,
    },
  ];
}

// ---------------------------------------------------------------------------
export interface AnalysisPromptInput extends InterviewContext {
  question: string;
  evaluationGoal: string | null;
  answer: string;
  /** Earlier turns in this question's follow-up chain, oldest first. */
  thread: { question: string; answer: string }[];
  followUpsAllowed: boolean;
}

export function analysisMessages(i: AnalysisPromptInput): ChatMessage[] {
  const thread = i.thread.length
    ? i.thread.map((t, n) => `Earlier Q${n + 1}: ${t.question}\n${asData("candidate_answer", t.answer)}`).join("\n\n")
    : "(this is the first turn for this question)";
  return [
    { role: "system", content: systemPrompt(i.language) },
    {
      role: "user",
      content: `Task: evaluate the candidate's latest answer and decide the next step.

${contextBlock(i)}

Conversation so far on this question:
${thread}

Current question: ${i.question}
Evaluation goal: ${i.evaluationGoal ?? "(not specified)"}
Latest answer:
${asData("candidate_answer", i.answer)}

Rubric (score each dimension 0–100, judged against the experience level):
${rubricForPrompt()}

Decide "relevance":
- "relevant": the answer addresses the question.
- "off_topic": unrelated to the question.
- "unclear": too short, ambiguous or not understandable enough to evaluate.

Decide "nextStep":
- "clarify": relevance is off_topic or unclear → "followUpQuestion" is a short, respectful request to try again or clarify. Do not draw conclusions beyond what was written.
- "follow_up": the answer is relevant but a single probing question would reveal important understanding (a gap, a trade-off, an example). ${i.followUpsAllowed ? "" : "NOT ALLOWED for this turn — choose next_question instead."}
- "next_question": the answer is sufficient to evaluate, or more probing would not add much.
"followUpQuestion" must be null when nextStep is "next_question".

"strengths" and "improvements": short, specific, actionable points about THIS answer (0–3 each).
"rationale": 1–3 sentences, based only on what the answer says.`,
    },
  ];
}

// ---------------------------------------------------------------------------
export interface ReportPromptInput extends InterviewContext {
  items: {
    topic: string;
    question: string;
    answer: string;
    weightedScore: number;
    strengths: string[];
    improvements: string[];
  }[];
  overallScore: number;
  dimensionScores: Record<string, number>;
}

export function reportMessages(i: ReportPromptInput): ChatMessage[] {
  const items = i.items
    .map(
      (it, n) => `#${n + 1} [${it.topic}] score ${it.weightedScore}/100
Q: ${it.question}
${asData("candidate_answer", it.answer)}
Strengths noted: ${it.strengths.join("; ") || "-"}
Improvements noted: ${it.improvements.join("; ") || "-"}`,
    )
    .join("\n\n");
  return [
    { role: "system", content: systemPrompt(i.language) },
    {
      role: "user",
      content: `Task: write the final practice report for this interview.

${contextBlock(i)}
Overall score (computed by the system, do not change it): ${i.overallScore}/100
Dimension averages: ${Object.entries(i.dimensionScores).map(([k, v]) => `${k} ${v}`).join(", ")}

Evaluated answers:
${items}

Write:
- "summary": 2–4 sentences on overall performance and what to focus on next. Remind that this is practice feedback, not a hiring prediction.
- "strengths": 1–4 recurring strengths, specific to the answers above.
- "gaps": 1–4 knowledge or communication gaps, specific and non-judgmental.
- "recommendations": 2–5 concrete practice steps (what to study or practice, how), ordered by impact.
Base everything only on the answers above.`,
    },
  ];
}
