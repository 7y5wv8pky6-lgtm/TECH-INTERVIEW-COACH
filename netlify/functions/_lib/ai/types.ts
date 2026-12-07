/** Provider-agnostic AI contracts. Only Netlify Functions use these (CLAUDE.md §2.2). */

export interface ChatMessage {
  role: "system" | "user";
  content: string;
}

/** A structured-output request: the model must return JSON matching `jsonSchema`. */
export interface StructuredRequest {
  /** Short task name, used as the JSON-schema name and in logs. */
  task: "question" | "analysis" | "report";
  messages: ChatMessage[];
  jsonSchema: Record<string, unknown>;
  maxTokens: number;
  temperature: number;
}

export interface StructuredResult {
  /** Raw parsed JSON — NOT yet validated. Callers must validate before use. */
  data: unknown;
  model: string;
}

export interface AIProvider {
  readonly name: string;
  completeStructured(req: StructuredRequest): Promise<StructuredResult>;
}

/** The provider could not be reached / timed out / rate-limited / returned 5xx. Safe to retry later. */
export class AIUnavailableError extends Error {
  constructor(public readonly reason: string) {
    super(`AI provider unavailable: ${reason}`);
    this.name = "AIUnavailableError";
  }
}

/** The provider answered, but the output is not valid JSON or fails validation (T-06). Never shown. */
export class AIInvalidOutputError extends Error {
  constructor(public readonly reason: string) {
    super(`AI output rejected: ${reason}`);
    this.name = "AIInvalidOutputError";
  }
}
