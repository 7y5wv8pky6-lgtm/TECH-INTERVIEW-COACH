// חיבור למסד הנתונים.
// בייצור: Netlify DB (PostgreSQL של Neon). כתובת החיבור מגיעה ממשתנה הסביבה
// NETLIFY_DATABASE_URL, ש-Netlify מגדיר לבד. היא נשארת בשרת ולא נחשפת בדפדפן.
// בבדיקות אפשר להעביר כל אובייקט עם query(text, params) שמחזיר מערך שורות.
import { neon } from "@netlify/neon";
import { SCHEMA_SQL } from "./schema.js";

let cached = null;

export function getDb() {
  if (!cached) {
    const sql = neon(); // קורא את NETLIFY_DATABASE_URL
    cached = { query: (text, params = []) => sql.query(text, params) };
  }
  return cached;
}

const schemaReady = new WeakMap();

/** יוצר את הטבלאות פעם אחת לכל חיבור (בטוח להרצה חוזרת). */
export async function ensureSchema(db) {
  if (!schemaReady.has(db)) {
    const run = (async () => {
      const statements = SCHEMA_SQL.split(";")
        .map((s) => s.replace(/--.*$/gm, "").trim())
        .filter(Boolean);
      for (const stmt of statements) await db.query(stmt);
    })();
    schemaReady.set(db, run);
    run.catch(() => schemaReady.delete(db));
  }
  return schemaReady.get(db);
}
