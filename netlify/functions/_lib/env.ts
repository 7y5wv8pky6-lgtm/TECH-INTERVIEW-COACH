/**
 * The ONLY place in the codebase that reads process.env (CLAUDE.md §2.3).
 * Values are never logged or returned to the client.
 */

const ENV_KEYS = {
  appOrigin: "APP_ORIGIN",
  openaiApiKey: "OPENAI_API_KEY",
  openaiModel: "OPENAI_MODEL",
  databaseUrl: "DATABASE_URL",
  jwtSecret: "JWT_SECRET",
  /** "openai" (default) or "mock" — mock is only honoured on localhost (see _lib/ai/index.ts). */
  aiProvider: "AI_PROVIDER",
} as const;

export type EnvKey = keyof typeof ENV_KEYS;

export class MissingEnvError extends Error {
  constructor(public readonly variable: string) {
    // Name only — never the value.
    super(`Missing required environment variable: ${variable}`);
    this.name = "MissingEnvError";
  }
}

function read(key: EnvKey): string | undefined {
  const value = process.env[ENV_KEYS[key]];
  return value && value.trim() !== "" ? value : undefined;
}

/** Returns the value or throws MissingEnvError. Use inside handlers, not at module load. */
export function requireEnv(key: EnvKey): string {
  const value = read(key);
  if (value === undefined) throw new MissingEnvError(ENV_KEYS[key]);
  return value;
}

export function optionalEnv(key: EnvKey): string | undefined {
  return read(key);
}

export function hasEnv(...keys: EnvKey[]): boolean {
  return keys.every((k) => read(k) !== undefined);
}

/** Configuration presence per backend dependency (booleans only). */
export function configStatus() {
  return {
    ai: hasEnv("openaiApiKey") || optionalEnv("aiProvider") === "mock",
    database: hasEnv("databaseUrl"),
    auth: hasEnv("jwtSecret"),
  };
}
