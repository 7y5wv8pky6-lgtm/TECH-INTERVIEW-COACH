// Netlify Function: נקודת הכניסה של צד השרת.
// כל בקשה ל-/api/* מגיעה לכאן (דרך כלל הניתוב ב-netlify.toml). הפונקציה ניגשת ל-Netlify DB ולשירות ה-AI;
// הדפדפן אף פעם לא ניגש אליהם ישירות, ולכן המפתחות נשארים בשרת.
import { createApp } from "../../server/app.js";
import { getDb } from "../../server/db.js";
import { AIInterviewService } from "../../server/ai/AIInterviewService.js";

let app;

export default async (req) => {
  app ??= createApp({ db: getDb(), ai: AIInterviewService.fromEnv() });
  return app(req);
};
