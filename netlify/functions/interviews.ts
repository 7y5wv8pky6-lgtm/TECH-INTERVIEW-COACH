/**
 * Interviews API (FR-03…FR-07, FR-10). All routes require a signed-in user; every lookup is scoped
 * to that user, so another user's interview is simply "not found" (T-08).
 *
 *   GET  /api/interviews                 list (newest first)
 *   POST /api/interviews                 start  { durationMinutes, difficulty }   → 201 state
 *   GET  /api/interviews/:id             state
 *   DELETE /api/interviews/:id           delete the interview and everything in it (FR-09, T-09)
 *   POST /api/interviews/:id/answer      { questionId, text }  — saved first, then analysed
 *   POST /api/interviews/:id/skip        { questionId }
 *   POST /api/interviews/:id/next        generate next question / retry a failed analysis
 *   POST /api/interviews/:id/finish      end + create report
 *   GET  /api/interviews/:id/report      report (404 until it exists)
 *   POST /api/interviews/:id/report      create a missing report (retry)
 */
import { answerSchema, skipSchema, startInterviewSchema } from "../../shared/schemas";
import { getAIService } from "./_lib/ai";
import { requireUser } from "./_lib/auth";
import { getDb } from "./_lib/db";
import { NotFoundError } from "./_lib/errors";
import { allowMethods, error, json, readJson, subpath, withErrorHandling } from "./_lib/http";
import { toSummaryDTO } from "./_lib/interview/dto";
import { InterviewService } from "./_lib/interview/interviewService";
import { InterviewRepository } from "./_lib/repositories/interviewRepository";
import { UserRepository } from "./_lib/repositories/userRepository";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default withErrorHandling(async (req) => {
  const user = await requireUser(req);
  if (user instanceof Response) return user;

  const db = getDb();
  const repo = new InterviewRepository(db);
  // The AI service is created lazily: listing/reading never needs (or fails on) AI configuration.
  const service = () => new InterviewService(repo, new UserRepository(db), getAIService());
  const [id, action, ...rest] = subpath(req, "interviews").split("/").filter(Boolean);

  // /api/interviews
  if (!id) {
    const notAllowed = allowMethods(req, ["GET", "POST"]);
    if (notAllowed) return notAllowed;
    if (req.method === "GET") {
      const interviews = await repo.getHistory(user.id, { limit: 50 });
      return json({ interviews: interviews.map(toSummaryDTO) });
    }
    const input = await readJson(req, startInterviewSchema);
    if (input instanceof Response) return input;
    return json(await service().start(user.id, input), 201);
  }

  if (!UUID.test(id) || rest.length > 0) throw new NotFoundError();

  switch (action ?? "") {
    case "": {
      const notAllowed = allowMethods(req, ["GET", "DELETE"]);
      if (notAllowed) return notAllowed;
      if (req.method === "DELETE") {
        if (!(await repo.deleteSession(user.id, id))) throw new NotFoundError();
        return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
      }
      return json(await service().state(user.id, id));
    }
    case "answer": {
      const notAllowed = allowMethods(req, ["POST"]);
      if (notAllowed) return notAllowed;
      const input = await readJson(req, answerSchema); // T-04: empty → 400, nothing stored, no AI call
      if (input instanceof Response) return input;
      return json(await service().submitAnswer(user.id, id, input.questionId, input.text));
    }
    case "skip": {
      const notAllowed = allowMethods(req, ["POST"]);
      if (notAllowed) return notAllowed;
      const input = await readJson(req, skipSchema);
      if (input instanceof Response) return input;
      return json(await service().skip(user.id, id, input.questionId));
    }
    case "next": {
      const notAllowed = allowMethods(req, ["POST"]);
      if (notAllowed) return notAllowed;
      return json(await service().advance(user.id, id));
    }
    case "finish": {
      const notAllowed = allowMethods(req, ["POST"]);
      if (notAllowed) return notAllowed;
      return json(await service().finish(user.id, id));
    }
    case "report": {
      const notAllowed = allowMethods(req, ["GET", "POST"]);
      if (notAllowed) return notAllowed;
      return json(req.method === "GET" ? await service().report(user.id, id) : await service().ensureReport(user.id, id));
    }
    default:
      return error(req, "NOT_FOUND", "e.notFound");
  }
});
