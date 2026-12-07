import { afterAll, beforeAll, beforeEach, describe, expect, inject, it, vi } from "vitest";
import authHandler from "../netlify/functions/auth";
import handler from "../netlify/functions/interviews";
import profileHandler from "../netlify/functions/profile";
import { AIInterviewService } from "../netlify/functions/_lib/ai/aiInterviewService";
import { setAIService } from "../netlify/functions/_lib/ai";
import { aggregate } from "../netlify/functions/_lib/ai/rubric";
import { AIUnavailableError } from "../netlify/functions/_lib/ai/types";
import { createDb, setDb, type Sql } from "../netlify/functions/_lib/db";
import type { ApiError, InterviewListResponse, InterviewStateResponse, ReportResponse } from "../shared/api";
import { FakeAIProvider, goodAnalysis } from "./helpers/fakeAI";
import { call, cookieFrom } from "./helpers/http";

let sql: Sql;
let ai: FakeAIProvider;

beforeAll(() => {
  sql = createDb(inject("testDatabaseUrl"));
  setDb(sql);
});
afterAll(async () => {
  setDb(null);
  setAIService(null);
  await sql.end();
});
beforeEach(async () => {
  vi.stubEnv("JWT_SECRET", "test-secret-that-is-definitely-longer-than-32-chars");
  vi.stubEnv("APP_ORIGIN", "http://localhost:8888");
  await sql`truncate app.users cascade`;
  ai = new FakeAIProvider();
  setAIService(new AIInterviewService(ai));
});

const PROFILE = { targetRole: "Backend Developer", experienceLevel: "0-2", language: "he", topics: ["OOP", "מבני נתונים"] };

async function user(email = "noa@example.com", withProfile = true): Promise<string> {
  const res = await call(authHandler, "/api/auth/register", { body: { name: "Noa Cohen", email, password: "Secret123" } });
  const cookie = cookieFrom(res);
  if (withProfile) await call(profileHandler, "/api/profile", { method: "PUT", cookie, body: PROFILE });
  return cookie;
}

const api = {
  start: (cookie: string, body: unknown = { durationMinutes: 20, difficulty: "medium" }) =>
    call(handler, "/api/interviews", { cookie, body }),
  state: (cookie: string, id: string) => call(handler, `/api/interviews/${id}`, { cookie }),
  answer: (cookie: string, id: string, questionId: string, text: string) =>
    call(handler, `/api/interviews/${id}/answer`, { cookie, body: { questionId, text } }),
  skip: (cookie: string, id: string, questionId: string) =>
    call(handler, `/api/interviews/${id}/skip`, { cookie, body: { questionId } }),
  next: (cookie: string, id: string) => call(handler, `/api/interviews/${id}/next`, { cookie, method: "POST" }),
  finish: (cookie: string, id: string) => call(handler, `/api/interviews/${id}/finish`, { cookie, method: "POST" }),
  report: (cookie: string, id: string, method = "GET") => call(handler, `/api/interviews/${id}/report`, { cookie, method }),
};

const body = async <T = InterviewStateResponse>(res: Response) => (await res.json()) as T;
const count = async (table: string) => (await sql`select count(*)::int as n from ${sql("app." + table)}`)[0]!.n as number;

async function started(cookie: string, input?: unknown): Promise<InterviewStateResponse> {
  const res = await api.start(cookie, input);
  expect(res.status).toBe(201);
  return body(res);
}

// ---------------------------------------------------------------------------
describe("starting an interview (FR-02, FR-03)", () => {
  it("requires authentication", async () => {
    expect((await call(handler, "/api/interviews")).status).toBe(401);
  });

  it("T-03: refuses to start without a complete profile — nothing created, no AI call", async () => {
    const cookie = await user("np@example.com", false);
    const res = await api.start(cookie);
    expect(res.status).toBe(409);
    expect(((await res.json()) as ApiError).error.code).toBe("PROFILE_INCOMPLETE");
    expect(await count("interview_sessions")).toBe(0);
    expect(ai.calls).toHaveLength(0);
  });

  it("validates duration and difficulty", async () => {
    const cookie = await user();
    const res = await api.start(cookie, { durationMinutes: 15, difficulty: "extreme" });
    expect(res.status).toBe(400);
    expect(Object.keys(((await res.json()) as ApiError).error.fields ?? {}).sort()).toEqual(["difficulty", "durationMinutes"]);
  });

  it("creates the session from the profile and asks the first question on the first topic", async () => {
    const cookie = await user();
    const s = await started(cookie);
    expect(s.session).toMatchObject({ status: "in_progress", targetRole: "Backend Developer", language: "he", durationMinutes: 20, maxQuestions: 8 });
    expect(s.next).toBe("answer");
    expect(s.currentQuestion).toMatchObject({ position: 1, kind: "main", topic: "OOP", difficulty: "medium", isClarification: false });
    expect(s.progress).toMatchObject({ mainAsked: 1, maxQuestions: 8, answered: 0, timeUp: false });
  });

  it("sends no personal data (name, email) to the AI", async () => {
    const cookie = await user();
    await started(cookie);
    const sent = JSON.stringify(ai.calls);
    expect(sent).not.toContain("Noa");
    expect(sent).not.toContain("noa@example.com");
  });

  it("starting a new interview marks an unfinished one as abandoned", async () => {
    const cookie = await user();
    const first = await started(cookie);
    await started(cookie);
    const list = await body<InterviewListResponse>(await call(handler, "/api/interviews", { cookie }));
    expect(list.interviews.map((i) => i.status)).toEqual(["in_progress", "abandoned"]);
    expect(list.interviews[1]!.id).toBe(first.session.id);
  });
});

// ---------------------------------------------------------------------------
describe("answering (FR-04, FR-05, FR-10)", () => {
  it("T-04: an empty answer is rejected — nothing stored, AI not called", async () => {
    const cookie = await user();
    const s = await started(cookie);
    const before = ai.calls.length;
    for (const text of ["", "   \n\t "]) {
      const res = await api.answer(cookie, s.session.id, s.currentQuestion!.id, text);
      expect(res.status).toBe(400);
      const err = ((await res.json()) as ApiError).error;
      expect(err.fieldKeys?.text).toBe("v.answer.required");
      expect(err.fields?.text).toMatch(/לדלג/); // default language: Hebrew
    }
    expect(await count("answers")).toBe(0);
    expect(ai.calls.length).toBe(before);
  });

  it("T-05: a valid answer is saved, analysed, and the next question follows on the next topic", async () => {
    const cookie = await user();
    const s = await started(cookie);
    const res = await api.answer(cookie, s.session.id, s.currentQuestion!.id, "  ירושה היא is-a והרכבה היא has-a  ");
    expect(res.status).toBe(200);
    const after = await body(res);
    expect(after.next).toBe("advance");
    expect(after.progress.answered).toBe(1);
    const [saved] = await sql`select text from app.answers`;
    expect(saved!.text).toBe("ירושה היא is-a והרכבה היא has-a");
    expect(await count("answer_analyses")).toBe(1);

    const n = await body(await api.next(cookie, s.session.id));
    expect(n.next).toBe("answer");
    expect(n.currentQuestion).toMatchObject({ position: 2, kind: "main", topic: "מבני נתונים" });
    // The question prompt for #2 told the AI what was already asked.
    expect(ai.callsFor("question")[1]!.messages[1]!.content).toContain("previous_questions");
  });

  it("asks a follow-up when the AI suggests one, and caps follow-ups per question", async () => {
    const cookie = await user();
    const s = await started(cookie);
    const id = s.session.id;
    ai.next("analysis", goodAnalysis({ nextStep: "follow_up", followUpQuestion: "תן דוגמה?" }))
      .next("analysis", goodAnalysis({ nextStep: "follow_up", followUpQuestion: "ומה החסרונות?" }))
      .next("analysis", goodAnalysis({ nextStep: "follow_up", followUpQuestion: "עוד אחת?" }));

    const f1 = await body(await api.answer(cookie, id, s.currentQuestion!.id, "תשובה ראשונה"));
    expect(f1.currentQuestion).toMatchObject({ kind: "follow_up", prompt: "תן דוגמה?", isClarification: false });
    const f2 = await body(await api.answer(cookie, id, f1.currentQuestion!.id, "דוגמה"));
    expect(f2.currentQuestion).toMatchObject({ kind: "follow_up", prompt: "ומה החסרונות?" });
    const f3 = await body(await api.answer(cookie, id, f2.currentQuestion!.id, "חסרונות"));
    // Third would exceed MAX_FOLLOW_UPS_PER_QUESTION (2): no new follow-up, move on.
    expect(f3.currentQuestion).toBeNull();
    expect(f3.next).toBe("advance");
    expect(ai.callsFor("analysis")[2]!.messages[1]!.content).toContain("NOT ALLOWED for this turn");
    // The follow-up analysis saw the earlier turns as context.
    expect(ai.callsFor("analysis")[1]!.messages[1]!.content).toContain("תשובה ראשונה");
  });

  it("asks for clarification respectfully when the answer is unclear or off-topic (PRD §3.2)", async () => {
    const cookie = await user();
    const s = await started(cookie);
    ai.next("analysis", goodAnalysis({ relevance: "off_topic", nextStep: "clarify", followUpQuestion: "נראה שהתשובה עוסקת בנושא אחר. תרצו לנסות שוב?" }));
    const c = await body(await api.answer(cookie, s.session.id, s.currentQuestion!.id, "אני אוהב פיצה"));
    expect(c.currentQuestion).toMatchObject({ kind: "follow_up", isClarification: true });
  });

  it("rejects answering a question that is not the current one", async () => {
    const cookie = await user();
    const s = await started(cookie);
    const qid = s.currentQuestion!.id;
    await api.answer(cookie, s.session.id, qid, "תשובה");
    const again = await api.answer(cookie, s.session.id, qid, "שוב");
    expect(again.status).toBe(409);
    const unknown = await api.answer(cookie, s.session.id, "00000000-0000-4000-8000-000000000000", "x");
    expect(unknown.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
describe("AI failures never lose saved answers", () => {
  it("T-06: invalid AI output → 502, answer kept, no analysis stored; retry via /next succeeds", async () => {
    const cookie = await user();
    const s = await started(cookie);
    ai.next("analysis", { nonsense: true });
    const res = await api.answer(cookie, s.session.id, s.currentQuestion!.id, "תשובה חשובה");
    expect(res.status).toBe(502);
    expect(((await res.json()) as ApiError).error.code).toBe("AI_INVALID_OUTPUT");
    expect(await count("answers")).toBe(1);
    expect(await count("answer_analyses")).toBe(0);

    const st = await body(await api.state(cookie, s.session.id));
    expect(st.next).toBe("advance");
    const retried = await body(await api.next(cookie, s.session.id));
    expect(await count("answer_analyses")).toBe(1);
    expect(retried.next).toBe("advance"); // analysis done → next question can be generated
    expect(ai.callsFor("analysis").at(-1)!.messages[1]!.content).toContain("תשובה חשובה");
  });

  it("T-07: AI unavailable after the answer was saved → 503, answer kept, recovery via /next", async () => {
    const cookie = await user();
    const s = await started(cookie);
    ai.next("analysis", () => {
      throw new AIUnavailableError("timeout");
    });
    const res = await api.answer(cookie, s.session.id, s.currentQuestion!.id, "נשמרה לפני הניתוק");
    expect(res.status).toBe(503);
    expect(((await res.json()) as ApiError).error.message).toMatch(/נשמר/);

    // "Reconnect": state is intact and tells the client to advance.
    const st = await body(await api.state(cookie, s.session.id));
    expect(st).toMatchObject({ next: "advance", progress: { answered: 1 } });
    await api.next(cookie, s.session.id);
    expect(await count("answer_analyses")).toBe(1);
    const [a] = await sql`select text from app.answers`;
    expect(a!.text).toBe("נשמרה לפני הניתוק");
  });

  it("AI down while starting: the session is created and the first question can be retried", async () => {
    const cookie = await user();
    ai.next("question", () => {
      throw new AIUnavailableError("http_503");
    }).next("question", () => {
      throw new AIUnavailableError("http_503");
    });
    const s = await started(cookie);
    expect(s).toMatchObject({ next: "advance", currentQuestion: null });
    expect((await api.next(cookie, s.session.id)).status).toBe(503);
    const ok = await body(await api.next(cookie, s.session.id));
    expect(ok.currentQuestion?.position).toBe(1);
  });
});

// ---------------------------------------------------------------------------
describe("skip, limits and time (FR-06)", () => {
  it("skips the current question without calling the AI, then moves on", async () => {
    const cookie = await user();
    const s = await started(cookie);
    const before = ai.calls.length;
    const sk = await body(await api.skip(cookie, s.session.id, s.currentQuestion!.id));
    expect(sk).toMatchObject({ next: "advance", progress: { skipped: 1 } });
    expect(ai.calls.length).toBe(before);
    const n = await body(await api.next(cookie, s.session.id));
    expect(n.currentQuestion?.position).toBe(2);
  });

  it("stops asking when the question budget is reached (10 min → 4 questions)", async () => {
    const cookie = await user();
    const s = await started(cookie, { durationMinutes: 10, difficulty: "easy" });
    expect(s.session.maxQuestions).toBe(4);
    let st = s;
    for (let i = 0; i < 4; i++) {
      st = await body(await api.answer(cookie, s.session.id, st.currentQuestion!.id, `תשובה ${i + 1}`));
      if (st.next === "advance") st = await body(await api.next(cookie, s.session.id));
    }
    expect(st.next).toBe("finish");
    const calls = ai.calls.length;
    expect((await body(await api.next(cookie, s.session.id))).next).toBe("finish");
    expect(ai.calls.length).toBe(calls); // no extra question generated
  });

  it("stops asking when time is up", async () => {
    const cookie = await user();
    const s = await started(cookie, { durationMinutes: 10, difficulty: "medium" });
    await sql`update app.interview_sessions set started_at = now() - interval '11 minutes'`;
    const st = await body(await api.answer(cookie, s.session.id, s.currentQuestion!.id, "תשובה אחרונה"));
    expect(st.progress).toMatchObject({ timeUp: true, remainingSeconds: 0 });
    expect(st.next).toBe("finish");
  });
});

// ---------------------------------------------------------------------------
describe("finishing & report (FR-07)", () => {
  it("T-10: full interview end-to-end produces a complete report", async () => {
    const cookie = await user();
    const s = await started(cookie, { durationMinutes: 10, difficulty: "medium" });
    const id = s.session.id;
    ai.next("analysis", goodAnalysis({ scores: { correctness: 90, communication: 80, problemSolving: 70, completeness: 60 } }))
      .next("analysis", goodAnalysis({ scores: { correctness: 50, communication: 40, problemSolving: 30, completeness: 20 } }));

    let st = await body(await api.answer(cookie, id, s.currentQuestion!.id, "תשובה מצוינת"));
    st = await body(await api.next(cookie, id));
    st = await body(await api.answer(cookie, id, st.currentQuestion!.id, "תשובה חלשה יותר"));
    st = await body(await api.next(cookie, id));
    await api.skip(cookie, id, st.currentQuestion!.id);

    const fin = await body(await api.finish(cookie, id));
    expect(fin).toMatchObject({ next: "view_report", hasReport: true, session: { status: "completed" } });

    const r = await body<ReportResponse>(await api.report(cookie, id));
    const expected = aggregate([
      { correctness: 90, communication: 80, problemSolving: 70, completeness: 60 },
      { correctness: 50, communication: 40, problemSolving: 30, completeness: 20 },
    ]);
    expect(r.report.overallScore).toBe(expected.overallScore); // computed on the server
    expect(r.report.dimensionScores).toEqual(expected.dimensionScores);
    expect(r.report.strengths.length).toBeGreaterThan(0);
    expect(r.report.gaps.length).toBeGreaterThan(0);
    expect(r.report.recommendations.length).toBeGreaterThan(0);
    expect(r.report.summary).toBeTruthy();
    expect(r.rubric.map((x) => x.weight)).toEqual([0.4, 0.25, 0.25, 0.1]);
    expect(r.items.map((i) => i.status)).toEqual(["answered", "answered", "skipped"]);
    expect(r.items[0]!.analysis?.weightedScore).toBe(79.5); // 36 + 20 + 17.5 + 6
    expect(r.items[2]!.analysis).toBeNull();

    // Finished interviews accept no more answers.
    expect((await api.next(cookie, id)).status).toBe(409);
  });

  it("finishing with no answers closes the interview as not completed, without a report or AI call", async () => {
    const cookie = await user();
    const s = await started(cookie);
    const calls = ai.calls.length;
    const fin = await body(await api.finish(cookie, s.session.id));
    expect(fin).toMatchObject({ next: "none", hasReport: false, session: { status: "abandoned" } });
    expect(ai.calls.length).toBe(calls);
    expect((await api.report(cookie, s.session.id)).status).toBe(404);
  });

  it("T-06 for reports: an invalid report is rejected and never shown; it can be regenerated", async () => {
    const cookie = await user();
    const s = await started(cookie);
    await api.answer(cookie, s.session.id, s.currentQuestion!.id, "תשובה");
    ai.next("report", { summary: "", strengths: [], gaps: [], recommendations: [] });

    const fin = await api.finish(cookie, s.session.id);
    expect(fin.status).toBe(502);
    expect(await count("feedback_reports")).toBe(0);
    const st = await body(await api.state(cookie, s.session.id));
    expect(st).toMatchObject({ next: "generate_report", session: { status: "completed" } });
    expect((await api.report(cookie, s.session.id)).status).toBe(404);

    const regenerated = await api.report(cookie, s.session.id, "POST");
    expect(regenerated.status).toBe(200);
    expect((await body<ReportResponse>(regenerated)).report.overallScore).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
describe("privacy (PRD §8, T-08)", () => {
  it("another user gets 404 on every interview route and changes nothing", async () => {
    const owner = await user("owner@example.com");
    const s = await started(owner);
    await api.answer(owner, s.session.id, s.currentQuestion!.id, "סוד");
    await api.finish(owner, s.session.id);
    const intruder = await user("intruder@example.com");
    const id = s.session.id;
    const qid = s.currentQuestion!.id;

    const responses = await Promise.all([
      api.state(intruder, id),
      api.answer(intruder, id, qid, "hack"),
      api.skip(intruder, id, qid),
      api.next(intruder, id),
      api.finish(intruder, id),
      api.report(intruder, id),
      api.report(intruder, id, "POST"),
    ]);
    expect(responses.map((r) => r.status)).toEqual([404, 404, 404, 404, 404, 404, 404]);
    const list = await body<InterviewListResponse>(await call(handler, "/api/interviews", { cookie: intruder }));
    expect(list.interviews).toEqual([]);
    expect((await api.report(owner, id)).status).toBe(200);
  });

  it("malformed ids and unknown routes are 404", async () => {
    const cookie = await user();
    expect((await api.state(cookie, "not-a-uuid")).status).toBe(404);
    expect((await call(handler, "/api/interviews/00000000-0000-4000-8000-000000000000/hack", { cookie, method: "POST" })).status).toBe(404);
  });
});

describe("fair scoring", () => {
  it("an unclear answer that was clarified does not count toward the score", async () => {
    const cookie = await user();
    const s = await started(cookie);
    const id = s.session.id;
    ai.next("analysis", goodAnalysis({ relevance: "unclear", nextStep: "clarify", followUpQuestion: "תוכלו להרחיב?",
      scores: { correctness: 10, communication: 10, problemSolving: 10, completeness: 10 } }))
      .next("analysis", goodAnalysis({ scores: { correctness: 80, communication: 80, problemSolving: 80, completeness: 80 } }));
    const c = await body(await api.answer(cookie, id, s.currentQuestion!.id, "לא יודע"));
    await api.answer(cookie, id, c.currentQuestion!.id, "הסבר מלא ומפורט");
    await api.finish(cookie, id);
    const r = await body<ReportResponse>(await api.report(cookie, id));
    expect(r.report.overallScore).toBe(80);
    expect(r.items.map((i) => i.countedInScore)).toEqual([false, true]);
    expect(r.items[0]!.analysis?.weightedScore).toBe(10); // still shown, just not counted
  });
});

describe("history & deletion (FR-08, FR-09)", () => {
  it("T-09: deleting an interview removes it and all its data; others cannot delete it", async () => {
    const owner = await user("owner@example.com");
    const s = await started(owner);
    await api.answer(owner, s.session.id, s.currentQuestion!.id, "תשובה");
    await api.finish(owner, s.session.id);
    const intruder = await user("intruder@example.com");

    expect((await call(handler, `/api/interviews/${s.session.id}`, { cookie: intruder, method: "DELETE" })).status).toBe(404);
    expect(await count("interview_sessions")).toBe(1);

    const del = await call(handler, `/api/interviews/${s.session.id}`, { cookie: owner, method: "DELETE" });
    expect(del.status).toBe(204);
    for (const t of ["interview_sessions", "questions", "answers", "answer_analyses", "feedback_reports"]) {
      expect(await count(t), t).toBe(0);
    }
    expect((await body<InterviewListResponse>(await call(handler, "/api/interviews", { cookie: owner }))).interviews).toEqual([]);
    expect((await call(handler, `/api/interviews/${s.session.id}`, { cookie: owner, method: "DELETE" })).status).toBe(404);
  });

  it("history lists only the user's interviews with score and counts", async () => {
    const cookie = await user();
    const s = await started(cookie);
    await api.answer(cookie, s.session.id, s.currentQuestion!.id, "תשובה");
    await api.finish(cookie, s.session.id);
    const { interviews } = await body<InterviewListResponse>(await call(handler, "/api/interviews", { cookie }));
    expect(interviews).toHaveLength(1);
    expect(interviews[0]).toMatchObject({ status: "completed", questionCount: 1, answeredCount: 1 });
    expect(interviews[0]!.overallScore).toBeGreaterThan(0);
  });
});

describe("English API messages", () => {
  it("returns messages in English when Accept-Language is en", async () => {
    const cookie = await user();
    const s = await started(cookie);
    const res = await call(handler, `/api/interviews/${s.session.id}/answer`, {
      cookie,
      body: { questionId: s.currentQuestion!.id, text: " " },
      headers: { "accept-language": "en-US,en;q=0.9" },
    });
    const { error } = (await res.json()) as ApiError;
    expect(error.fields?.text).toBe("Please write an answer or skip the question");
    expect(error.message).toBe("Invalid data");
  });
});
