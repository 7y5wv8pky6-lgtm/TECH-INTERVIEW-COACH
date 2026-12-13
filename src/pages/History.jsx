// מסך 6: היסטוריית ראיונות ומדדי התקדמות
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import { DIFFICULTIES, ROLES, STATUS } from "../constants.js";

export default function History() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  const [confirmId, setConfirmId] = useState(null);

  const load = () => api("/interviews").then((d) => setItems(d.interviews)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  async function remove(id) {
    try {
      await api(`/interviews/${id}`, { method: "DELETE" });
      setConfirmId(null);
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  if (!items && !error) return <div className="center-page"><div className="spinner" aria-label="טוען" /></div>;

  const scored = (items ?? []).filter((i) => i.overallScore != null).reverse(); // מהישן לחדש
  const best = scored.length ? Math.max(...scored.map((i) => i.overallScore)) : null;
  const change = scored.length >= 2 ? scored.at(-1).overallScore - scored[0].overallScore : null;

  return (
    <div className="page">
      <div className="row between wrap">
        <h1>היסטוריית תרגולים</h1>
        <Link className="btn primary" to="/setup">ראיון חדש</Link>
      </div>
      {error && <p className="alert error">{error}</p>}

      {scored.length > 0 && (
        <section className="stats">
          <div className="card stat"><b>{items.length}</b><span>ראיונות</span></div>
          <div className="card stat"><b>{best}</b><span>הציון הגבוה</span></div>
          <div className="card stat">
            <b className={change > 0 ? "up" : change < 0 ? "down" : ""}>
              {change == null ? "—" : `${change > 0 ? "+" : ""}${change}`}
            </b>
            <span>שינוי מהראשון לאחרון</span>
          </div>
        </section>
      )}

      {items?.length === 0 && (
        <div className="card center">
          <p>עוד אין ראיונות. זה הזמן להתחיל!</p>
          <Link className="btn primary" to="/setup">לראיון הראשון</Link>
        </div>
      )}

      <ul className="history">
        {items?.map((it) => (
          <li key={it.id} className="card history-item">
            <div>
              <b>{ROLES[it.targetRole]}</b>
              <div className="muted small">
                {new Date(it.startTime).toLocaleString("he-IL", { dateStyle: "short", timeStyle: "short" })} ·
                {" "}{it.durationMinutes} דק׳ · {DIFFICULTIES[it.difficulty]} · {it.answeredCount} תשובות
              </div>
            </div>
            <span className={`badge status-${it.status}`}>{STATUS[it.status]}</span>
            <span className="score-pill">{it.overallScore ?? "—"}</span>
            <div className="row gap">
              {it.status === "completed" && <Link className="btn ghost" to={`/report/${it.id}`}>פתיחת דוח</Link>}
              {it.status === "active" && <Link className="btn ghost" to={`/interview/${it.id}`}>המשך ראיון</Link>}
              {confirmId === it.id ? (
                <>
                  <button className="btn danger" onClick={() => remove(it.id)}>למחוק?</button>
                  <button className="btn ghost" onClick={() => setConfirmId(null)}>ביטול</button>
                </>
              ) : (
                <button className="btn ghost danger" onClick={() => setConfirmId(it.id)} aria-label="מחיקת ראיון">מחיקה</button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
