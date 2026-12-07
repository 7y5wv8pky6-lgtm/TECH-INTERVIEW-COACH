/**
 * GET /api/profile — FR-02
 * PUT /api/profile — FR-02; validated with the shared profileSchema (PRD §9: required fields).
 * The user is always taken from the session cookie, never from the request body.
 */
import { profileSchema } from "../../shared/schemas";
import { requireUser } from "./_lib/auth";
import { getDb } from "./_lib/db";
import { toProfileResponse } from "./_lib/dto";
import { allowMethods, json, readJson, withErrorHandling } from "./_lib/http";
import { UserRepository } from "./_lib/repositories/userRepository";

export default withErrorHandling(async (req) => {
  const notAllowed = allowMethods(req, ["GET", "PUT"]);
  if (notAllowed) return notAllowed;

  const user = await requireUser(req);
  if (user instanceof Response) return user;

  const users = new UserRepository(getDb());

  if (req.method === "GET") {
    return json(toProfileResponse(await users.getProfile(user.id)));
  }

  const input = await readJson(req, profileSchema);
  if (input instanceof Response) return input;
  return json(toProfileResponse(await users.upsertProfile(user.id, input)));
});
