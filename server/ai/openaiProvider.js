// ספק AI אמיתי: OpenAI Chat Completions עם Structured Outputs (JSON Schema).
// ב-Netlify, ה-AI Gateway מזריק לפונקציות את OPENAI_API_KEY ואת OPENAI_BASE_URL לבד,
// כך שאין צורך במפתח משלכם. אם מגדירים מפתח OpenAI אישי, הבקשות הולכות ישירות ל-OpenAI.
// המפתח נשאר בשרת ולא מגיע לדפדפן.
import { AIUnavailableError, AIOutputError } from "../errors.js";

export class OpenAIProvider {
  constructor({ apiKey, model = "gpt-4o-mini", timeoutMs = 25000, baseUrl = process.env.OPENAI_BASE_URL } = {}) {
    this.name = "openai";
    this.apiKey = apiKey;
    this.baseUrl = (baseUrl || "https://api.openai.com/v1").replace(/\/+$/, "");
    this.model = model;
    this.timeoutMs = timeoutMs;
  }

  /** שולח הנחיה ומחזיר אובייקט JSON לפי הסכמה. */
  async complete({ system, user, schemaName, schema }) {
    let res;
    try {
      res = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.apiKey}` },
        signal: AbortSignal.timeout(this.timeoutMs),
        body: JSON.stringify({
          model: this.model,
          temperature: 0.4,
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
          response_format: {
            type: "json_schema",
            json_schema: { name: schemaName, strict: true, schema },
          },
        }),
      });
    } catch (err) {
      throw new AIUnavailableError(`OpenAI request failed: ${err.name}`);
    }
    if (!res.ok) {
      // לא רושמים בלוג את גוף הבקשה (יש בו תשובות משתמש) ולא את המפתח
      throw new AIUnavailableError(`OpenAI HTTP ${res.status}`);
    }
    const data = await res.json();
    const message = data?.choices?.[0]?.message;
    if (!message || message.refusal || !message.content) throw new AIOutputError("Empty or refused output");
    try {
      return JSON.parse(message.content);
    } catch {
      throw new AIOutputError("Output is not valid JSON");
    }
  }
}
