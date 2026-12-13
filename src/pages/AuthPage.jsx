// הרשמה / התחברות
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth.jsx";

export default function AuthPage({ mode }) {
  const isRegister = mode === "register";
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const update = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (isRegister && form.password.length < 8) return setError("הסיסמה צריכה להכיל לפחות 8 תווים.");
    setBusy(true);
    try {
      const body = isRegister ? form : { email: form.email, password: form.password };
      const me = await login(isRegister ? "/auth/register" : "/auth/login", body);
      // משתמש בלי פרופיל עובר קודם לפרופיל
      navigate(!me.profile ? "/profile" : location.state?.from || "/setup", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="narrow">
      <form className="card form" onSubmit={submit} noValidate>
        <h1>{isRegister ? "יצירת חשבון" : "התחברות"}</h1>
        {isRegister && (
          <label>
            שם
            <input value={form.name} onChange={update("name")} autoComplete="name" required minLength={2} />
          </label>
        )}
        <label>
          דוא״ל
          <input type="email" dir="ltr" value={form.email} onChange={update("email")} autoComplete="email" required />
        </label>
        <label>
          סיסמה
          <input
            type="password" dir="ltr" value={form.password} onChange={update("password")} required
            autoComplete={isRegister ? "new-password" : "current-password"}
          />
          {isRegister && <small className="muted">לפחות 8 תווים</small>}
        </label>
        {error && <p className="alert error" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>
          {busy ? "רגע..." : isRegister ? "הרשמה" : "התחברות"}
        </button>
        <p className="muted center">
          {isRegister ? <>כבר יש לך חשבון? <Link to="/login">התחברות</Link></> : <>אין לך חשבון? <Link to="/register">הרשמה</Link></>}
        </p>
      </form>
    </div>
  );
}
