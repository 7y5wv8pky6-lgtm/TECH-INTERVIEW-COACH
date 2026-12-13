// מסך 3: הגדרת ראיון (משך ורמת קושי)
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { DIFFICULTIES, DURATIONS, LANGUAGES, LEVELS, ROLES, TOPICS } from "../constants.js";

export default function Setup() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [durationMinutes, setDuration] = useState(20);
  const [difficulty, setDifficulty] = useState("medium");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!profile) {
    return (
      <div className="narrow card">
        <h1>עוד רגע מתחילים</h1>
        <p>כדי להתאים את השאלות צריך קודם להשלים את הפרופיל.</p>
        <Link className="btn primary" to="/profile">להשלמת הפרופיל</Link>
      </div>
    );
  }

  async function start() {
    setBusy(true);
    setError("");
    try {
      const state = await api("/interviews", { method: "POST", body: { durationMinutes, difficulty } });
      navigate(`/interview/${state.session.id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <h1>ראיון חדש</h1>
      <div className="card summary-line">
        <span><b>{ROLES[profile.targetRole]}</b> · {LEVELS[profile.experienceLevel]} · {LANGUAGES[profile.language]}</span>
        <span className="muted">{profile.topics.map((t) => TOPICS[t]).join(" · ")}</span>
        <Link to="/profile" className="small">שינוי</Link>
      </div>

      <div className="card form">
        <fieldset>
          <legend>משך הראיון</legend>
          <div className="chips">
            {Object.entries(DURATIONS).map(([k, label]) => (
              <button type="button" key={k} className={`chip ${durationMinutes === Number(k) ? "on" : ""}`}
                aria-pressed={durationMinutes === Number(k)} onClick={() => setDuration(Number(k))}>{label}</button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>רמת קושי</legend>
          <div className="chips">
            {Object.entries(DIFFICULTIES).map(([k, label]) => (
              <button type="button" key={k} className={`chip ${difficulty === k ? "on" : ""}`}
                aria-pressed={difficulty === k} onClick={() => setDifficulty(k)}>{label}</button>
            ))}
          </div>
        </fieldset>
        <p className="muted small">
          התשובות שלכם יישלחו לניתוח AI רק כשתלחצו על ״שליחה״. המשוב המלא יוצג בסוף הראיון.
        </p>
        {error && <p className="alert error" role="alert">{error}</p>}
        <button className="btn primary lg" onClick={start} disabled={busy}>
          {busy ? "מכינים את השאלה הראשונה..." : "התחלת ראיון"}
        </button>
      </div>
    </div>
  );
}
