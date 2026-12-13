// בדיקות צד השרת לפי פרק 12 ב-PRD (T-01 עד T-10).
// רצות על PostgreSQL אמיתי בזיכרון (PGlite), בלי אינטרנט ובלי מפתח AI.
// הרצה: npm test
process.env.NODE_ENV = "test";

import { test, before } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { createApp } from "../server/app.js";
import { AIInterviewService } from "../server/ai/AIInterviewService.js";
import { MockProvider } from "../server/ai/mockProvider.js";
import { AIUnavailableError } from "../server/errors.js";

// ספק AI שאפשר "לשבור" בבדיקות
class ControllableProvider extends MockProvider {
  mode = "ok"; // ok | down | garbage
  calls = 0;
  async complete(args) {
    this.calls++;
    if (this.mode === "down") throw new AIUnavailableError("down");
    if (this.mode === "garbage") return { nonsense: true };
    return super.complete(args);
  }
}

let app, provider;
before(async () => {
  const pg = new PGlite();
  const db = { query: async (text, params = []) => (await pg.query(text, params)).rows };
  provider = new ControllableProvider();
  app = createApp({ db, ai: new AIInterviewService(provider) });
});

async function call(method, path, { token, body } = {}) {
  const res = await app(
    new Request(`http://localhost${path}`, {
      method,
      headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
  return { status: res.status, data: await res.json() };
}

let n = 0;
async function newUser({ withProfile = true } = {}) {
  const email = `user${++n}@example.com`;
  const r = await call("POST", "/api/auth/register", { body: { name: "דנה", email, password: "password123" } });
  assert.equal(r.status, 201);
  if (withProfile) {
    const p = await call("PUT", "/api/me/profile", {
      token: r.data.token,
      body: { targetRole: "backend", experienceLevel: "0-2", language: "he", topics: ["oop", "data_structures"] },
    });
    assert.equal(p.status, 200);
  }
  return { token: r.data.token, email };
}

const GOOD = "מחלקה היא תבנית ואובייקט הוא מופע של המחלקה בזמן ריצה. למשל class Car מגדירה תכונות ופעולות, וכל מכונית שיוצרים עם new היא אובייקט נפרד עם ערכים משלה, כך שאפשר ליצור הרבה מופעים מאותה תבנית.";

test("T-01 הרשמה עם פרטים תקינים יוצרת חשבון", async () => {
  const r = await call("POST", "/api/auth/register", { body: { name: "נועה", email: "noa@example.com", password: "password123" } });
  assert.equal(r.status, 201);
  assert.ok(r.data.token);
  const me = await call("GET", "/api/me", { token: r.data.token });
  assert.equal(me.data.user.email, "noa@example.com");
  assert.equal(me.data.profile, null); // המשתמש עובר לפרופיל
});

test("T-02 הרשמה עם דוא״ל קיים נדחית ואין חשבון כפול", async () => {
  const body = { name: "נועה", email: "dup@example.com", password: "password123" };
  assert.equal((await call("POST", "/api/auth/register", { body })).status, 201);
  const r = await call("POST", "/api/auth/register", { body: { ...body, email: "DUP@example.com" } });
  assert.equal(r.status, 409);
  assert.equal(r.data.error.code, "EMAIL_EXISTS");
});

test("התחברות: סיסמה שגויה נדחית, נכונה מצליחה; בלי אסימון אין גישה", async () => {
  const { email } = await newUser({ withProfile: false });
  assert.equal((await call("POST", "/api/auth/login", { body: { email, password: "wrong-pass" } })).status, 401);
  assert.equal((await call("POST", "/api/auth/login", { body: { email, password: "password123" } })).status, 200);
  assert.equal((await call("GET", "/api/interviews")).status, 401);
  assert.equal((await call("GET", "/api/interviews", { token: "a.b.c" })).status, 401);
});

test("T-03 התחלת ראיון בלי פרופיל מלא נחסמת", async () => {
  const { token } = await newUser({ withProfile: false });
  const r = await call("POST", "/api/interviews", { token, body: { durationMinutes: 20, difficulty: "easy" } });
  assert.equal(r.status, 400);
  assert.equal(r.data.error.code, "PROFILE_INCOMPLETE");
  const bad = await call("PUT", "/api/me/profile", { token, body: { targetRole: "backend", topics: [] } });
  assert.equal(bad.status, 400);
  assert.ok(bad.data.error.fields.includes("experienceLevel"));
});

test("T-04 תשובה ריקה לא נשלחת ל-AI", async () => {
  const { token } = await newUser();
  const start = await call("POST", "/api/interviews", { token, body: { durationMinutes: 10, difficulty: "easy" } });
  const before = provider.calls;
  const r = await call("POST", `/api/interviews/${start.data.session.id}/answer`, {
    token, body: { questionId: start.data.currentQuestion.id, text: "   \n  " },
  });
  assert.equal(r.status, 400);
  assert.equal(r.data.error.code, "EMPTY_ANSWER");
  assert.equal(provider.calls, before);
});

test("T-05 תשובה תקינה נשמרת ומתקבלת שאלה הבאה", async () => {
  const { token } = await newUser();
  const start = await call("POST", "/api/interviews", { token, body: { durationMinutes: 10, difficulty: "easy" } });
  assert.equal(start.status, 201);
  const q1 = start.data.currentQuestion;
  assert.equal(q1.topic, "oop");
  const r = await call("POST", `/api/interviews/${start.data.session.id}/answer`, { token, body: { questionId: q1.id, text: GOOD } });
  assert.equal(r.status, 200);
  assert.equal(r.data.status, "next");
  assert.notEqual(r.data.question.id, q1.id);
});

test("תשובה קצרה מדי: מבקשים הבהרה פעם אחת ואז ממשיכים", async () => {
  const { token } = await newUser();
  const s = await call("POST", "/api/interviews", { token, body: { durationMinutes: 10, difficulty: "easy" } });
  const id = s.data.session.id, qid = s.data.currentQuestion.id;
  const r1 = await call("POST", `/api/interviews/${id}/answer`, { token, body: { questionId: qid, text: "לא יודע" } });
  assert.equal(r1.data.status, "clarify");
  const r2 = await call("POST", `/api/interviews/${id}/answer`, { token, body: { questionId: qid, text: "עדיין לא" } });
  assert.equal(r2.data.status, "next");
});

test("T-06 פלט AI לא תקין נדחה ולא מוצג דוח פגום", async () => {
  const { token } = await newUser();
  const s = await call("POST", "/api/interviews", { token, body: { durationMinutes: 10, difficulty: "easy" } });
  const id = s.data.session.id;
  await call("POST", `/api/interviews/${id}/answer`, { token, body: { questionId: s.data.currentQuestion.id, text: GOOD } });

  provider.mode = "garbage";
  const fin = await call("POST", `/api/interviews/${id}/finish`, { token });
  provider.mode = "ok";
  assert.equal(fin.status, 502);
  assert.equal(fin.data.error.code, "AI_INVALID_OUTPUT");
  assert.equal((await call("GET", `/api/interviews/${id}/report`, { token })).status, 404);

  // ניסיון חוזר מצליח
  const retry = await call("POST", `/api/interviews/${id}/finish`, { token });
  assert.equal(retry.data.status, "completed");
});

test("T-07 נפילת AI אחרי שמירה לא מוחקת את התשובה, ואפשר להמשיך", async () => {
  const { token } = await newUser();
  const s = await call("POST", "/api/interviews", { token, body: { durationMinutes: 10, difficulty: "easy" } });
  const id = s.data.session.id, qid = s.data.currentQuestion.id;

  provider.mode = "down";
  const r = await call("POST", `/api/interviews/${id}/answer`, { token, body: { questionId: qid, text: GOOD } });
  provider.mode = "ok";
  assert.equal(r.status, 503);
  assert.equal(r.data.error.answerSaved, true);

  const state = await call("GET", `/api/interviews/${id}`, { token });
  assert.equal(state.data.pendingQuestion.id, qid);
  assert.equal(state.data.pendingAnswerText, GOOD);
  assert.equal(state.data.progress.answered, 1);

  const again = await call("POST", `/api/interviews/${id}/answer`, { token, body: { questionId: qid, text: GOOD } });
  assert.equal(again.data.status, "next");
});

test("T-08 משתמש לא יכול לראות או למחוק ראיון של משתמש אחר", async () => {
  const a = await newUser();
  const b = await newUser();
  const s = await call("POST", "/api/interviews", { token: a.token, body: { durationMinutes: 10, difficulty: "easy" } });
  const id = s.data.session.id;
  assert.equal((await call("GET", `/api/interviews/${id}`, { token: b.token })).status, 404);
  assert.equal((await call("GET", `/api/interviews/${id}/report`, { token: b.token })).status, 404);
  assert.equal((await call("DELETE", `/api/interviews/${id}`, { token: b.token })).status, 404);
  assert.equal((await call("GET", "/api/interviews", { token: b.token })).data.interviews.length, 0);
});

test("T-09 מחיקת ראיון מסירה אותו מההיסטוריה; מחיקת חשבון דורשת סיסמה", async () => {
  const u = await newUser();
  const s = await call("POST", "/api/interviews", { token: u.token, body: { durationMinutes: 10, difficulty: "easy" } });
  assert.equal((await call("DELETE", `/api/interviews/${s.data.session.id}`, { token: u.token })).status, 200);
  assert.equal((await call("GET", "/api/interviews", { token: u.token })).data.interviews.length, 0);

  assert.equal((await call("DELETE", "/api/me", { token: u.token, body: { password: "nope" } })).status, 403);
  assert.equal((await call("DELETE", "/api/me", { token: u.token, body: { password: "password123" } })).status, 200);
  assert.equal((await call("POST", "/api/auth/login", { body: { email: u.email, password: "password123" } })).status, 401);
});

test("T-10 ראיון מלא מקצה לקצה יוצר דוח מלא", async () => {
  const { token } = await newUser();
  const s = await call("POST", "/api/interviews", { token, body: { durationMinutes: 10, difficulty: "medium" } });
  const id = s.data.session.id;
  let q = s.data.currentQuestion;
  let guard = 0, skipped = false;
  while (q && guard++ < 20) {
    let r;
    if (!skipped && guard === 2) {
      r = await call("POST", `/api/interviews/${id}/skip`, { token, body: { questionId: q.id } });
      skipped = true;
    } else {
      r = await call("POST", `/api/interviews/${id}/answer`, { token, body: { questionId: q.id, text: GOOD } });
    }
    assert.equal(r.status, 200, JSON.stringify(r.data));
    q = r.data.status === "next" ? r.data.question : null;
  }
  const fin = await call("POST", `/api/interviews/${id}/finish`, { token });
  assert.equal(fin.data.status, "completed");
  const rep = fin.data.report;
  assert.ok(rep.overallScore >= 0 && rep.overallScore <= 100);
  for (const k of ["summary", "strengths", "gaps", "recommendations", "dimensions", "questions"]) assert.ok(rep[k], k);
  assert.ok(rep.skippedCount >= 1);

  const hist = await call("GET", "/api/interviews", { token });
  assert.equal(hist.data.interviews[0].status, "completed");
  assert.equal(hist.data.interviews[0].overallScore, rep.overallScore);
  assert.equal((await call("POST", `/api/interviews/${id}/answer`, { token, body: { questionId: "x", text: "y" } })).status, 409);
});

test("סיום בלי אף תשובה מסמן את הראיון כלא הושלם", async () => {
  const { token } = await newUser();
  const s = await call("POST", "/api/interviews", { token, body: { durationMinutes: 10, difficulty: "easy" } });
  const fin = await call("POST", `/api/interviews/${s.data.session.id}/finish`, { token });
  assert.equal(fin.data.status, "incomplete");
});
