// תוויות בעברית לערכים שהשרת מקבל (server/domain/constants.js)
export const ROLES = {
  backend: "Backend Developer",
  frontend: "Frontend Developer",
  fullstack: "Full Stack Developer",
  data: "Data Engineer / Analyst",
  qa: "QA / Automation",
  devops: "DevOps",
};
export const LEVELS = { "0-2": "0–2 שנים", "2-5": "2–5 שנים", "5+": "5+ שנים" };
export const LANGUAGES = { he: "עברית", en: "English" };
export const TOPICS = {
  oop: "תכנות מונחה עצמים (OOP)",
  data_structures: "מבני נתונים",
  algorithms: "אלגוריתמים",
  databases: "מסדי נתונים",
  web: "Web ו-HTTP",
  javascript: "JavaScript",
  python: "Python",
  react: "React",
  system_design: "תכנון מערכות",
};
export const DIFFICULTIES = { easy: "קל", medium: "בינוני", hard: "מאתגר" };
export const DURATIONS = { 10: "10 דקות · 3 שאלות", 20: "20 דקות · 5 שאלות", 30: "30 דקות · 7 שאלות" };
export const DIMENSIONS = {
  correctness: { label: "נכונות מקצועית", weight: "40%" },
  communication: { label: "הסבר ותקשורת", weight: "25%" },
  problemSolving: { label: "חשיבה ופתרון בעיות", weight: "25%" },
  completeness: { label: "שלמות התשובה", weight: "10%" },
};
export const STATUS = { active: "בתהליך", completed: "הושלם", incomplete: "לא הושלם" };
