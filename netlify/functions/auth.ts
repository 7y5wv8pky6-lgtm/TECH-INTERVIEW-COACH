/**
 * POST /api/auth/register  — FR-01, T-01, T-02
 * POST /api/auth/login     — FR-01
 * POST /api/auth/logout    — FR-01
 */
import { loginSchema, registerSchema } from "../../shared/schemas";
import { assertAuthConfigured, clearSessionCookie, sessionCookie, signSession } from "./_lib/auth";
import { getDb } from "./_lib/db";
import { toSessionResponse } from "./_lib/dto";
import { allowMethods, error, json, readJson, subpath, withErrorHandling } from "./_lib/http";
import { getDummyHash, hashPassword, verifyPassword } from "./_lib/password";
import { UserRepository } from "./_lib/repositories/userRepository";

async function register(req: Request): Promise<Response> {
  const input = await readJson(req, registerSchema);
  if (input instanceof Response) return input;

  const users = new UserRepository(getDb());
  const user = await users.create({
    email: input.email,
    name: input.name,
    passwordHash: await hashPassword(input.password),
  }); // EmailAlreadyExistsError → 409 (T-02), mapped in withErrorHandling

  return json(toSessionResponse(user, null), 201, { "Set-Cookie": sessionCookie(await signSession(user.id)) });
}

async function login(req: Request): Promise<Response> {
  const input = await readJson(req, loginSchema);
  if (input instanceof Response) {
    // Missing/empty fields still get field messages; anything else gets the generic message.
    return input;
  }

  const users = new UserRepository(getDb());
  const found = await users.findForLogin(input.email);
  // Always run a full hash verification so response time does not reveal whether the email exists.
  const ok = await verifyPassword(input.password, found?.passwordHash ?? (await getDummyHash()));
  if (!found || !ok) return error(req, "UNAUTHORIZED", "e.invalidLogin");

  const { passwordHash: _omit, ...user } = found;
  const profile = await users.getProfile(user.id);
  return json(toSessionResponse(user, profile), 200, { "Set-Cookie": sessionCookie(await signSession(user.id)) });
}

function logout(): Response {
  return new Response(null, {
    status: 204,
    headers: { "Set-Cookie": clearSessionCookie(), "Cache-Control": "no-store" },
  });
}

export default withErrorHandling(async (req) => {
  const notAllowed = allowMethods(req, ["POST"]);
  if (notAllowed) return notAllowed;
  assertAuthConfigured(); // fail before touching the database

  switch (subpath(req, "auth")) {
    case "register":
      return register(req);
    case "login":
      return login(req);
    case "logout":
      return logout();
    default:
      return error(req, "NOT_FOUND", "e.notFound");
  }
});
