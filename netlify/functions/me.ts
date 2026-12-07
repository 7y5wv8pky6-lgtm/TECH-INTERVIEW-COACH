/**
 * GET    /api/me — the current user and profile, or 401 if not signed in.
 *        The client calls this on load to restore the session (the cookie itself is unreadable from JS).
 * DELETE /api/me — FR-09: permanently deletes the account and ALL its data (profile, interviews,
 *        answers, analyses, reports — via ON DELETE CASCADE). Requires re-entering the password.
 */
import { deleteAccountSchema } from "../../shared/schemas";
import { clearSessionCookie, requireUser } from "./_lib/auth";
import { getDb } from "./_lib/db";
import { toSessionResponse } from "./_lib/dto";
import { allowMethods, error, json, readJson, withErrorHandling } from "./_lib/http";
import { verifyPassword } from "./_lib/password";
import { UserRepository } from "./_lib/repositories/userRepository";

export default withErrorHandling(async (req) => {
  const notAllowed = allowMethods(req, ["GET", "DELETE"]);
  if (notAllowed) return notAllowed;

  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const users = new UserRepository(getDb());

  if (req.method === "GET") {
    return json(toSessionResponse(user, await users.getProfile(user.id)));
  }

  const input = await readJson(req, deleteAccountSchema);
  if (input instanceof Response) return input;
  const row = await users.findForLogin(user.email);
  if (!row || !(await verifyPassword(input.password, row.passwordHash))) {
    // 400, not 401: the session is still valid, only the confirmation failed.
    return error(req, "BAD_REQUEST", "v.password.wrong", {}, { password: "v.password.wrong" });
  }
  await users.delete(user.id);
  return new Response(null, { status: 204, headers: { "Set-Cookie": clearSessionCookie(), "Cache-Control": "no-store" } });
});
