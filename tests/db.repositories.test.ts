import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from "vitest";
import { createDb, type Sql } from "../netlify/functions/_lib/db";
import {
  EmailAlreadyExistsError,
  EmptyAnswerError,
  InvalidDataError,
  SessionNotActiveError,
} from "../netlify/functions/_lib/errors";
import { InterviewRepository, type NewSession } from "../netlify/functions/_lib/repositories/interviewRepository";
import { UserRepository } from "../netlify/functions/_lib/repositories/userRepository";

let sql: Sql;
let users: UserRepository;
let interviews: InterviewRepository;

beforeAll(() => {
  sql = createDb(inject("testDatabaseUrl"));
  users = new UserRepository(sql);
  interviews = new InterviewRepository(sql);
});
afterAll(() => sql.end());
beforeEach(async () => {
  await sql`truncate app.users cascade`;
});

const SESSION: NewSession = {
  targetRole: "Backend Developer",
  experienceLevel: "0-2",
  language: "he",
  topics: ["OOP", "מבני נתונים"],
  difficulty: "medium",
  durationMinutes: 20,
  maxQuestions: 8,
};

const newUser = (email = "dana@example.com") => users.create({ email, name: "Dana", passwordHash: "hash:x" });

const QUESTION = { topic: "OOP", difficulty: "medium" as const, prompt: "מה ההבדל בין ירושה להרכבה?" };

// ---------------------------------------------------------------------------
describe("schema & migrations", () => {
  it("creates all tables in the private app schema with RLS enabled", async () => {
    const rows = await sql<{ relname: string; relrowsecurity: boolean }[]>`
      select c.relname, c.relrowsecurity from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'app' and c.relkind = 'r' order by c.relname`;
    expect(rows.map((r) => r.relname)).toEqual([
      "answer_analyses",
      "answers",
      "feedback_reports",
      "interview_sessions",
      "questions",
      "schema_migrations",
      "user_profiles",
      "users",
    ]);
    expect(rows.every((r) => r.relrowsecurity)).toBe(true);
  });

  it("creates nothing in the public schema (which Supabase exposes via its Data API)", async () => {
    const rows = await sql`select tablename from pg_tables where schemaname = 'public'`;
    expect(rows).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
describe("UserRepository", () => {
  it("creates a user, normalises the email and never returns the hash (T-01)", async () => {
    const u = await users.create({ email: "  Dana@Example.COM ", name: " Dana ", passwordHash: "hash:x" });
    expect(u).toMatchObject({ email: "dana@example.com", name: "Dana" });
    expect(u).not.toHaveProperty("passwordHash");
    expect(await users.findById(u.id)).toMatchObject({ id: u.id });
  });

  it("rejects a duplicate email regardless of case (T-02)", async () => {
    await newUser("dana@example.com");
    await expect(newUser("DANA@example.com")).rejects.toBeInstanceOf(EmailAlreadyExistsError);
    expect((await sql`select count(*)::int as n from app.users`)[0]!.n).toBe(1);
  });

  it("returns the hash only from findForLogin", async () => {
    await newUser();
    const row = await users.findForLogin("DANA@example.com");
    expect(row?.passwordHash).toBe("hash:x");
    expect(await users.findForLogin("nobody@example.com")).toBeNull();
  });

  it("upserts the profile and keeps values (PRD §9 profile)", async () => {
    const u = await newUser();
    expect(await users.getProfile(u.id)).toBeNull();
    await users.upsertProfile(u.id, { targetRole: "Backend", experienceLevel: "0-2", language: "he", topics: ["OOP"] });
    const p = await users.upsertProfile(u.id, {
      targetRole: "Backend Developer",
      experienceLevel: "3-5",
      language: "en",
      topics: ["OOP", " SQL ", "OOP"],
    });
    expect(p).toMatchObject({ targetRole: "Backend Developer", experienceLevel: "3-5", language: "en", topics: ["OOP", "SQL"] });
    expect(await users.getProfile(u.id)).toMatchObject({ targetRole: "Backend Developer" });
  });

  it("rejects values outside the allowed enums/limits", async () => {
    const u = await newUser();
    await expect(
      users.upsertProfile(u.id, { targetRole: "x", experienceLevel: "99" as never, language: "he", topics: ["a"] }),
    ).rejects.toBeInstanceOf(InvalidDataError);
    await expect(
      users.upsertProfile(u.id, { targetRole: "x", experienceLevel: "0-2", language: "fr" as never, topics: ["a"] }),
    ).rejects.toBeInstanceOf(InvalidDataError);
    await expect(
      users.upsertProfile(u.id, { targetRole: "x", experienceLevel: "0-2", language: "he", topics: [] }),
    ).rejects.toBeInstanceOf(InvalidDataError);
  });

  it("deleting the account cascades to all of its data (FR-09)", async () => {
    const u = await newUser();
    await users.upsertProfile(u.id, { targetRole: "x", experienceLevel: "0-2", language: "he", topics: ["a"] });
    const s = await interviews.createSession(u.id, SESSION);
    const q = await interviews.addQuestion(u.id, s.id, QUESTION);
    await interviews.saveAnswer(u.id, q!.id, "תשובה");

    expect(await users.delete(u.id)).toBe(true);
    for (const table of ["user_profiles", "interview_sessions", "questions", "answers"]) {
      const [row] = await sql`select count(*)::int as n from ${sql("app." + table)}`;
      expect(row!.n, table).toBe(0);
    }
  });
});

// ---------------------------------------------------------------------------
describe("InterviewRepository — interview flow", () => {
  it("runs a full session: questions, follow-up, answers, skip, analysis, report, finish", async () => {
    const u = await newUser();
    const s = await interviews.createSession(u.id, SESSION);
    expect(s).toMatchObject({ status: "in_progress", endedAt: null, topics: SESSION.topics });

    const q1 = (await interviews.addQuestion(u.id, s.id, QUESTION))!;
    const f1 = (await interviews.addQuestion(u.id, s.id, { ...QUESTION, prompt: "תן דוגמה", parentQuestionId: q1.id }))!;
    const q2 = (await interviews.addQuestion(u.id, s.id, { ...QUESTION, topic: "מבני נתונים", prompt: "מה זה Hash Map?" }))!;
    expect([q1.position, f1.position, q2.position]).toEqual([1, 2, 3]);
    expect(f1).toMatchObject({ kind: "follow_up", parentQuestionId: q1.id });

    const a1 = (await interviews.saveAnswer(u.id, q1.id, "  ירושה היא is-a, הרכבה היא has-a  "))!;
    const a1b = (await interviews.saveAnswer(u.id, q1.id, "ניסיון שני"))!;
    expect(a1).toMatchObject({ attempt: 1, text: "ירושה היא is-a, הרכבה היא has-a" });
    expect(a1b.attempt).toBe(2);

    expect(await interviews.skipQuestion(u.id, q2.id)).toMatchObject({ status: "skipped" });
    expect(await interviews.skipQuestion(u.id, q2.id)).toBeNull(); // already skipped

    const analysis = await interviews.saveAnalysis(u.id, a1.id, {
      relevance: "relevant",
      scores: { correctness: 80, communication: 70, problemSolving: 75, completeness: 60 },
      rationale: "הסבר טוב",
      strengths: ["בהירות"],
      improvement: ["דוגמה מעשית"],
      nextStep: "follow_up",
      model: "test-model",
    });
    expect(analysis?.scores.correctness).toBe(80);

    const qs = await interviews.listQuestions(u.id, s.id);
    expect(qs.map((q) => q.status)).toEqual(["answered", "pending", "skipped"]);
    expect(await interviews.listAnswers(u.id, s.id)).toHaveLength(2);

    const report = {
      overallScore: 74.5,
      dimensionScores: { correctness: 80, communication: 70 },
      strengths: ["הסבר ברור"],
      gaps: ["חסרות דוגמאות"],
      recommendations: ["לתרגל מבני נתונים"],
      summary: "סיכום",
      model: "test-model",
    };
    expect(await interviews.saveReport(u.id, s.id, report)).toMatchObject({ overallScore: 74.5 });
    // At most one report per session: saving again replaces it.
    await interviews.saveReport(u.id, s.id, { ...report, overallScore: 80 });
    expect((await sql`select count(*)::int as n from app.feedback_reports`)[0]!.n).toBe(1);
    expect(await interviews.getReport(u.id, s.id)).toMatchObject({ overallScore: 80 });

    const done = await interviews.finishSession(u.id, s.id, "completed");
    expect(done?.status).toBe("completed");
    expect(done?.endedAt).toBeInstanceOf(Date);
    expect(await interviews.finishSession(u.id, s.id, "abandoned")).toBeNull();

    const [summary] = await interviews.getHistory(u.id);
    expect(summary).toMatchObject({ id: s.id, questionCount: 3, answeredCount: 1, overallScore: 80, status: "completed" });
  });

  it("never stores an empty answer (T-04) — in the repository and in the database", async () => {
    const u = await newUser();
    const s = await interviews.createSession(u.id, SESSION);
    const q = (await interviews.addQuestion(u.id, s.id, QUESTION))!;
    await expect(interviews.saveAnswer(u.id, q.id, "   \n ")).rejects.toBeInstanceOf(EmptyAnswerError);
    await expect(sql`insert into app.answers (question_id, text) values (${q.id}, '  ')`).rejects.toMatchObject({
      code: "23514",
    });
    expect(await interviews.listAnswers(u.id, s.id)).toHaveLength(0);
  });

  it("blocks writes to a finished session but keeps saved answers (FR-10)", async () => {
    const u = await newUser();
    const s = await interviews.createSession(u.id, SESSION);
    const q = (await interviews.addQuestion(u.id, s.id, QUESTION))!;
    await interviews.saveAnswer(u.id, q.id, "תשובה שנשמרה");
    await interviews.finishSession(u.id, s.id, "abandoned");

    await expect(interviews.saveAnswer(u.id, q.id, "עוד")).rejects.toBeInstanceOf(SessionNotActiveError);
    await expect(interviews.addQuestion(u.id, s.id, QUESTION)).rejects.toBeInstanceOf(SessionNotActiveError);
    expect(await interviews.listAnswers(u.id, s.id)).toHaveLength(1);
  });

  it("assigns unique positions under concurrent question inserts", async () => {
    const u = await newUser();
    const s = await interviews.createSession(u.id, SESSION);
    // Five independent connections, like five concurrent function instances.
    const clients = Array.from({ length: 5 }, () => createDb(inject("testDatabaseUrl")));
    try {
      await Promise.all(
        clients.map((c, i) => new InterviewRepository(c).addQuestion(u.id, s.id, { ...QUESTION, prompt: `q${i}` })),
      );
      const positions = (await interviews.listQuestions(u.id, s.id)).map((q) => q.position);
      expect(positions).toEqual([1, 2, 3, 4, 5]);
    } finally {
      await Promise.all(clients.map((c) => c.end()));
    }
  });

  it("deleting a session removes its questions, answers and report (T-09)", async () => {
    const u = await newUser();
    const s = await interviews.createSession(u.id, SESSION);
    const q = (await interviews.addQuestion(u.id, s.id, QUESTION))!;
    await interviews.saveAnswer(u.id, q.id, "x");
    expect(await interviews.deleteSession(u.id, s.id)).toBe(true);
    expect(await interviews.getHistory(u.id)).toHaveLength(0);
    expect((await sql`select count(*)::int as n from app.answers`)[0]!.n).toBe(0);
  });
});

// ---------------------------------------------------------------------------
describe("InterviewRepository — user isolation (PRD §8, T-08)", () => {
  it("one user can never read, change or delete another user's interview data", async () => {
    const owner = await newUser("owner@example.com");
    const intruder = await newUser("intruder@example.com");
    const s = await interviews.createSession(owner.id, SESSION);
    const q = (await interviews.addQuestion(owner.id, s.id, QUESTION))!;
    const a = (await interviews.saveAnswer(owner.id, q.id, "סוד"))!;
    await interviews.saveReport(owner.id, s.id, {
      overallScore: 50,
      dimensionScores: {},
      strengths: ["a"],
      gaps: ["b"],
      recommendations: ["c"],
      summary: "",
      model: null,
    });

    // Reads
    expect(await interviews.getSession(intruder.id, s.id)).toBeNull();
    expect(await interviews.getHistory(intruder.id)).toEqual([]);
    expect(await interviews.listQuestions(intruder.id, s.id)).toEqual([]);
    expect(await interviews.listAnswers(intruder.id, s.id)).toEqual([]);
    expect(await interviews.getReport(intruder.id, s.id)).toBeNull();

    // Writes
    expect(await interviews.addQuestion(intruder.id, s.id, QUESTION)).toBeNull();
    expect(await interviews.saveAnswer(intruder.id, q.id, "hack")).toBeNull();
    expect(await interviews.skipQuestion(intruder.id, q.id)).toBeNull();
    expect(
      await interviews.saveAnalysis(intruder.id, a.id, {
        relevance: "relevant",
        scores: {},
        rationale: "x",
        strengths: [],
        improvement: [],
        nextStep: "next_question",
        model: null,
      }),
    ).toBeNull();
    expect(
      await interviews.saveReport(intruder.id, s.id, {
        overallScore: 100,
        dimensionScores: {},
        strengths: ["x"],
        gaps: ["x"],
        recommendations: ["x"],
        summary: "",
        model: null,
      }),
    ).toBeNull();
    expect(await interviews.finishSession(intruder.id, s.id, "completed")).toBeNull();
    expect(await interviews.deleteSession(intruder.id, s.id)).toBe(false);

    // Owner's data is intact
    expect(await interviews.getSession(owner.id, s.id)).toMatchObject({ status: "in_progress" });
    expect(await interviews.listAnswers(owner.id, s.id)).toHaveLength(1);
    expect(await interviews.getReport(owner.id, s.id)).toMatchObject({ overallScore: 50 });
    expect(await interviews.listQuestions(owner.id, s.id)).toHaveLength(1);
  });

  it("a follow-up cannot point at a question from another session", async () => {
    const u = await newUser();
    const s1 = await interviews.createSession(u.id, SESSION);
    const s2 = await interviews.createSession(u.id, SESSION);
    const q1 = (await interviews.addQuestion(u.id, s1.id, QUESTION))!;
    expect(await interviews.addQuestion(u.id, s2.id, { ...QUESTION, parentQuestionId: q1.id })).toBeNull();
  });
});
