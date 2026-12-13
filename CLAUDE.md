# Tech Interview Coach — guide for Claude Code

AI interview-practice web app. Requirements: the PRD (see README for the feature/test map).

## Architecture (course rule: the browser never touches the DB or AI directly)
- Frontend: React + Vite in `src/` (Hebrew, RTL). All server calls go through `src/api.js`.
- Backend: one Netlify Function `netlify/functions/api.mjs` → `server/app.js` (router + handlers).
- DB: Netlify DB (Neon Postgres) via `@netlify/neon`, env `NETLIFY_DATABASE_URL`. Schema in `server/schema.js` (auto-applied, idempotent).
- AI: `server/ai/AIInterviewService.js`; OpenAI Structured Outputs when `OPENAI_API_KEY` is set, else `MockProvider`.
- Secrets (`JWT_SECRET`, `OPENAI_API_KEY`) are server-only. Never prefix them with `VITE_`.

## Rules to keep
- Every interview query filters by `user_id` (InterviewRepository).
- Save the answer BEFORE calling AI; AI failures return 503/502 with `answerSaved`.
- Validate all AI output with zod; never show an invalid report.
- Scores are computed server-side (`FeedbackReport.calculateSummary`).
- User-facing messages are in Hebrew.

## Commands
- `npm test` — server tests (PGlite in-memory Postgres, mock AI). Must pass before every PR.
- `npm run local` — full app on http://localhost:8888 without Netlify.
- `npm run build` — client build to `dist/`.
