// שגיאות עם קוד HTTP והודעה בעברית שאפשר להציג למשתמש.
export class HttpError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

/** שירות ה-AI לא זמין (רשת, מפתח, מגבלת שימוש). */
export class AIUnavailableError extends Error {}

/** ה-AI החזיר פלט שלא עומד במבנה הנדרש. לא מציגים אותו. */
export class AIOutputError extends Error {}
