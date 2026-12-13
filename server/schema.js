// סכמת מסד הנתונים (PostgreSQL / Netlify DB).
// השרת מריץ אותה אוטומטית בבקשה הראשונה; כל הפקודות הן IF NOT EXISTS ולכן בטוחות להרצה חוזרת.
export const SCHEMA_SQL = `

CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_profiles (
  user_id          UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  target_role      TEXT NOT NULL,
  experience_level TEXT NOT NULL,
  language         TEXT NOT NULL,
  topics           JSONB NOT NULL DEFAULT '[]',
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS interview_sessions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status           TEXT NOT NULL DEFAULT 'active',      -- active | completed | incomplete
  duration_minutes INT NOT NULL,
  difficulty       TEXT NOT NULL,
  max_questions    INT NOT NULL,
  settings         JSONB NOT NULL,                      -- תפקיד/רמה/שפה/נושאים בזמן הפתיחה
  start_time       TIMESTAMPTZ NOT NULL DEFAULT now(),
  end_time         TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON interview_sessions(user_id);

CREATE TABLE IF NOT EXISTS questions (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id         UUID NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
  position           INT NOT NULL,
  topic              TEXT NOT NULL,
  difficulty         TEXT NOT NULL,
  prompt             TEXT NOT NULL,
  evaluation_goal    TEXT NOT NULL DEFAULT '',
  parent_question_id UUID REFERENCES questions(id) ON DELETE CASCADE,
  status             TEXT NOT NULL DEFAULT 'open',      -- open | answered | skipped
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_questions_session ON questions(session_id);

CREATE TABLE IF NOT EXISTS answers (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id  UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  text         TEXT NOT NULL,
  analysis     JSONB,                                    -- NULL עד שה-AI מנתח
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_answers_question ON answers(question_id);

CREATE TABLE IF NOT EXISTS feedback_reports (
  session_id    UUID PRIMARY KEY REFERENCES interview_sessions(id) ON DELETE CASCADE,
  overall_score INT NOT NULL,
  report        JSONB NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;
