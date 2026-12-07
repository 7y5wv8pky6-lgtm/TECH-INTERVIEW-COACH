-- 0001_init.sql — Tech Interview Coach core schema (PRD §7 entities)
--
-- Security model (CLAUDE.md §2.2):
--   * Tables live in a private schema "app", which Supabase's Data API (PostgREST) does not expose by default.
--   * RLS is enabled on every table with NO policies, and privileges are revoked from Supabase's
--     anon/authenticated roles. Even if "app" is exposed by mistake, the browser keys can read nothing.
--   * Only Netlify Functions connect, using DATABASE_URL (a server-side role that bypasses RLS).
--     Per-user isolation is enforced in the repositories: every query is scoped by user_id.
--
-- Enumerations are text + CHECK constraints so they can evolve without ALTER TYPE.

create schema if not exists app;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function app.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- users (PRD: User)
-- ---------------------------------------------------------------------------
create table app.users (
  id            uuid primary key default gen_random_uuid(),
  email         text not null,
  name          text not null check (char_length(trim(name)) between 1 and 100),
  password_hash text not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint users_email_format check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254)
);
-- T-02: no duplicate accounts, case-insensitive.
create unique index users_email_lower_uq on app.users (lower(email));
create trigger users_set_updated_at before update on app.users
  for each row execute function app.set_updated_at();

-- ---------------------------------------------------------------------------
-- user_profiles (PRD: UserProfile) — 1:1 with users
-- ---------------------------------------------------------------------------
create table app.user_profiles (
  user_id          uuid primary key references app.users (id) on delete cascade,
  target_role      text not null check (char_length(trim(target_role)) between 1 and 100),
  experience_level text not null check (experience_level in ('0-2', '3-5', '6+')),
  language         text not null check (language in ('he', 'en')),
  topics           text[] not null check (cardinality(topics) between 1 and 10),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create trigger user_profiles_set_updated_at before update on app.user_profiles
  for each row execute function app.set_updated_at();

-- ---------------------------------------------------------------------------
-- interview_sessions (PRD: InterviewSession)
-- Profile values are snapshotted so history stays accurate after the profile changes.
-- ---------------------------------------------------------------------------
create table app.interview_sessions (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references app.users (id) on delete cascade,
  status            text not null default 'in_progress'
                      check (status in ('in_progress', 'completed', 'abandoned')),
  target_role       text not null,
  experience_level  text not null check (experience_level in ('0-2', '3-5', '6+')),
  language          text not null check (language in ('he', 'en')),
  topics            text[] not null check (cardinality(topics) between 1 and 10),
  difficulty        text not null check (difficulty in ('easy', 'medium', 'hard')),
  duration_minutes  integer not null check (duration_minutes between 5 and 60),
  max_questions     integer not null check (max_questions between 1 and 30),
  started_at        timestamptz not null default now(),
  ended_at          timestamptz,
  last_activity_at  timestamptz not null default now(),
  created_at        timestamptz not null default now(),
  constraint sessions_end_after_start check (ended_at is null or ended_at >= started_at),
  constraint sessions_ended_when_closed check ((status = 'in_progress') = (ended_at is null))
);
create index interview_sessions_user_created_idx on app.interview_sessions (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- questions (PRD: Question) — main questions and AI follow-ups
-- ---------------------------------------------------------------------------
create table app.questions (
  id                 uuid primary key default gen_random_uuid(),
  session_id         uuid not null references app.interview_sessions (id) on delete cascade,
  position           integer not null check (position >= 1),
  kind               text not null default 'main' check (kind in ('main', 'follow_up')),
  parent_question_id uuid references app.questions (id) on delete cascade,
  topic              text not null,
  difficulty         text not null check (difficulty in ('easy', 'medium', 'hard')),
  prompt             text not null check (char_length(trim(prompt)) between 1 and 4000),
  evaluation_goal    text,
  status             text not null default 'pending' check (status in ('pending', 'answered', 'skipped')),
  created_at         timestamptz not null default now(),
  constraint questions_position_uq unique (session_id, position),
  constraint questions_follow_up_has_parent check ((kind = 'follow_up') = (parent_question_id is not null))
);
create index questions_session_idx on app.questions (session_id, position);
create index questions_parent_idx on app.questions (parent_question_id) where parent_question_id is not null;

-- ---------------------------------------------------------------------------
-- answers (PRD: Answer) — one or more attempts per question
-- ---------------------------------------------------------------------------
create table app.answers (
  id           uuid primary key default gen_random_uuid(),
  question_id  uuid not null references app.questions (id) on delete cascade,
  attempt      integer not null default 1 check (attempt >= 1),
  -- T-04: an empty answer can never be stored (and so never reaches the AI).
  text         text not null check (char_length(trim(text)) between 1 and 10000),
  submitted_at timestamptz not null default now(),
  constraint answers_attempt_uq unique (question_id, attempt)
);
create index answers_question_idx on app.answers (question_id);

-- ---------------------------------------------------------------------------
-- answer_analyses — validated AI analysis of a single answer (PRD §10)
-- Stored separately so an answer is saved first and survives AI failure (FR-10).
-- ---------------------------------------------------------------------------
create table app.answer_analyses (
  answer_id   uuid primary key references app.answers (id) on delete cascade,
  scores      jsonb not null check (jsonb_typeof(scores) = 'object'),
  rationale   text not null,
  strengths   text[] not null default '{}',
  improvement text[] not null default '{}',
  next_step   text not null check (next_step in ('follow_up', 'next_question', 'clarify')),
  model       text,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- feedback_reports (PRD: FeedbackReport) — at most one per session
-- ---------------------------------------------------------------------------
create table app.feedback_reports (
  id               uuid primary key default gen_random_uuid(),
  session_id       uuid not null unique references app.interview_sessions (id) on delete cascade,
  overall_score    numeric(5, 2) not null check (overall_score between 0 and 100),
  dimension_scores jsonb not null check (jsonb_typeof(dimension_scores) = 'object'),
  strengths        text[] not null check (cardinality(strengths) >= 1),
  gaps             text[] not null check (cardinality(gaps) >= 1),
  recommendations  text[] not null check (cardinality(recommendations) >= 1),
  model            text,
  created_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Lock down: RLS on, no policies; no access for Supabase client roles.
-- ---------------------------------------------------------------------------
alter table app.users            enable row level security;
alter table app.user_profiles    enable row level security;
alter table app.interview_sessions enable row level security;
alter table app.questions        enable row level security;
alter table app.answers          enable row level security;
alter table app.answer_analyses  enable row level security;
alter table app.feedback_reports enable row level security;

do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on schema app from %I', r);
      execute format('revoke all on all tables in schema app from %I', r);
      execute format('revoke all on all functions in schema app from %I', r);
      execute format('alter default privileges in schema app revoke all on tables from %I', r);
    end if;
  end loop;
end;
$$;
