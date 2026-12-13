// חיבור למסד הנתונים.
// בייצור: Netlify Database (PostgreSQL מנוהל). החבילה @netlify/database מוצאת לבד
// את כתובת החיבור הנכונה (משתנה הסביבה NETLIFY_DB_URL ש-Netlify מזריק לפונקציות).
// הכתובת נשארת בשרת ולא נחשפת בדפדפן.
// בבדיקות אפשר להעביר כל אובייקט עם query(text, params) שמחזיר מערך שורות.
import { getDatabase } from "@netlify/database";
import { SCHEMA_SQL } from "./schema.js";

let cached = null;

export function getDb() {
  if (!cached) {
    const conn = getDatabase();
    cached = { query: async (text, params = []) => (await conn.pool.query(text, params)).rows };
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
