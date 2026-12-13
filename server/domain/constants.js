// ערכים מותרים. אותם מזהים משמשים גם בצד הלקוח (src/constants.js).
export const ROLES = ["backend", "frontend", "fullstack", "data", "qa", "devops"];
export const EXPERIENCE_LEVELS = ["0-2", "2-5", "5+"];
export const LANGUAGES = ["he", "en"];
export const TOPICS = [
  "oop",
  "data_structures",
  "algorithms",
  "databases",
  "web",
  "javascript",
  "python",
  "react",
  "system_design",
];
export const DIFFICULTIES = ["easy", "medium", "hard"];

// משך ראיון בדקות → מספר שאלות ראשיות מקסימלי (לא כולל שאלות המשך)
export const DURATIONS = { 10: 3, 20: 5, 30: 7 };

export const MAX_ANSWER_LENGTH = 5000;
export const MAX_ATTEMPTS_PER_QUESTION = 2;

// מחוון הערכה (PRD 10.1). המשקלים הם הנחת תכנון ראשונית.
export const RUBRIC = {
  correctness: 0.4,
  communication: 0.25,
  problemSolving: 0.25,
  completeness: 0.1,
};
