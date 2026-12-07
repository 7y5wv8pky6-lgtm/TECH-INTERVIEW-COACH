/**
 * AIInterviewService (PRD §7): generateQuestion, analyzeAnswer (incl. follow-up decision), createReport.
 * Every output is validated with zod before it is returned; invalid output throws AIInvalidOutputError
 * and is never stored or shown (T-06).
 */
import type { z } from "zod";
import {
  analysisMessages,
  questionMessages,
  reportMessages,
  type AnalysisPromptInput,
  type QuestionPromptInput,
  type ReportPromptInput,
} from "../prompts/interview";
import {
  analysisJsonSchema,
  analysisOutput,
  questionJsonSchema,
  questionOutput,
  reportJsonSchema,
  reportOutput,
  type AnalysisOutput,
  type QuestionOutput,
  type ReportOutput,
} from "./schemas";
import { AIInvalidOutputError, type AIProvider, type StructuredRequest } from "./types";

export interface Generated<T> {
  output: T;
  model: string;
}

export class AIInterviewService {
  constructor(private readonly provider: AIProvider) {}

  get providerName(): string {
    return this.provider.name;
  }

  async generateQuestion(input: QuestionPromptInput): Promise<Generated<QuestionOutput>> {
    const res = await this.run(
      { task: "question", messages: questionMessages(input), jsonSchema: questionJsonSchema, maxTokens: 500, temperature: 0.7 },
      questionOutput,
    );
    // The server decides topic and difficulty; the model only writes the text.
    return { ...res, output: { ...res.output, topic: input.topic, difficulty: input.difficulty } };
  }

  async analyzeAnswer(input: AnalysisPromptInput): Promise<Generated<AnalysisOutput>> {
    const res = await this.run(
      { task: "analysis", messages: analysisMessages(input), jsonSchema: analysisJsonSchema, maxTokens: 700, temperature: 0.2 },
      analysisOutput,
    );
    // Enforce the follow-up cap even if the model ignores the instruction.
    if (!input.followUpsAllowed && res.output.nextStep === "follow_up") {
      return { ...res, output: { ...res.output, nextStep: "next_question", followUpQuestion: null } };
    }
    if (res.output.nextStep === "next_question") {
      return { ...res, output: { ...res.output, followUpQuestion: null } };
    }
    return res;
  }

  async createReport(input: ReportPromptInput): Promise<Generated<ReportOutput>> {
    return this.run(
      { task: "report", messages: reportMessages(input), jsonSchema: reportJsonSchema, maxTokens: 900, temperature: 0.3 },
      reportOutput,
    );
  }

  private async run<S extends z.ZodTypeAny>(req: StructuredRequest, schema: S): Promise<Generated<z.output<S>>> {
    const { data, model } = await this.provider.completeStructured(req);
    const parsed = schema.safeParse(data);
    if (!parsed.success) {
      const where = parsed.error.issues.map((i) => i.path.join(".") || "(root)").join(", ");
      console.error(`[ai] ${req.task} output failed validation at: ${where}`);
      throw new AIInvalidOutputError(`schema validation failed (${where})`);
    }
    return { output: parsed.data, model };
  }
}
