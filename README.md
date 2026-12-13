# Tech Interview Coach

מאמן ראיונות טכנולוגיים מבוסס בינה מלאכותית. **מתרגלים בביטחון. מגיעים מוכנים.**

הפרויקט בנוי לפי ה-PRD ולפי ארכיטקטורת הקורס: Frontend → Netlify Functions → Netlify DB.
הדפדפן אף פעם לא ניגש ישירות למסד הנתונים או ל-AI, ולכן כל המפתחות נשארים בצד השרת.

```
Frontend (React, בדפדפן)
      │  HTTPS + JSON  →  /api/*
      ▼
Netlify Functions (צד השרת: netlify/functions/api.mjs → server/)
      │                       │
      ▼                       ▼
Netlify DB (PostgreSQL)    OpenAI API (או מצב הדגמה)
```

## מבנה הקבצים

| תיקייה / קובץ | מה יש בה |
|---|---|
| `src/` | **צד הלקוח**: React, כולל 6 המסכים מה-PRD (פתיחה, פרופיל, הגדרת ראיון, חדר ראיון, דוח, היסטוריה) |
| `src/api.js` | כל הקריאות מהלקוח לשרת |
| `netlify/functions/api.mjs` | **נקודת הכניסה של צד השרת** (Netlify Function) |
| `server/app.js` | כל נקודות ה-API: הרשמה, פרופיל, ראיון, דוח והיסטוריה |
| `server/domain/models.js` | מחלקות ה-OOP מה-PRD: `User`, `UserProfile`, `InterviewSession`, `Question`, `Answer`, `FeedbackReport` |
| `server/InterviewRepository.js` | כל הגישה למסד הנתונים |
| `server/ai/AIInterviewService.js` | שילוב ה-AI: יצירת שאלות, שאלות המשך, ניתוח תשובות ודוח |
| `server/ai/mockProvider.js` | "מצב הדגמה": שאלות ומשוב לדוגמה, בלי מפתח AI |
| `server/schema.js` | טבלאות מסד הנתונים (נוצרות אוטומטית בבקשה הראשונה) |
| `tests/` | בדיקות T-01 עד T-10 מפרק 12 ב-PRD |
| `netlify.toml` | הגדרות בנייה וניתוב ל-Netlify |

## נקודות ה-API (צד השרת)

| פעולה | כתובת |
|---|---|
| הרשמה / התחברות | `POST /api/auth/register`, `POST /api/auth/login` |
| משתמש ופרופיל | `GET /api/me`, `PUT /api/me/profile`, `DELETE /api/me` |
| התחלת ראיון / היסטוריה | `POST /api/interviews`, `GET /api/interviews` |
| מצב ראיון | `GET /api/interviews/:id` |
| תשובה / דילוג / שאלה הבאה | `POST /api/interviews/:id/answer`, `/skip`, `/next` |
| סיום ודוח | `POST /api/interviews/:id/finish`, `GET /api/interviews/:id/report` |
| מחיקת ראיון | `DELETE /api/interviews/:id` |

## העלאה לאוויר (GitHub → Netlify)

1. **מעלים את הקוד ל-GitHub**: יוצרים repository חדש ומעלים אליו את כל הקבצים בתיקייה, חוץ מ-`node_modules` ו-`dist`.
2. **מחברים את Netlify ל-GitHub** (פעם אחת): ב-Netlify בוחרים *Add new project → Import an existing project → GitHub*, ואז את ה-repository. הגדרות הבנייה נקראות אוטומטית מ-`netlify.toml`.
3. **יוצרים מסד נתונים**: בלוח הבקרה של הפרויקט ב-Netlify מוסיפים Netlify DB (Neon), או מריצים בטרמינל `npx netlify db init`. הפעולה יוצרת לבד את משתנה הסביבה `NETLIFY_DATABASE_URL`. הטבלאות נוצרות אוטומטית בבקשה הראשונה.
4. **מגדירים משתני סביבה** ב-*Project configuration → Environment variables*:

   | משתנה | חובה? | הסבר |
   |---|---|---|
   | `JWT_SECRET` | כן | מחרוזת אקראית ארוכה (32 תווים ומעלה) לחתימת ההתחברות |
   | `OPENAI_API_KEY` | לא | בלעדיו המערכת עובדת ב"מצב הדגמה" |
   | `OPENAI_MODEL` | לא | ברירת מחדל: `gpt-4o-mini` |

   אסור לתת למשתנים האלה שם שמתחיל ב-`VITE_`, כי אז הם נחשפים בדפדפן.
5. **מפעילים פריסה מחדש** (*Deploys → Trigger deploy*). מעכשיו כל Merge ל-`main` עולה לאוויר אוטומטית.

בדיקה מהירה אחרי הפריסה: `https://<הכתובת-שלכם>.netlify.app/api/health` צריך להחזיר `{"ok":true,...}`.

## הרצה על המחשב

```bash
npm install
npm test          # מריץ את בדיקות T-01 עד T-10
npm run local     # האפליקציה המלאה ב-http://localhost:8888, עם מסד נתונים זמני בזיכרון
```

כדי להריץ מול Netlify DB האמיתי: `npm i -g netlify-cli`, `netlify link`, ואז `npm run dev`.

## עבודה עם Claude Code

ב-`CLAUDE.md` יש הסבר על הפרויקט בשביל Claude Code. תהליך העבודה: Claude Code כותב קוד ופותח PR, אתם בודקים ומאשרים Merge, ו-Netlify מעלה לאוויר.
**כל Merge הוא גרסה חיה**, ולכן כדאי לוודא ש-`npm test` עובר לפני שמאשרים.

## הערות

- המשוב נוצר בעזרת AI ונועד ללמידה בלבד. הוא לא מנבא החלטת גיוס.
- הציון המשוקלל מחושב בשרת לפי המחוון (40/25/25/10), ולא על ידי ה-AI.
- התשובה נשמרת במסד **לפני** שליחתה ל-AI, כך שנפילה של ה-AI או של הרשת לא מוחקת אותה.
