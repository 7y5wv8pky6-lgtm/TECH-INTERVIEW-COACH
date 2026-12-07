/**
 * OpenAI Chat Completions with Structured Outputs (response_format: json_schema, strict: true).
 * Server-side only: the API key comes from OPENAI_API_KEY via env.ts and is never logged or returned.
 *
 * Time budget: Netlify synchronous functions time out after ~10s by default, so every call has an
 * overall deadline, and a retry happens only when enough of that budget is left.
 */
import { AIInvalidOutputError, AIUnavailableError, type AIProvider, type StructuredRequest, type StructuredResult } from "./types";

const ENDPOINT = "https://api.openai.com/v1/chat/completions";

export interface OpenAIOptions {
  apiKey: string;
  model: string;
  /** Total time allowed for the call including one retry. */
  deadlineMs?: number;
  /** Minimum remaining budget required to attempt a retry. */
  minRetryBudgetMs?: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

const RETRYABLE_STATUS = new Set([408, 409, 429, 500, 502, 503, 504]);

export class OpenAIProvider implements AIProvider {
  readonly name = "openai";
  private readonly deadlineMs: number;
  private readonly minRetryBudgetMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(private readonly opts: OpenAIOptions) {
    this.deadlineMs = opts.deadlineMs ?? 9_000;
    this.minRetryBudgetMs = opts.minRetryBudgetMs ?? 3_500;
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  async completeStructured(req: StructuredRequest): Promise<StructuredResult> {
    const started = Date.now();
    const remaining = () => this.deadlineMs - (Date.now() - started);
    let lastReason = "unknown";

    for (let attempt = 1; attempt <= 2; attempt++) {
      if (attempt === 2) {
        if (remaining() < this.minRetryBudgetMs) break;
        await this.sleep(300);
      }
      const outcome = await this.attempt(req, Math.max(remaining(), 1));
      if (outcome.ok) return outcome.result;
      lastReason = outcome.reason;
      if (!outcome.retryable) break;
    }
    throw new AIUnavailableError(lastReason);
  }

  private async attempt(
    req: StructuredRequest,
    timeoutMs: number,
  ): Promise<{ ok: true; result: StructuredResult } | { ok: false; retryable: boolean; reason: string }> {
    let res: Response;
    try {
      res = await this.fetchImpl(ENDPOINT, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.opts.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: this.opts.model,
          messages: req.messages,
          temperature: req.temperature,
          max_tokens: req.maxTokens,
          response_format: {
            type: "json_schema",
            json_schema: { name: `${req.task}_output`, strict: true, schema: req.jsonSchema },
          },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (e) {
      const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
      return { ok: false, retryable: true, reason: timedOut ? "timeout" : "network" };
    }

    if (!res.ok) {
      // Log status only — never the key or the body (which may echo our prompt).
      console.error(`[ai] openai ${req.task} HTTP ${res.status}`);
      return { ok: false, retryable: RETRYABLE_STATUS.has(res.status), reason: `http_${res.status}` };
    }

    let body: OpenAIChatResponse;
    try {
      body = (await res.json()) as OpenAIChatResponse;
    } catch {
      throw new AIInvalidOutputError("response is not JSON");
    }

    const choice = body.choices?.[0];
    if (!choice?.message) throw new AIInvalidOutputError("no choices");
    if (choice.message.refusal) throw new AIInvalidOutputError("model refused");
    if (choice.finish_reason === "length") throw new AIInvalidOutputError("output truncated");
    if (choice.finish_reason === "content_filter") throw new AIInvalidOutputError("content filtered");

    let data: unknown;
    try {
      data = JSON.parse(choice.message.content ?? "");
    } catch {
      throw new AIInvalidOutputError("content is not valid JSON");
    }
    return { ok: true, result: { data, model: body.model ?? this.opts.model } };
  }
}

interface OpenAIChatResponse {
  model?: string;
  choices?: {
    finish_reason?: string;
    message?: { content?: string | null; refusal?: string | null };
  }[];
}
