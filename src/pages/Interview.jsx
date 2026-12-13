// מסך 4: חדר ראיון — שאלה אחת בכל פעם, שליחה / דילוג / סיום
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, storage } from "../api.js";
import { TOPICS } from "../constants.js";

const draftKey = (qid) => `tic_draft_${qid}`;

function useRemaining(session) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);
  if (!session) return null;
  const end = new Date(session.startTime).getTime() + session.durationMinutes * 60000;
  return Math.max(0, Math.ceil((end - now) / 60000));
}

export default function Interview() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [state, setState] = useState(null); // מצב מהשרת
  const [question, setQuestion] = useState(null);
  const [text, setText] = useState("");
  const [phase, setPhase] = useState("loading"); // loading | answering | sending | finishing | ended
  const [notice, setNotice] = useState(null); // {type, text}
  const [retry, setRetry] = useState(null); // 'answer' | 'next' | 'finish'
  const [saveState, setSaveState] = useState("");
  const [confirmFinish, setConfirmFinish] = useState(false);
  const textareaRef = useRef(null);
  const remaining = useRemaining(state?.session);

  const showQuestion = useCallback((q, prefill) => {
    setQuestion(q);
    setText(prefill ?? storage.get(draftKey(q.id)) ?? "");
    setSaveState("");
    setPhase("answering");
    setTimeout(() => textareaRef.current?.focus(), 0);
  }, []);

  const refreshState = useCallback(async () => {
    const s = await api(`/interviews/${id}`);
    setState(s);
    return s;
  }, [id]);

  const finish = useCallback(async () => {
    setPhase("finishing");
    setNotice(null);
    setRetry(null);
    try {
      const r = await api(`/interviews/${id}/finish`, { method: "POST" });
      if (r.status === "completed") return navigate(`/report/${id}`, { replace: true });
      setPhase("ended");
      setNotice({ type: "info", text: r.message });
    } catch (err) {
      setPhase("answering");
      setNotice({ type: "error", text: err.message });
      setRetry("finish");
    }
  }, [id, navigate]);

  /** מטפל בתשובת השרת אחרי שליחה/דילוג/בקשת שאלה. */
  const handleStep = useCallback(async (r) => {
    await refreshState();
    if (r.status === "next") return showQuestion(r.question);
    if (r.status === "clarify") {
      setPhase("answering");
      setNotice({ type: "warn", text: r.message });
      return;
    }
    if (r.status === "done") return finish();
  }, [refreshState, showQuestion, finish]);

  const requestNext = useCallback(async () => {
    setPhase("sending");
    setNotice(null);
    setRetry(null);
    try {
      await handleStep(await api(`/interviews/${id}/next`, { method: "POST" }));
    } catch (err) {
      setPhase("answering");
      setNotice({ type: "error", text: err.message });
      setRetry("next");
    }
  }, [id, handleStep]);

  // טעינה ראשונה / חזרה לראיון שלא הסתיים
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await refreshState();
        if (cancelled) return;
        if (s.session.status === "completed") return navigate(`/report/${id}`, { replace: true });
        if (s.session.status !== "active") {
          setPhase("ended");
          setNotice({ type: "info", text: "הראיון הזה סומן כלא הושלם." });
          return;
        }
        if (s.pendingQuestion) {
          showQuestion(s.pendingQuestion, s.pendingAnswerText);
          setNotice({ type: "warn", text: "התשובה האחרונה שלך נשמרה אבל עוד לא נותחה. אפשר לשלוח אותה שוב." });
        } else if (s.currentQuestion) {
          showQuestion(s.currentQuestion);
        } else {
          requestNext();
        }
      } catch (err) {
        if (!cancelled) {
          setPhase("ended");
          setNotice({ type: "error", text: err.message });
        }
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  function onChange(e) {
    setText(e.target.value);
    storage.set(draftKey(question.id), e.target.value); // טיוטה נשמרת במכשיר למקרה של ניתוק
    setSaveState("טיוטה נשמרה במכשיר");
  }

  async function submit() {
    if (!text.trim()) {
      setNotice({ type: "warn", text: "התשובה ריקה. כתבו תשובה או דלגו על השאלה." });
      return;
    }
    setPhase("sending");
    setNotice(null);
    setRetry(null);
    try {
      const r = await api(`/interviews/${id}/answer`, { method: "POST", body: { questionId: question.id, text } });
      storage.set(draftKey(question.id), null);
      await handleStep(r);
    } catch (err) {
      setPhase("answering");
      if (err.details?.answerSaved) {
        storage.set(draftKey(question.id), null);
        setSaveState("התשובה נשמרה בשרת");
      }
      setNotice({ type: "error", text: err.message });
      setRetry(err.details?.retry === "next" ? "next" : err.code === "NETWORK" || err.details?.answerSaved ? "answer" : null);
    }
  }

  async function skip() {
    setPhase("sending");
    setNotice(null);
    setRetry(null);
    try {
      const r = await api(`/interviews/${id}/skip`, { method: "POST", body: { questionId: question.id } });
      storage.set(draftKey(question.id), null);
      await handleStep(r);
    } catch (err) {
      setPhase("answering");
      setNotice({ type: "error", text: err.message });
      setRetry(err.details?.retry === "next" ? "next" : null);
    }
  }

  const runRetry = () => (retry === "next" ? requestNext() : retry === "finish" ? finish() : submit());

  if (phase === "loading") return <div className="center-page"><div className="spinner" aria-label="טוען" /></div>;
  if (phase === "finishing") {
    return (
      <div className="center-page">
        <div className="spinner" />
        <p>מכינים את דוח המשוב שלך...</p>
      </div>
    );
  }
  if (phase === "ended") {
    return (
      <div className="narrow card">
        {notice && <p className={`alert ${notice.type}`}>{notice.text}</p>}
        <div className="row gap">
          <Link className="btn primary" to="/setup">ראיון חדש</Link>
          <Link className="btn ghost" to="/history">להיסטוריה</Link>
        </div>
      </div>
    );
  }

  const p = state?.progress;
  const pct = p ? Math.min(100, Math.round((Math.max(p.mainAsked - 1, 0) / p.maxQuestions) * 100)) : 0;
  const busy = phase === "sending";
  const isEnglish = state?.session.settings.language === "en";

  return (
    <div className="page interview">
      <div className="interview-head">
        <div>
          <span className="muted small">שאלה {p?.mainAsked ?? 1} מתוך {p?.maxQuestions}</span>
          <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="row gap small muted">
          {remaining != null && <span>⏱ נותרו כ-{remaining} דק׳</span>}
          {state?.aiMode === "mock" && <span className="badge">מצב הדגמה</span>}
        </div>
      </div>

      {question && (
        <section className="card question-card" aria-live="polite">
          <div className="row gap small">
            <span className="badge teal">{TOPICS[question.topic] ?? question.topic}</span>
            {question.isFollowUp && <span className="badge orange">שאלת המשך</span>}
          </div>
          <h2 dir="auto" className="question-text">{question.prompt}</h2>

          <label className="sr-only" htmlFor="answer">התשובה שלך</label>
          <textarea
            id="answer" ref={textareaRef} dir={isEnglish ? "ltr" : "auto"} rows={9} maxLength={5000}
            placeholder={isEnglish ? "Type your answer..." : "כתבו כאן את התשובה שלכם..."}
            value={text} onChange={onChange} disabled={busy}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submit(); }}
          />
          <div className="row between small muted">
            <span>{saveState}</span>
            <span>{text.length}/5000 · Ctrl+Enter לשליחה</span>
          </div>

          {notice && (
            <div className={`alert ${notice.type}`} role="alert">
              {notice.text}
              {retry && <button className="btn small-btn" onClick={runRetry} disabled={busy}>ניסיון חוזר</button>}
            </div>
          )}

          <div className="row gap wrap actions">
            <button className="btn primary" onClick={submit} disabled={busy}>
              {busy ? "מנתחים..." : "שליחה"}
            </button>
            <button className="btn ghost" onClick={skip} disabled={busy}>דילוג</button>
            <span className="spacer" />
            {!confirmFinish ? (
              <button className="btn ghost danger" onClick={() => setConfirmFinish(true)} disabled={busy}>סיום ראיון</button>
            ) : (
              <span className="row gap small">
                לסיים עכשיו ולקבל דוח?
                <button className="btn danger" onClick={finish}>כן, לסיים</button>
                <button className="btn ghost" onClick={() => setConfirmFinish(false)}>להמשיך</button>
              </span>
            )}
          </div>
        </section>
      )}

      {!question && notice && (
        <div className="card">
          <p className={`alert ${notice.type}`}>{notice.text}</p>
          {retry && <button className="btn primary" onClick={runRetry}>ניסיון חוזר</button>}
        </div>
      )}
    </div>
  );
}
