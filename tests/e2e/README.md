# Browser E2E (Playwright, Python)

End-to-end checks used during development, run against `netlify dev` with the **mock AI**.

```bash
pip install playwright && python -m playwright install chromium
# .env: DATABASE_URL=<a fresh LOCAL database>, JWT_SECRET=..., APP_ORIGIN=http://localhost:8888, AI_PROVIDER=mock
npm run db:migrate && npm run dev        # in another terminal
python tests/e2e/auth_flow.py            # T-01, T-02, T-03 (UI), profile persistence
python tests/e2e/interview_flow_he.py    # interview room, clarification, follow-up, skip, drafts, report, T-08
python tests/e2e/ai_unavailable.py       # run after interview_flow_he.py (reuses its user)
python tests/e2e/english_history_account.py  # English UI, history & chart, delete interview, delete account
```
Each script registers fixed emails, so run them on an empty database (or truncate `app.users` between runs).
Never point them at the production database.
