// צד השרת: כל נקודות ה-API של המערכת.
// netlify/functions/api.mjs מעביר לכאן כל בקשה שמתחילה ב-/api/.
// הלוגיקה העסקית, ההרשאות והקריאות ל-AI נמצאות רק כאן, לא בדפדפן.
import { HttpError, AIUnavailableError, AIOutputError } from "./errors.js";
import { hashPassword, verifyPassword, createToken, requireUserId } from "./auth.js";
import { ensureSchema } from "./db.js";
import { InterviewRepository } from "./InterviewRepository.js";
import { User, UserProfile, InterviewSession, Answer, FeedbackReport } from "./domain/models.js";
import { MAX_ATTEMPTS_PER_QUESTION } from "./domain/constants.js";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

async function readBody(req) {
  try {
    return (await req.json()) ?? {};
  } catch {
    return {};
  }
}

/** ממיר שגיאת AI לתשובת HTTP ברורה. התשובות שכבר נשמרו לא נמחקות. */
function aiError(err, extra = {}) {
  if (err instanceof AIUnavailableError) {
    return new HttpError(503, "AI_UNAVAILABLE", "שירות ה-AI לא זמין כרגע. מה שכתבת נשמר. נסו שוב בעוד רגע.", extra);
  }
  if (err instanceof AIOutputError) {
    return new HttpError(502, "AI_INVALID_OUTPUT", "התקבלה תגובה לא תקינה מה-AI ולכן היא לא הוצגה. נסו שוב.", extra);
  }
  return err;
}

export function createApp({ db, ai }) {
  const repo = new InterviewRepository(db);

  // ---------- עזרי ראיון ----------
  async function loadSession(userId, id) {
    const session = await repo.getSession(userId, id);
    if (!session) throw new HttpError(404, "NOT_FOUND", "הראיון לא נמצא או שאין לך הרשאה לצפות בו.");
    return session;
  }

  /** מצב הראיון כפי שהלקוח צריך להציג אותו. */
  async function sessionState(session) {
    const questions = await repo.listQuestions(session.id);
    const answers = await repo.listAnswers(session.id);
    const current = questions.find((q) => q.status === "open") ?? null;
    const pending = questions.find(
      (q) => q.status === "answered" && !answers.some((a) => a.question_id === q.id && a.analysis),
    );
    const mainAsked = questions.filter((q) => !q.isFollowUp()).length;
    return {
      session,
      currentQuestion: current,
      // תשובה נשמרה אבל עוד לא נותחה (למשל ה-AI נפל): הלקוח מציג אותה ומאפשר לשלוח שוב
      pendingQuestion: pending ?? null,
      pendingAnswerText: pending ? answers.filter((a) => a.question_id === pending.id && !a.analysis).at(-1)?.text ?? "" : null,
      progress: {
        mainAsked,
        maxQuestions: session.maxQuestions,
        answered: questions.filter((q) => q.status === "answered").length,
        skipped: questions.filter((q) => q.status === "skipped").length,
      },
      timeUp: session.isTimeUp(),
      aiMode: ai.mode,
    };
  }

  /** מחליט מה הצעד הבא: שאלת המשך, שאלה חדשה, או סוף הראיון. */
  async function advance(session, lastQuestion = null, analysis = null) {
    const questions = await repo.listQuestions(session.id);
    const position = questions.length + 1;
    const mainCount = questions.filter((q) => !q.isFollowUp()).length;

    if (
      lastQuestion && analysis?.nextStep === "follow_up" && analysis.followUpQuestion &&
      !lastQuestion.isFollowUp() && !session.isTimeUp()
    ) {
      const q = await repo.addQuestion(session.id, {
        position,
        topic: lastQuestion.topic,
        difficulty: lastQuestion.difficulty,
        prompt: analysis.followUpQuestion,
        evaluationGoal: lastQuestion.evaluationGoal,
        parentQuestionId: lastQuestion.id,
      });
      return { status: "next", question: q };
    }

    if (!session.canAskMore(mainCount)) return { status: "done" };

    const topics = session.settings.topics;
    const topic = topics[mainCount % topics.length];
    const generated = await ai.generateQuestion({
      settings: session.settings,
      topic,
      difficulty: session.difficulty,
      previousPrompts: questions.map((q) => q.prompt),
      index: mainCount,
    });
    const q = await repo.addQuestion(session.id, { position, ...generated, topic, difficulty: session.difficulty });
    return { status: "next", question: q };
  }

  async function advanceOr503(session, lastQuestion, analysis) {
    try {
      return await advance(session, lastQuestion, analysis);
    } catch (err) {
      throw aiError(err, { answerSaved: true, retry: "next" });
    }
  }

  function requireActive(session) {
    if (!session.isActive()) throw new HttpError(409, "SESSION_CLOSED", "הראיון הזה כבר הסתיים.");
  }

  // ---------- נקודות קצה ----------
  const routes = [
    ["GET", "/api/health", async () => json({ ok: true, aiMode: ai.mode })],

    ["POST", "/api/auth/register", async ({ req }) => {
      const data = User.validateRegistration(await readBody(req));
      const user = await repo.createUser({ name: data.name, email: data.email, passwordHash: hashPassword(data.password) });
      if (!user) throw new HttpError(409, "EMAIL_EXISTS", "כבר קיים חשבון עם כתובת הדוא״ל הזו.");
      return json({ token: createToken(user.id), user: new User(user) }, 201);
    }],

    ["POST", "/api/auth/login", async ({ req }) => {
      const data = User.validateLogin(await readBody(req));
      const row = await repo.findUserByEmail(data.email);
      if (!row || !verifyPassword(data.password, row.password_hash)) {
        throw new HttpError(401, "INVALID_CREDENTIALS", "דוא״ל או סיסמה שגויים.");
      }
      return json({ token: createToken(row.id), user: new User(row) });
    }],

    ["GET", "/api/me", async ({ userId }) => {
      const user = await repo.findUserById(userId);
      if (!user) throw new HttpError(401, "UNAUTHORIZED", "צריך להתחבר מחדש.");
      return json({ user: new User(user), profile: await repo.getProfile(userId) });
    }],

    ["PUT", "/api/me/profile", async ({ req, userId }) => {
      const profile = UserProfile.validateProfile(await readBody(req));
      await repo.saveProfile(userId, profile);
      return json({ profile });
    }],

    ["DELETE", "/api/me", async ({ req, userId }) => {
      const { password } = await readBody(req);
      const user = await repo.findUserById(userId);
      const row = user && (await repo.findUserByEmail(user.email));
      if (!row || !verifyPassword(String(password ?? ""), row.password_hash)) {
        throw new HttpError(403, "PASSWORD_REQUIRED", "כדי למחוק את החשבון צריך להזין את הסיסמה הנוכחית.");
      }
      await repo.deleteUser(userId);
      return json({ deleted: true });
    }],

    ["GET", "/api/interviews", async ({ userId }) => {
      const rows = await repo.getHistory(userId);
      return json({
        interviews: rows.map((r) => ({
          id: r.id,
          status: r.status,
          startTime: r.start_time,
          endTime: r.end_time,
          durationMinutes: r.duration_minutes,
          difficulty: r.difficulty,
          targetRole: r.settings.targetRole,
          topics: r.settings.topics,
          overallScore: r.overall_score,
          answeredCount: r.answered_count,
        })),
      });
    }],

    ["POST", "/api/interviews", async ({ req, userId }) => {
      const stored = await repo.getProfile(userId);
      if (!stored || !new UserProfile(stored).isComplete()) {
        throw new HttpError(400, "PROFILE_INCOMPLETE", "צריך להשלים את הפרופיל (תפקיד, ניסיון, שפה ונושאים) לפני תחילת ראיון.");
      }
      const s = InterviewSession.validateSettings(await readBody(req));
      const session = await repo.createSession(userId, { ...s, settings: stored });
      try {
        await advance(session);
      } catch (err) {
        // הראיון נוצר; הלקוח יבקש שאלה שוב דרך /next
        if (!(err instanceof AIUnavailableError || err instanceof AIOutputError)) throw err;
      }
      return json(await sessionState(session), 201);
    }],

    ["GET", "/api/interviews/:id", async ({ userId, params }) => {
      return json(await sessionState(await loadSession(userId, params.id)));
    }],

    ["POST", "/api/interviews/:id/answer", async ({ req, userId, params }) => {
      const session = await loadSession(userId, params.id);
      requireActive(session);
      const body = await readBody(req);
      const questions = await repo.listQuestions(session.id);
      const question = questions.find((q) => q.id === body.questionId);
      if (!question) throw new HttpError(404, "QUESTION_NOT_FOUND", "השאלה לא שייכת לראיון הזה.");

      // תשובה ריקה נעצרת כאן, לפני כל קריאה ל-AI
      const text = Answer.validate(body.text);

      const answers = (await repo.listAnswers(session.id)).filter((a) => a.question_id === question.id);
      const pending = answers.find((a) => !a.analysis);
      if (question.status !== "open" && !(question.status === "answered" && pending)) {
        throw new HttpError(409, "QUESTION_CLOSED", "כבר ענית על השאלה הזו או דילגת עליה.");
      }

      // 1) שומרים קודם, 2) רק אחר כך שולחים ל-AI (FR-10)
      const saved = pending ? await repo.updateAnswerText(pending.id, text) : await repo.saveAnswer(question.id, text);
      await repo.setQuestionStatus(question.id, "answered");

      let analysis;
      try {
        analysis = await ai.analyzeAnswer({
          settings: session.settings,
          question,
          answer: text,
          isFollowUp: question.isFollowUp(),
        });
      } catch (err) {
        throw aiError(err, { answerSaved: true, retry: "answer" });
      }
      await repo.saveAnalysis(saved.id, analysis);

      const attempts = answers.filter((a) => a.analysis).length + 1;
      if ((!analysis.isRelevant || analysis.needsClarification) && attempts < MAX_ATTEMPTS_PER_QUESTION) {
        await repo.setQuestionStatus(question.id, "open");
        return json({
          status: "clarify",
          message: !analysis.isRelevant
            ? "נראה שהתשובה לא קשורה לשאלה. אפשר לנסות שוב, או לדלג לשאלה הבאה."
            : "התשובה קצרה או לא ברורה מספיק כדי להעריך אותה. אפשר להרחיב קצת?",
          question,
        });
      }

      const result = await advanceOr503(session, question, analysis);
      return json(result);
    }],

    ["POST", "/api/interviews/:id/skip", async ({ req, userId, params }) => {
      const session = await loadSession(userId, params.id);
      requireActive(session);
      const { questionId } = await readBody(req);
      const question = (await repo.listQuestions(session.id)).find((q) => q.id === questionId);
      if (!question) throw new HttpError(404, "QUESTION_NOT_FOUND", "השאלה לא שייכת לראיון הזה.");
      if (question.status !== "open") throw new HttpError(409, "QUESTION_CLOSED", "אי אפשר לדלג על השאלה הזו.");
      await repo.setQuestionStatus(question.id, "skipped");
      return json(await advanceOr503(session, null, null));
    }],

    ["POST", "/api/interviews/:id/next", async ({ userId, params }) => {
      const session = await loadSession(userId, params.id);
      requireActive(session);
      const state = await sessionState(session);
      if (state.currentQuestion) return json({ status: "next", question: state.currentQuestion });
      return json(await advanceOr503(session, null, null));
    }],

    ["POST", "/api/interviews/:id/finish", async ({ userId, params }) => {
      const session = await loadSession(userId, params.id);
      if (session.status === "completed") return json({ status: "completed", report: await repo.getReport(session.id) });
      requireActive(session);

      const questions = await repo.listQuestions(session.id);
      for (const q of questions.filter((q) => q.status === "open")) await repo.setQuestionStatus(q.id, "skipped");
      const answers = await repo.listAnswers(session.id);

      // לכל שאלה שנענתה: הניתוח האחרון שקיים
      const items = [];
      for (const q of questions) {
        const analyzed = answers.filter((a) => a.question_id === q.id && a.analysis);
        if (q.status === "answered" && analyzed.length) {
          const last = analyzed[analyzed.length - 1];
          items.push({ questionId: q.id, topic: q.topic, prompt: q.prompt, isFollowUp: q.isFollowUp(), answer: last.text, analysis: last.analysis });
        }
      }
      const skippedCount = questions.filter((q) => q.status === "skipped" || q.status === "open").length;

      if (items.length === 0) {
        await repo.setSessionStatus(session.id, "incomplete");
        return json({ status: "incomplete", message: "לא נענו שאלות, לכן לא נוצר דוח. הראיון סומן כלא הושלם." });
      }

      let aiReport;
      try {
        aiReport = await ai.createReport({ settings: session.settings, items });
      } catch (err) {
        throw aiError(err, { retry: "finish" });
      }
      const report = FeedbackReport.validateReport({
        ...FeedbackReport.calculateSummary(items.map((i) => i.analysis)),
        ...aiReport,
        answeredCount: items.length,
        skippedCount,
        aiMode: ai.mode,
        questions: items.map((i) => ({
          topic: i.topic,
          prompt: i.prompt,
          isFollowUp: i.isFollowUp,
          answer: i.answer,
          scores: i.analysis.scores,
          rationale: i.analysis.rationale,
          strengths: i.analysis.strengths,
          improvement: i.analysis.improvement,
        })),
      });
      await repo.saveReport(session.id, report);
      await repo.setSessionStatus(session.id, "completed");
      return json({ status: "completed", report });
    }],

    ["GET", "/api/interviews/:id/report", async ({ userId, params }) => {
      const session = await loadSession(userId, params.id);
      const report = await repo.getReport(session.id);
      if (!report) throw new HttpError(404, "NO_REPORT", "עדיין אין דוח לראיון הזה.");
      return json({ session, report });
    }],

    ["DELETE", "/api/interviews/:id", async ({ userId, params }) => {
      const deleted = await repo.deleteSession(userId, params.id);
      if (!deleted) throw new HttpError(404, "NOT_FOUND", "הראיון לא נמצא או שאין לך הרשאה למחוק אותו.");
      return json({ deleted: true });
    }],
  ];

  const PUBLIC = new Set(["/api/health", "/api/auth/register", "/api/auth/login"]);

  const compiled = routes.map(([method, pattern, handler]) => {
    const keys = [];
    const re = new RegExp(
      "^" + pattern.replace(/:(\w+)/g, (_, k) => (keys.push(k), "([^/]+)")) + "/?$",
    );
    return { method, pattern, re, keys, handler };
  });

  return async function handle(req) {
    try {
      // הבקשה יכולה להגיע כ-/api/... או כ-/.netlify/functions/api/... (אחרי ניתוב)
      const pathname = new URL(req.url).pathname.replace(/^\/\.netlify\/functions\/api(?=\/|$)/, "/api");
      const matches = compiled.filter((r) => r.re.test(pathname));
      if (!matches.length) throw new HttpError(404, "NOT_FOUND", "הכתובת לא קיימת.");
      const route = matches.find((r) => r.method === req.method);
      if (!route) throw new HttpError(405, "METHOD_NOT_ALLOWED", "פעולה לא נתמכת.");

      const m = pathname.match(route.re);
      const params = Object.fromEntries(route.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
      const userId = PUBLIC.has(route.pattern) ? null : requireUserId(req);
      await ensureSchema(db);
      return await route.handler({ req, params, userId });
    } catch (err) {
      if (err instanceof HttpError) {
        return json({ error: { code: err.code, message: err.message, ...err.extra } }, err.status);
      }
      // לא רושמים פרטים אישיים או תוכן תשובות ללוג
      console.error("Unhandled error:", err?.name, err?.message);
      return json({ error: { code: "SERVER_ERROR", message: "אירעה שגיאה בשרת. נסו שוב." } }, 500);
    }
  };
}
