// ספק "מצב הדגמה": עובד בלי מפתח AI, עם מאגר שאלות קבוע וניתוח פשוט לפי מילות מפתח.
// מאפשר לפתח, לבדוק ולהציג את המערכת לפני שמחברים OpenAI. המשוב כאן הוא לדוגמה בלבד.

const BANK = {
  oop: [
    { he: "מה ההבדל בין מחלקה (Class) לאובייקט? תנו דוגמה.", en: "What is the difference between a class and an object? Give an example.", k: ["מחלקה", "אובייקט", "מופע", "class", "object", "instance"] },
    { he: "הסבירו מהו פולימורפיזם ומתי הוא שימושי.", en: "Explain polymorphism and when it is useful.", k: ["ירושה", "ממשק", "override", "interface", "inheritance", "דריסה"] },
    { he: "מה ההבדל בין ירושה להרכבה (Composition), ומתי תעדיפו כל אחת?", en: "Inheritance vs. composition: when would you prefer each?", k: ["ירושה", "הרכבה", "has-a", "is-a", "composition", "inheritance"] },
  ],
  data_structures: [
    { he: "מה ההבדל בין מערך לרשימה מקושרת מבחינת זמני גישה והכנסה?", en: "Compare arrays and linked lists in access and insertion time.", k: ["O(1)", "O(n)", "אינדקס", "index", "pointer", "מצביע"] },
    { he: "איך עובדת טבלת גיבוב (Hash Table), ומה קורה בהתנגשות?", en: "How does a hash table work, and what happens on a collision?", k: ["hash", "גיבוב", "התנגשות", "collision", "chaining", "bucket"] },
    { he: "מתי תשתמשו במחסנית (Stack) ומתי בתור (Queue)?", en: "When would you use a stack vs. a queue?", k: ["LIFO", "FIFO", "stack", "queue", "מחסנית", "תור"] },
  ],
  algorithms: [
    { he: "הסבירו חיפוש בינארי ומה סיבוכיות הזמן שלו.", en: "Explain binary search and its time complexity.", k: ["log", "ממוין", "sorted", "אמצע", "middle"] },
    { he: "מה ההבדל בין BFS ל-DFS? תנו מקרה שימוש לכל אחד.", en: "BFS vs. DFS: give a use case for each.", k: ["תור", "מחסנית", "queue", "stack", "רוחב", "עומק", "shortest"] },
    { he: "מהו תכנות דינמי? תנו דוגמה לבעיה שנפתרת כך.", en: "What is dynamic programming? Give an example problem.", k: ["memo", "תת-בעיות", "subproblem", "fibonacci", "פיבונאצ'י", "טבלה"] },
  ],
  databases: [
    { he: "מה זה אינדקס במסד נתונים, ומה המחיר שלו?", en: "What is a database index, and what does it cost?", k: ["index", "אינדקס", "חיפוש", "כתיבה", "write", "B-tree"] },
    { he: "הסבירו מה זה JOIN ותנו דוגמה בין שתי טבלאות.", en: "Explain a JOIN with an example between two tables.", k: ["JOIN", "foreign", "מפתח זר", "INNER", "LEFT"] },
    { he: "מה המשמעות של ACID בטרנזקציות?", en: "What does ACID mean for transactions?", k: ["atomic", "consistency", "isolation", "durability", "אטומי"] },
  ],
  web: [
    { he: "מה קורה מהרגע שמקלידים כתובת בדפדפן ועד שהדף מוצג?", en: "What happens from typing a URL until the page renders?", k: ["DNS", "TCP", "HTTP", "TLS", "render", "שרת"] },
    { he: "מה ההבדל בין GET ל-POST?", en: "What is the difference between GET and POST?", k: ["body", "idempotent", "query", "גוף", "cache"] },
    { he: "מה זה CORS ולמה הוא קיים?", en: "What is CORS and why does it exist?", k: ["origin", "מקור", "header", "דפדפן", "browser"] },
  ],
  javascript: [
    { he: "מה ההבדל בין var, let ו-const?", en: "What is the difference between var, let and const?", k: ["scope", "hoisting", "block", "טווח"] },
    { he: "הסבירו Promise ו-async/await.", en: "Explain Promises and async/await.", k: ["אסינכרוני", "asynchronous", "then", "await", "event loop"] },
    { he: "מה זה closure? תנו דוגמה.", en: "What is a closure? Give an example.", k: ["function", "פונקציה", "scope", "משתנה", "variable"] },
  ],
  python: [
    { he: "מה ההבדל בין list ל-tuple בפייתון?", en: "What is the difference between a list and a tuple in Python?", k: ["mutable", "immutable", "ניתן לשינוי", "hash"] },
    { he: "מה זה decorator ומתי משתמשים בו?", en: "What is a decorator and when do you use one?", k: ["function", "פונקציה", "wrapper", "@"] },
    { he: "הסבירו מה זה generator ו-yield.", en: "Explain generators and yield.", k: ["yield", "lazy", "iterator", "זיכרון", "memory"] },
  ],
  react: [
    { he: "מה ההבדל בין props ל-state?", en: "What is the difference between props and state?", k: ["props", "state", "הורה", "parent", "render"] },
    { he: "מתי משתמשים ב-useEffect ומה תפקיד מערך התלויות?", en: "When do you use useEffect, and what is the dependency array for?", k: ["side effect", "תופעת לוואי", "dependencies", "תלויות", "cleanup"] },
    { he: "למה צריך key ברשימות ב-React?", en: "Why do React lists need a key?", k: ["key", "reconciliation", "ייחודי", "unique", "render"] },
  ],
  system_design: [
    { he: "איך הייתם מתכננים שירות לקיצור קישורים?", en: "How would you design a URL shortener?", k: ["hash", "database", "cache", "מסד", "scale", "redirect"] },
    { he: "מה זה Load Balancer ולמה צריך אותו?", en: "What is a load balancer and why do you need one?", k: ["שרתים", "servers", "traffic", "עומס", "availability"] },
    { he: "מתי כדאי להשתמש ב-Cache ומה הסיכונים?", en: "When should you use a cache, and what are the risks?", k: ["stale", "invalidation", "TTL", "redis", "מהירות"] },
  ],
};

const FOLLOW_UP = {
  he: "אפשר להרחיב ולתת דוגמה מעשית מקוד או מפרויקט שעבדתם עליו?",
  en: "Could you expand and give a practical example from code or a project you worked on?",
};

const T = {
  he: {
    goal: "הבנת המושג והיכולת להסביר אותו בבהירות",
    clear: "התשובה מנוסחת ומובנת",
    terms: "שימוש במונחים מקצועיים נכונים",
    detail: "כדאי להוסיף פירוט ודוגמה",
    termsMissing: "חסרים מונחי מפתח שמראים הבנה מעמיקה",
    rationale: "(מצב הדגמה) ההערכה מבוססת על אורך התשובה ומילות מפתח בלבד, ולא על ניתוח AI.",
    summary: "(מצב הדגמה) זהו דוח לדוגמה. לחיבור משוב אמיתי יש להגדיר OPENAI_API_KEY.",
    rec: "תרגלו הסבר בקול של כל מושג בתוך 2 דקות, עם דוגמה אחת",
    rec2: "חזרו על הנושאים עם הציון הנמוך ביותר ונסו ראיון חוזר",
    gap: "עומק הסבר ודוגמאות מעשיות",
    strength: "השלמת סימולציה מלאה",
  },
  en: {
    goal: "Understanding the concept and explaining it clearly",
    clear: "The answer is clear and readable",
    terms: "Uses correct professional terminology",
    detail: "Add more detail and an example",
    termsMissing: "Missing key terms that show deeper understanding",
    rationale: "(Demo mode) Scored by answer length and keywords only, not by AI analysis.",
    summary: "(Demo mode) This is a sample report. Set OPENAI_API_KEY for real feedback.",
    rec: "Practice explaining each concept out loud in 2 minutes with one example",
    rec2: "Review your lowest-scoring topics and retry an interview",
    gap: "Depth of explanation and practical examples",
    strength: "Completed a full simulation",
  },
};

const clamp = (n) => Math.max(0, Math.min(10, Math.round(n)));

export class MockProvider {
  constructor() {
    this.name = "mock";
  }

  async complete({ schemaName, context }) {
    const lang = context.language === "en" ? "en" : "he";
    const t = T[lang];

    if (schemaName === "question") {
      const topic = context.topic in BANK ? context.topic : "oop";
      const asked = new Set(context.previousPrompts || []);
      const options = BANK[topic].filter((q) => !asked.has(q[lang]));
      const pick = options[0] ?? BANK[topic][context.index % BANK[topic].length];
      return { prompt: pick[lang], topic, difficulty: context.difficulty, evaluationGoal: t.goal };
    }

    if (schemaName === "analysis") {
      const text = context.answer.toLowerCase();
      const words = text.split(/\s+/).filter(Boolean).length;
      const entry = Object.values(BANK).flat().find((q) => q.he === context.question || q.en === context.question);
      const keywords = entry?.k ?? [];
      const hits = keywords.filter((k) => text.includes(k.toLowerCase())).length;
      const hasLetters = /[a-zא-ת]/i.test(text);
      const needsClarification = words < 3;
      const correctness = clamp(3 + hits * 2 + (words > 25 ? 2 : 0));
      return {
        isRelevant: hasLetters,
        needsClarification,
        scores: {
          correctness,
          communication: clamp(4 + Math.min(words, 60) / 12),
          problemSolving: clamp(3 + hits + (words > 40 ? 2 : 0)),
          completeness: clamp(2 + Math.min(words, 80) / 10),
        },
        rationale: t.rationale,
        strengths: [words >= 10 ? t.clear : null, hits > 0 ? t.terms : null].filter(Boolean),
        improvement: [words < 25 ? t.detail : null, hits === 0 ? t.termsMissing : null].filter(Boolean),
        nextStep: correctness < 6 && !context.isFollowUp ? "follow_up" : "next_question",
        followUpQuestion: correctness < 6 && !context.isFollowUp ? FOLLOW_UP[lang] : null,
      };
    }

    if (schemaName === "report") {
      const strengths = [...new Set(context.analyses.flatMap((a) => a.strengths))].slice(0, 4);
      const gaps = [...new Set(context.analyses.flatMap((a) => a.improvement))].slice(0, 4);
      return {
        summary: t.summary,
        strengths: strengths.length ? strengths : [t.strength],
        gaps: gaps.length ? gaps : [t.gap],
        recommendations: [t.rec, t.rec2],
      };
    }
    throw new Error(`Unknown schema ${schemaName}`);
  }
}
