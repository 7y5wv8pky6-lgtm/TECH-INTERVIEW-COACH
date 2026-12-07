/** Small formatting helpers and the local draft store (labels themselves live in i18n/strings.ts). */

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Draft answers survive refreshes and connection drops (PRD §3.2). Storage may be unavailable. */
export const drafts = {
  key: (questionId: string) => `tic:draft:${questionId}`,
  load(questionId: string): string {
    try {
      return localStorage.getItem(this.key(questionId)) ?? "";
    } catch {
      return "";
    }
  },
  save(questionId: string, text: string): boolean {
    try {
      if (text) localStorage.setItem(this.key(questionId), text);
      else localStorage.removeItem(this.key(questionId));
      return true;
    } catch {
      return false;
    }
  },
  clear(questionId: string) {
    try {
      localStorage.removeItem(this.key(questionId));
    } catch {
      /* ignore */
    }
  },
};
