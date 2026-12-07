/**
 * Deterministic offline provider for LOCAL DEVELOPMENT and demos without an API key or cost.
 * Enabled with AI_PROVIDER=mock and honoured only on localhost (see ./index.ts).
 * It is not an evaluator: it produces plausible, clearly-labelled sample output.
 */
import type { AIProvider, StructuredRequest, StructuredResult } from "./types";

const he = (req: StructuredRequest) => req.messages[0]?.content.includes("in Hebrew") ?? true;
const userText = (req: StructuredRequest) => req.messages.find((m) => m.role === "user")?.content ?? "";
const match = (s: string, re: RegExp) => re.exec(s)?.[1]?.trim();

export class MockProvider implements AIProvider {
  readonly name = "mock";

  async completeStructured(req: StructuredRequest): Promise<StructuredResult> {
    await new Promise((r) => setTimeout(r, 250)); // feel like a network call
    const text = userText(req);
    const H = he(req);

    if (req.task === "question") {
      const topic = match(text, /Topic for this question: (.+)/) ?? "General";
      const n = Number(match(text, /write interview question (\d+)/) ?? 1);
      const difficulty = match(text, /"difficulty" must be "(\w+)"/) ?? "medium";
      return {
        model: "mock",
        data: {
          prompt: H
            ? `[דוגמה ${n}] הסבירו מושג מרכזי בנושא "${topic}" ותנו דוגמה מעשית מפרויקט או מתרגיל.`
            : `[Sample ${n}] Explain a core concept in "${topic}" and give a practical example.`,
          topic,
          difficulty,
          evaluationGoal: "Clear definition, a concrete example, and one trade-off.",
        },
      };
    }

    if (req.task === "analysis") {
      const answer = match(text, /Latest answer:\n<candidate_answer>\n([\s\S]*?)\n<\/candidate_answer>/) ?? "";
      const followUpsAllowed = !text.includes("NOT ALLOWED for this turn");
      const firstTurn = text.includes("(this is the first turn for this question)");
      const len = answer.trim().length;
      if (len < 15) {
        return {
          model: "mock",
          data: {
            relevance: "unclear",
            scores: { correctness: 20, communication: 25, problemSolving: 20, completeness: 10 },
            rationale: H ? "התשובה קצרה מכדי להעריך אותה." : "The answer is too short to evaluate.",
            strengths: [],
            improvements: [H ? "להרחיב ולהסביר במשפטים מלאים" : "Expand with full sentences"],
            nextStep: "clarify",
            followUpQuestion: H ? "תוכלו להרחיב מעט ולהסביר את כוונתכם?" : "Could you expand a little on what you mean?",
          },
        };
      }
      const base = Math.min(90, 45 + Math.floor(len / 8));
      const wantFollowUp = firstTurn && followUpsAllowed && len < 160;
      return {
        model: "mock",
        data: {
          relevance: "relevant",
          scores: {
            correctness: base,
            communication: Math.min(95, base + 5),
            problemSolving: Math.max(0, base - 5),
            completeness: Math.max(0, base - 10),
          },
          rationale: H ? "התשובה רלוונטית ומסבירה את הרעיון המרכזי (הערכת דוגמה)." : "Relevant answer covering the main idea (sample evaluation).",
          strengths: [H ? "הסבר ברור של הרעיון המרכזי" : "Clear explanation of the main idea"],
          improvements: [H ? "להוסיף דוגמה מעשית ושיקולי Trade-off" : "Add a practical example and trade-offs"],
          nextStep: wantFollowUp ? "follow_up" : "next_question",
          followUpQuestion: wantFollowUp
            ? H
              ? "מה היתרונות והחסרונות של הגישה שתיארתם?"
              : "What are the pros and cons of the approach you described?"
            : null,
        },
      };
    }

    // report
    return {
      model: "mock",
      data: {
        summary: H
          ? "זהו דוח דוגמה שנוצר במצב פיתוח (AI מדומה). בסביבה אמיתית המשוב ייכתב על ידי מודל השפה. זהו משוב לתרגול בלבד ולא ניבוי של החלטת גיוס."
          : "Sample report generated in development mode (mock AI). Practice feedback only, not a hiring prediction.",
        strengths: [H ? "הסברים ברורים ומאורגנים" : "Clear, organised explanations"],
        gaps: [H ? "מעט דוגמאות מעשיות ושיקולי Trade-off" : "Few practical examples and trade-offs"],
        recommendations: [
          H ? "לתרגל מענה במבנה: הגדרה ← דוגמה ← שיקולים" : "Practise answering as: definition → example → trade-offs",
          H ? "לחזור על הנושאים שבהם הציון היה נמוך" : "Review the topics with the lowest scores",
        ],
      },
    };
  }
}
