// מסך 5: דוח משוב
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api.js";
import { DIMENSIONS, ROLES, TOPICS } from "../constants.js";

function List({ title, items, tone }) {
  return (
    <div className={`card list-card ${tone}`}>
      <h3>{title}</h3>
      <ul>{items.map((s, i) => <li key={i} dir="auto">{s}</li>)}</ul>
    </div>
  );
}

export default function Report() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api(`/interviews/${id}/report`).then(setData).catch((e) => setError(e.message));
  }, [id]);

  if (error) {
    return (
      <div className="narrow card">
        <p className="alert error">{error}</p>
        <Link className="btn ghost" to="/history">להיסטוריה</Link>
      </div>
    );
  }
  if (!data) return <div className="center-page"><div className="spinner" aria-label="טוען" /></div>;

  const { report, session } = data;
  const scoreTone = report.overallScore >= 75 ? "good" : report.overallScore >= 50 ? "mid" : "low";

  return (
    <div className="page report">
      <div className="row between wrap">
        <div>
          <h1>דוח משוב</h1>
          <p className="muted">
            {ROLES[session.settings.targetRole]} · {new Date(session.startTime).toLocaleDateString("he-IL")} ·
            {" "}{report.answeredCount} תשובות, {report.skippedCount} דילוגים
          </p>
        </div>
        <div className="row gap no-print">
          <button className="btn ghost" onClick={() => window.print()}>שמירת דוח (PDF)</button>
          <Link className="btn primary" to="/setup">תרגול נוסף</Link>
        </div>
      </div>

      {report.aiMode === "mock" && (
        <p className="alert info">זהו דוח ממצב הדגמה. לקבלת משוב אמיתי יש לחבר מפתח OpenAI (ראו README).</p>
      )}

      <section className="score-row">
        <div className={`card score ${scoreTone}`}>
          <div className="score-num">{report.overallScore}<small>/100</small></div>
          <div className="muted small">ציון משוקלל</div>
        </div>
        <div className="card dims">
          {Object.entries(DIMENSIONS).map(([k, d]) => (
            <div key={k} className="dim">
              <div className="row between small">
                <span>{d.label} <span className="muted">({d.weight})</span></span>
                <b>{report.dimensions[k]}</b>
              </div>
              <div className="progress"><span style={{ width: `${report.dimensions[k]}%` }} /></div>
            </div>
          ))}
        </div>
      </section>

      <div className="card"><p dir="auto" className="summary">{report.summary}</p></div>

      <section className="grid3">
        <List title="חוזקות" items={report.strengths} tone="good" />
        <List title="פערים" items={report.gaps} tone="low" />
        <List title="המלצות לתרגול" items={report.recommendations} tone="mid" />
      </section>

      {report.questions?.length > 0 && (
        <section>
          <h2>פירוט לפי שאלה</h2>
          {report.questions.map((q, i) => (
            <details key={i} className="card qa">
              <summary>
                <span className="badge teal">{TOPICS[q.topic] ?? q.topic}</span>
                {q.isFollowUp && <span className="badge orange">המשך</span>}
                <span dir="auto">{q.prompt}</span>
              </summary>
              <p className="muted small">התשובה שלך:</p>
              <blockquote dir="auto">{q.answer}</blockquote>
              <p dir="auto">{q.rationale}</p>
              <div className="row gap wrap small">
                {Object.entries(DIMENSIONS).map(([k, d]) => (
                  <span key={k} className="badge">{d.label}: {q.scores[k]}/10</span>
                ))}
              </div>
            </details>
          ))}
        </section>
      )}

      <p className="muted small">
        המשוב נוצר בעזרת AI ועשוי לכלול טעויות. הוא נועד ללמידה ולתרגול בלבד, ואינו מנבא החלטת גיוס.
      </p>
    </div>
  );
}
