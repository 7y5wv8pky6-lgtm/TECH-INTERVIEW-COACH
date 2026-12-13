// אימות משתמשים: גיבוב סיסמאות (scrypt) ואסימוני התחברות חתומים (בסגנון JWT).
// המפתח הסודי JWT_SECRET נשמר רק בשרת (משתני סביבה ב-Netlify).
import { scryptSync, randomBytes, timingSafeEqual, createHmac } from "node:crypto";
import { HttpError } from "./errors.js";

const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7; // שבוע

function secret() {
  const s = process.env.JWT_SECRET;
  if (s && s.length >= 16) return s;
  if (process.env.NETLIFY_DEV === "true" || process.env.NODE_ENV === "test") {
    return "dev-only-secret-change-me-in-netlify";
  }
  throw new HttpError(500, "CONFIG", "השרת לא הוגדר: חסר משתנה הסביבה JWT_SECRET.");
}

export function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export function verifyPassword(password, stored) {
  const [alg, saltHex, hashHex] = String(stored).split("$");
  if (alg !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(password, Buffer.from(saltHex, "hex"), expected.length);
  return timingSafeEqual(expected, actual);
}

const b64url = (buf) => Buffer.from(buf).toString("base64url");

export function createToken(userId) {
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const now = Math.floor(Date.now() / 1000);
  const payload = b64url(JSON.stringify({ sub: userId, iat: now, exp: now + TOKEN_TTL_SECONDS }));
  const sig = createHmac("sha256", secret()).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${sig}`;
}

/** מחזיר את מזהה המשתמש מתוך כותרת Authorization, או זורק 401. */
export function requireUserId(req) {
  const auth = req.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const parts = token.split(".");
  const unauthorized = new HttpError(401, "UNAUTHORIZED", "צריך להתחבר מחדש.");
  if (parts.length !== 3) throw unauthorized;
  const [header, payload, sig] = parts;
  const expected = createHmac("sha256", secret()).update(`${header}.${payload}`).digest();
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw unauthorized;
  let data;
  try {
    data = JSON.parse(Buffer.from(payload, "base64url").toString());
  } catch {
    throw unauthorized;
  }
  if (!data.sub || !data.exp || data.exp < Math.floor(Date.now() / 1000)) throw unauthorized;
  return data.sub;
}
