// מסך 2: פרופיל (תפקיד, ניסיון, שפה ונושאים) + מחיקת חשבון
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { LANGUAGES, LEVELS, ROLES, TOPICS } from "../constants.js";

function Choice({ options, value, onChange, name }) {
  return (
    <div className="chips" role="radiogroup" aria-label={name}>
      {Object.entries(options).map(([k, label]) => (
        <button
          type="button" key={k} role="radio" aria-checked={value === k}
          className={`chip ${value === k ? "on" : ""}`} onClick={() => onChange(k)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export default function Profile() {
  const { user, profile, setProfile, logout } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(
    profile ?? { targetRole: "", experienceLevel: "", language: "he", topics: [] },
  );
  const [status, setStatus] = useState({ type: "", text: "" });
  const [busy, setBusy] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [showDelete, setShowDelete] = useState(false);

  const set = (k) => (v) => setForm({ ...form, [k]: v });
  const toggleTopic = (t) =>
    set("topics")(form.topics.includes(t) ? form.topics.filter((x) => x !== t) : [...form.topics, t]);

  const missing = [
    !form.targetRole && "תפקיד יעד",
    !form.experienceLevel && "רמת ניסיון",
    !form.language && "שפה",
    form.topics.length === 0 && "לפחות נושא אחד",
  ].filter(Boolean);

  async function save(e) {
    e.preventDefault();
    if (missing.length) return setStatus({ type: "error", text: `חסר: ${missing.join(", ")}` });
    setBusy(true);
    try {
      const { profile: saved } = await api("/me/profile", { method: "PUT", body: form });
      setProfile(saved);
      navigate("/setup");
    } catch (err) {
      setStatus({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function deleteAccount() {
    try {
      await api("/me", { method: "DELETE", body: { password: deletePassword } });
      logout();
      navigate("/");
    } catch (err) {
      setStatus({ type: "error", text: err.message });
    }
  }

  return (
    <div className="page">
      <h1>הפרופיל של {user?.name}</h1>
      <p className="muted">ההגדרות האלה קובעות אילו שאלות תקבלו בראיון.</p>
      <form className="card form" onSubmit={save}>
        <fieldset>
          <legend>תפקיד יעד</legend>
          <Choice name="תפקיד יעד" options={ROLES} value={form.targetRole} onChange={set("targetRole")} />
        </fieldset>
        <fieldset>
          <legend>רמת ניסיון</legend>
          <Choice name="רמת ניסיון" options={LEVELS} value={form.experienceLevel} onChange={set("experienceLevel")} />
        </fieldset>
        <fieldset>
          <legend>שפת הראיון</legend>
          <Choice name="שפה" options={LANGUAGES} value={form.language} onChange={set("language")} />
        </fieldset>
        <fieldset>
          <legend>נושאי תרגול <small className="muted">(אפשר לבחור כמה)</small></legend>
          <div className="chips">
            {Object.entries(TOPICS).map(([k, label]) => (
              <button
                type="button" key={k} aria-pressed={form.topics.includes(k)}
                className={`chip ${form.topics.includes(k) ? "on" : ""}`} onClick={() => toggleTopic(k)}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>
        {status.text && <p className={`alert ${status.type}`} role="alert">{status.text}</p>}
        <button className="btn primary" disabled={busy}>{busy ? "שומר..." : "שמירה והמשך"}</button>
      </form>

      <section className="card danger-zone">
        <h2>מחיקת חשבון</h2>
        <p className="muted">מוחקת לצמיתות את החשבון, הפרופיל, כל הראיונות והדוחות.</p>
        {!showDelete ? (
          <button className="btn danger ghost" onClick={() => setShowDelete(true)}>מחיקת החשבון שלי</button>
        ) : (
          <div className="row gap wrap">
            <input
              type="password" dir="ltr" placeholder="הסיסמה הנוכחית" value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)} aria-label="סיסמה לאישור מחיקה"
            />
            <button className="btn danger" onClick={deleteAccount} disabled={!deletePassword}>מחיקה סופית</button>
            <button className="btn ghost" onClick={() => setShowDelete(false)}>ביטול</button>
          </div>
        )}
      </section>
    </div>
  );
}
