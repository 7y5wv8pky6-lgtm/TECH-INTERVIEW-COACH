/** Builds the AI service from environment configuration (server-side only). */
import { optionalEnv, requireEnv } from "../env";
import { AIInterviewService } from "./aiInterviewService";
import { MockProvider } from "./mockProvider";
import { OpenAIProvider } from "./openaiProvider";

export const DEFAULT_OPENAI_MODEL = "gpt-4o-mini";

let override: AIInterviewService | null = null;

/** Test hook: inject a service backed by a fake provider. */
export function setAIService(service: AIInterviewService | null): void {
  override = service;
}

function isLocalhost(): boolean {
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(optionalEnv("appOrigin") ?? "");
}

export function getAIService(): AIInterviewService {
  if (override) return override;

  if (optionalEnv("aiProvider") === "mock") {
    // Never let a misconfigured production site serve fake feedback.
    if (!isLocalhost()) throw new Error("AI_PROVIDER=mock is only allowed when APP_ORIGIN is localhost");
    return new AIInterviewService(new MockProvider());
  }

  return new AIInterviewService(
    new OpenAIProvider({
      apiKey: requireEnv("openaiApiKey"),
      model: optionalEnv("openaiModel") ?? DEFAULT_OPENAI_MODEL,
    }),
  );
}
