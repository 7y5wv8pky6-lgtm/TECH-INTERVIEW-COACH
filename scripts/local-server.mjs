// הרצה מקומית מהירה בלי Netlify ובלי מסד נתונים בענן:
//   npm run local   →  http://localhost:8888
// משתמש ב-PostgreSQL בזיכרון (PGlite). הנתונים נמחקים כשסוגרים את השרת.
// אם מוגדר OPENAI_API_KEY בסביבה, ה-AI האמיתי יופעל; אחרת מצב הדגמה.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { createApp } from "../server/app.js";
import { AIInterviewService } from "../server/ai/AIInterviewService.js";

process.env.NETLIFY_DEV ??= "true"; // מאפשר סוד פיתוח ל-JWT כשלא הוגדר

const pg = new PGlite();
const db = { query: async (text, params = []) => (await pg.query(text, params)).rows };
const app = createApp({ db, ai: AIInterviewService.fromEnv() });

const DIST = new URL("../dist/", import.meta.url).pathname;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
const PORT = Number(process.env.PORT) || 8888;

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (url.pathname.startsWith("/api/")) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const response = await app(new Request(url, { method: req.method, headers: req.headers, body }));
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
    return;
  }
  const file = normalize(join(DIST, url.pathname)).startsWith(DIST) ? join(DIST, url.pathname) : DIST;
  try {
    const data = await readFile(file);
    res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(200, { "Content-Type": TYPES[".html"] });
    res.end(await readFile(join(DIST, "index.html"))); // ניתוב SPA
  }
}).listen(PORT, () => {
  console.log(`Tech Interview Coach: http://localhost:${PORT}  (AI: ${process.env.OPENAI_API_KEY ? "OpenAI" : "מצב הדגמה"})`);
});
