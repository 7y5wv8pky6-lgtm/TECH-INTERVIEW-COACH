// כל התקשורת עם צד השרת עוברת כאן (HTTPS + JSON).
// הדפדפן לא מחזיק שום מפתח של AI או של מסד הנתונים — רק את אסימון ההתחברות של המשתמש.
const TOKEN_KEY = "tic_token";

export const storage = {
  get(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key, value) {
    try { value == null ? localStorage.removeItem(key) : localStorage.setItem(key, value); } catch { /* מצב פרטי */ }
  },
};

export const getToken = () => storage.get(TOKEN_KEY);
export const setToken = (t) => storage.set(TOKEN_KEY, t);

export class ApiError extends Error {
  constructor(status, error) {
    super(error?.message || "שגיאה לא צפויה");
    this.status = status;
    this.code = error?.code;
    this.details = error || {};
  }
}

export async function api(path, { method = "GET", body } = {}) {
  const token = getToken();
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(body !== undefined && { "Content-Type": "application/json" }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, { code: "NETWORK", message: "אין חיבור לשרת. בדקו את החיבור לאינטרנט ונסו שוב." });
  }
  let data = null;
  try { data = await res.json(); } catch { /* תשובה ריקה */ }
  if (!res.ok) {
    if (res.status === 401 && token) {
      setToken(null);
      window.dispatchEvent(new Event("tic:logout"));
    }
    throw new ApiError(res.status, data?.error || { message: `שגיאת שרת (${res.status})` });
  }
  return data;
}
