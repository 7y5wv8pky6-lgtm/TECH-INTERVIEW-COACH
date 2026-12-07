# Tech Interview Coach

מאמן ראיונות טכנולוגיים מבוסס AI. כללי הארכיטקטורה המחייבים נמצאים ב-[`CLAUDE.md`](./CLAUDE.md).

**סטטוס:** גרסה 1.0 של ה-MVP. כל הדרישות FR-01 עד FR-10 מומשו:
הרשמה, פרופיל, ראיון עם AI ושאלות המשך, דוח משוב, היסטוריה ומדדי התקדמות, מחיקת ראיון וחשבון, וממשק בעברית ובאנגלית.

## דרישות
- Node.js 20 ומעלה (ל-`npm run db:migrate` נדרש Node 22, או טעינה ידנית של `DATABASE_URL`)
- Netlify CLI: `npm i -g netlify-cli`
- פרויקט Supabase

## חיבור ל-Supabase (פעם אחת)
1. ב-Supabase פותחים את הפרויקט, לוחצים **Connect** ובוחרים **Transaction pooler**. מעתיקים את ה-URI (פורט 6543) ומחליפים בו את `[YOUR-PASSWORD]` בסיסמת מסד הנתונים.
2. יוצרים קובץ `.env` מ-`.env.example` וממלאים בו את `DATABASE_URL`.
3. יוצרים את הטבלאות:
   ```bash
   npm run db:status    # מציג אילו migrations עוד לא הורצו
   npm run db:migrate   # יוצר את הסכמה app ואת הטבלאות
   ```
4. מגדירים `JWT_SECRET` ב-`.env` (מחרוזת אקראית באורך 32 תווים לפחות: `openssl rand -hex 32`).
5. **AI:** ב-Netlify מגדירים את `OPENAI_API_KEY`. את `OPENAI_MODEL` אפשר להשאיר ריק, וברירת המחדל היא `gpt-4o-mini`.
   בפיתוח מקומי בלי מפתח אפשר להגדיר `AI_PROVIDER=mock` ב-`.env`. זה מפעיל AI מדומה עם פלט דוגמה, ועובד רק על localhost.
6. ב-Netlify מגדירים גם את `DATABASE_URL`, `JWT_SECRET` ו-`APP_ORIGIN` (כתובת האתר, למשל `https://your-site.netlify.app`) תחת Site configuration → Environment variables. מומלץ להשתמש ב-`JWT_SECRET` שונה בכל סביבה.

אחרי זה `npm run dev` ופותחים http://localhost:8888. בדף צריך להופיע "חיבור למסד הנתונים: תקין".

> אפשר גם להריץ את `db/migrations/0001_init.sql` ידנית ב-SQL Editor של Supabase. במקרה כזה `db:migrate` לא יידע שהקובץ כבר הורץ, ולכן כדאי לבחור דרך אחת ולהישאר איתה.

## הרצה מקומית
```bash
npm install
cp .env.example .env
npm run dev               # netlify dev → http://localhost:8888
```

## פקודות
| פקודה | מה היא עושה |
|-------|-------------|
| `npm run dev` | שרת פיתוח מלא (לקוח + Functions) |
| `npm run db:migrate` | הרצת migrations חדשים על `DATABASE_URL` |
| `npm run db:status` | הצגת migrations שעוד לא הורצו |
| `npm run check` | בדיקת ארכיטקטורה + בדיקת טיפוסים + טסטים |
| `npm run check:arch` | אכיפת כללי CLAUDE.md (רץ גם לפני כל build) |
| `npm run build` | בדיקת ארכיטקטורה ואז build של הלקוח אל `frontend/dist` |
| `npm test` | Vitest. מעלה PostgreSQL 17 מקומי זמני ולא נוגע ב-Supabase |

## מבנה
```
frontend/                          React + Vite (צד לקוח בלבד, פונה רק ל-/api/*)
netlify/functions/                 Backend: endpoint לכל קובץ
  _lib/env.ts                      המקום היחיד שקורא משתני סביבה
  _lib/db.ts                       החיבור היחיד למסד הנתונים
  _lib/repositories/               UserRepository, InterviewRepository
shared/                            טיפוסים וקבועים משותפים (ללא סודות)
db/migrations/                     SQL ממוספר
scripts/                           check-architecture.mjs, migrate.mjs
tests/                             Vitest (יחידה + אינטגרציה מול Postgres אמיתי), ‏tests/e2e: בדיקות דפדפן
docs/                              PRD, One-Pager, decisions.md
```

## API (שלב 3)
| נתיב | שיטה | תיאור |
|------|------|-------|
| `/api/auth/register` | POST | הרשמה. מחזיר 201 ו-cookie. דוא״ל קיים מחזיר 409 |
| `/api/auth/login` | POST | התחברות. פרטים שגויים מחזירים 401 עם הודעה כללית |
| `/api/auth/logout` | POST | התנתקות. מוחק את ה-cookie |
| `/api/me` | GET | המשתמש המחובר והפרופיל שלו, או 401 |
| `/api/me` | DELETE | מחיקת החשבון וכל הנתונים לצמיתות (`{password}`) |
| `/api/profile` | GET / PUT | קריאה ושמירה של הפרופיל. מחזיר גם `profileComplete` |
| `/api/interviews` | GET / POST | רשימת ראיונות / התחלת ראיון (`{durationMinutes, difficulty}`). פרופיל חסר מחזיר 409 |
| `/api/interviews/:id` | GET | מצב הראיון: השאלה הנוכחית, התקדמות ו-`next` |
| `/api/interviews/:id` | DELETE | מחיקת ראיון וכל מה ששייך לו |
| `/api/interviews/:id/answer` | POST | שמירת תשובה ואז ניתוח AI. תשובה ריקה מחזירה 400 |
| `/api/interviews/:id/skip` | POST | דילוג על השאלה הנוכחית |
| `/api/interviews/:id/next` | POST | שאלה הבאה, או ניסיון חוזר לניתוח שנכשל |
| `/api/interviews/:id/finish` | POST | סיום הראיון והפקת דוח |
| `/api/interviews/:id/report` | GET / POST | הדוח (404 כל עוד אין דוח תקין) / הפקה מחדש |
| `/api/health` | GET | מצב המערכת (וגם בדף `/status`) |

### איך עובד ראיון
השרת מנהל את מצב הראיון ומחזיר בכל תשובה את `next`, כלומר מה הלקוח צריך לעשות עכשיו.
כל בקשה מבצעת לכל היותר קריאת AI אחת, ולכן היא נכנסת במגבלת הזמן של Netlify (כ-10 שניות).
תשובה נשמרת **לפני** הניתוח. אם ה-AI נכשל, התשובה נשארת שמורה, והלקוח מציג "ניסיון חוזר".
הציון הכולל מחושב בשרת לפי המחוון: נכונות 40%, תקשורת 25%, חשיבה 25%, שלמות 10%.

## שפות
- הממשק זמין בעברית (RTL) ובאנגלית (LTR). מחליפים שפה בכפתור בסרגל העליון, והבחירה נשמרת במכשיר.
- **שפת הראיון** נבחרת בפרופיל ונפרדת משפת הממשק. היא קובעת באיזו שפה ה-AI כותב את השאלות והמשוב.
- הודעות השגיאה מהשרת מגיעות בשפת הממשק (לפי `Accept-Language`).

## מסד הנתונים
טבלאות בסכמה `app`: `users`, `user_profiles`, `interview_sessions`, `questions`, `answers`,
`answer_analyses`, `feedback_reports`, `schema_migrations`.

- **מחיקה:** מחיקת משתמש או ראיון מוחקת את כל הנתונים התלויים בו (ON DELETE CASCADE).
- **תשובות ריקות:** חסומות גם בקוד וגם ב-CHECK constraint במסד הנתונים.
- **דוח משוב:** לכל ראיון יש לכל היותר דוח אחד.

## אבטחה – איך הכללים נאכפים
- `scripts/check-architecture.mjs` מכשיל את ה-build אם: ב-Frontend יש SDK של AI או דרייבר DB, הלקוח קורא לכתובת חיצונית, יש קריאה ל-`process.env` מחוץ ל-`_lib/env.ts`, או שסוד מוגדר עם קידומת `VITE_`.
- ב-build של production מוזרק CSP עם `connect-src 'self'`, כך שהדפדפן עצמו חוסם כל קריאה שלא יוצאת לאותו origin.
- **Supabase:** הטבלאות בסכמה פרטית, עם RLS ובלי policies, וההרשאות של anon/authenticated נשללות. גם אם מפתח anon ידלוף, אי אפשר לקרוא בעזרתו אף טבלה.
- **בידוד בין משתמשים:** כל מתודה ב-Repository מסננת לפי `userId`. יש טסט שמוודא שמשתמש אחד לא יכול לקרוא, לשנות או למחוק נתונים של משתמש אחר.
- **Health:** מחזיר רק "מוגדר" או "לא מוגדר", ו-ok או error לחיבור. לא מחזיר ערכים ולא פרטי שגיאה.

## פריסה ל-Netlify
מחברים את הריפו ל-Netlify. ההגדרות נקראות מ-`netlify.toml`. משתני סביבה מגדירים תחת
Site configuration → Environment variables, לפי הרשימה ב-`.env.example`.
