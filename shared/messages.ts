/**
 * Messages that cross the client/server boundary: validation messages (from shared/schemas.ts) and
 * API error messages. Schemas and the server use stable KEYS; each side translates them:
 *   - the server, by the request's Accept-Language (so API responses arrive in the UI language);
 *   - the client, for its own pre-submit validation.
 * UI-only strings live in frontend/src/i18n.
 */
import { LIMITS } from "./domain";

export const UI_LANGUAGES = ["he", "en"] as const;
export type UiLang = (typeof UI_LANGUAGES)[number];

const PASSWORD_MIN = 8;

const he = {
  // validation
  "v.name.required": "נא להזין שם",
  "v.name.tooLong": "השם ארוך מדי",
  "v.email.required": "נא להזין כתובת דוא״ל",
  "v.email.invalid": "כתובת דוא״ל לא תקינה",
  "v.email.tooLong": "כתובת הדוא״ל ארוכה מדי",
  "v.email.taken": "כבר קיים חשבון עם כתובת הדוא״ל הזו",
  "v.password.required": "נא להזין סיסמה",
  "v.password.min": `הסיסמה חייבת להכיל לפחות ${PASSWORD_MIN} תווים`,
  "v.password.max": "הסיסמה ארוכה מדי",
  "v.password.letter": "הסיסמה חייבת להכיל לפחות אות אחת",
  "v.password.digit": "הסיסמה חייבת להכיל לפחות ספרה אחת",
  "v.password.wrong": "הסיסמה שגויה",
  "v.targetRole.required": "נא לבחור תפקיד יעד",
  "v.targetRole.tooLong": "שם התפקיד ארוך מדי",
  "v.experience.required": "נא לבחור רמת ניסיון",
  "v.language.required": "נא לבחור שפה",
  "v.topics.min": "נא לבחור לפחות נושא אחד",
  "v.topics.max": `ניתן לבחור עד ${LIMITS.topicsMax} נושאים`,
  "v.topic.tooLong": "שם נושא ארוך מדי",
  "v.duration.required": "נא לבחור משך ראיון",
  "v.difficulty.required": "נא לבחור רמת קושי",
  "v.questionId.invalid": "מזהה שאלה לא תקין",
  "v.answer.required": "נא לכתוב תשובה או לדלג על השאלה",
  "v.answer.tooLong": `התשובה ארוכה מדי (עד ${LIMITS.answerMax.toLocaleString("he-IL")} תווים)`,
  "v.invalid": "ערך לא תקין",
  // API errors
  "e.invalidData": "נתונים לא תקינים",
  "e.invalidJson": "גוף הבקשה אינו JSON תקין",
  "e.tooLarge": "הבקשה גדולה מדי",
  "e.contentType": "יש לשלוח JSON",
  "e.method": "פעולה לא נתמכת",
  "e.origin": "בקשה ממקור לא מורשה נחסמה",
  "e.notFound": "לא נמצא",
  "e.authRequired": "נדרשת התחברות",
  "e.invalidLogin": "דוא״ל או סיסמה שגויים",
  "e.emailTaken": "כבר קיים חשבון עם כתובת הדוא״ל הזו",
  "e.sessionEnded": "הראיון כבר הסתיים",
  "e.profileIncomplete": "כדי להתחיל ראיון צריך להשלים את שדות החובה בפרופיל",
  "e.questionNotCurrent": "השאלה הזו כבר טופלה. מרעננים את מצב הראיון…",
  "e.nothingToReport": "אין תשובות שנותחו, ולכן לא ניתן להפיק דוח",
  "e.aiUnavailable": "שירות ה-AI אינו זמין כרגע. כל מה שכבר נשמר נשאר שמור, ואפשר לנסות שוב בעוד רגע.",
  "e.aiInvalid": "התקבלה תשובה לא תקינה משירות ה-AI והיא נדחתה. כל מה שכבר נשמר נשאר שמור, ואפשר לנסות שוב.",
  "e.server": "אירעה שגיאה בשרת. נסו שוב.",
  "e.network": "אין חיבור לשרת. בדקו את החיבור ונסו שוב.",
  "e.badResponse": "התקבלה תשובה לא תקינה מהשרת.",
} as const;

export type MessageKey = keyof typeof he;

const en: Record<MessageKey, string> = {
  "v.name.required": "Please enter your name",
  "v.name.tooLong": "Name is too long",
  "v.email.required": "Please enter your email",
  "v.email.invalid": "Invalid email address",
  "v.email.tooLong": "Email is too long",
  "v.email.taken": "An account with this email already exists",
  "v.password.required": "Please enter a password",
  "v.password.min": `Password must be at least ${PASSWORD_MIN} characters`,
  "v.password.max": "Password is too long",
  "v.password.letter": "Password must contain at least one letter",
  "v.password.digit": "Password must contain at least one digit",
  "v.password.wrong": "Incorrect password",
  "v.targetRole.required": "Please choose a target role",
  "v.targetRole.tooLong": "Role name is too long",
  "v.experience.required": "Please choose your experience level",
  "v.language.required": "Please choose a language",
  "v.topics.min": "Please choose at least one topic",
  "v.topics.max": `You can choose up to ${LIMITS.topicsMax} topics`,
  "v.topic.tooLong": "Topic name is too long",
  "v.duration.required": "Please choose a duration",
  "v.difficulty.required": "Please choose a difficulty",
  "v.questionId.invalid": "Invalid question id",
  "v.answer.required": "Please write an answer or skip the question",
  "v.answer.tooLong": `Answer is too long (max ${LIMITS.answerMax.toLocaleString("en-US")} characters)`,
  "v.invalid": "Invalid value",
  "e.invalidData": "Invalid data",
  "e.invalidJson": "Request body is not valid JSON",
  "e.tooLarge": "Request is too large",
  "e.contentType": "Please send JSON",
  "e.method": "Method not supported",
  "e.origin": "Cross-origin request rejected",
  "e.notFound": "Not found",
  "e.authRequired": "Please sign in",
  "e.invalidLogin": "Incorrect email or password",
  "e.emailTaken": "An account with this email already exists",
  "e.sessionEnded": "This interview has already ended",
  "e.profileIncomplete": "Complete the required profile fields to start an interview",
  "e.questionNotCurrent": "This question was already handled. Refreshing the interview…",
  "e.nothingToReport": "No analysed answers, so a report can't be created",
  "e.aiUnavailable": "The AI service is unavailable right now. Everything already saved stays saved. Please try again in a moment.",
  "e.aiInvalid": "The AI service returned an invalid response, which was rejected. Everything already saved stays saved. Please try again.",
  "e.server": "Something went wrong on the server. Please try again.",
  "e.network": "Can't reach the server. Check your connection and try again.",
  "e.badResponse": "The server sent an invalid response.",
};

export const MESSAGES: Record<UiLang, Record<MessageKey, string>> = { he, en };

export function isMessageKey(key: string): key is MessageKey {
  return key in he;
}

/** Translates a key; unknown keys are returned unchanged. */
export function message(lang: UiLang, key: string): string {
  return isMessageKey(key) ? MESSAGES[lang][key] : key;
}

/** Picks the UI language from an Accept-Language header (default Hebrew). */
export function langFromHeader(header: string | null | undefined): UiLang {
  return header?.trim().toLowerCase().startsWith("en") ? "en" : "he";
}
