/**
 * GET /api/health
 * Verifies the client → /api → Netlify Function path end to end, plus database connectivity.
 * Reports config presence as booleans and checks as ok/error only; never exposes values or error details.
 */
import type { DependencyCheck, HealthResponse } from "../../shared/api";
import { getDb, pingDb } from "./_lib/db";
import { configStatus } from "./_lib/env";
import { allowMethods, json, withErrorHandling } from "./_lib/http";

export const VERSION = "1.0.0";

async function checkDatabase(configured: boolean): Promise<DependencyCheck> {
  if (!configured) return "not_configured";
  try {
    return (await pingDb(getDb())) ? "ok" : "error";
  } catch {
    return "error";
  }
}

export default withErrorHandling(async (req) => {
  const notAllowed = allowMethods(req, ["GET"]);
  if (notAllowed) return notAllowed;

  const config = configStatus();
  const body: HealthResponse = {
    status: "ok",
    service: "tech-interview-coach",
    version: VERSION,
    time: new Date().toISOString(),
    config,
    checks: { database: await checkDatabase(config.database) },
  };
  return json(body);
});
