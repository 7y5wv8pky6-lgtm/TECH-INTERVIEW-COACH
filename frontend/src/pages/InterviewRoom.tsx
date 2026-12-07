import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { InterviewStateResponse } from "../../../shared/api";
import { LIMITS } from "../../../shared/domain";
import { api, ApiRequestError, isAIError } from "../lib/api";
import { useI18n } from "../i18n";
import { drafts, formatClock } from "../lib/labels";

type Phase = "loading" | "idle" | "submitting" | "advancing" | "skipping" | "finishing";
interface Problem {
  message: string;
  retry?: () => void;
  retryLabel?: string;
}

/** Screen 4 (PRD §6): one question at a time, answer box, progress and save state. */
export default function InterviewRoom() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { t } = useI18n();
  const [st, setSt] = useState<InterviewStateResponse>();
  const [phase, setPhase] = useState<Phase>("loading");
  const [problem, setProblem] = useState<Problem>();
  const [text, setText] = useState("");
  const [fieldError, setFieldError] = useState<string>();
  const [saveNote, setSaveNote] = useState<string>();
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const deadline = useRef(0);
  const textarea = useRef<HTMLTextAreaElement>(null);

  const question = st?.currentQuestion ?? null;

  const apply = useCallback((next: InterviewStateResponse) => {
    setSt(next);
    deadline.current = Date.now() + next.progress.remainingSeconds * 1000;
    setRemaining(next.progress.remainingSeconds);
  }, []);

  const refresh = useCallback(async () => {
    try {
      apply(await api.interview(id));
    } catch (e) {
      setProblem({ message: e instanceof ApiRequestError ? e.message : t("room.loadFailed"), retry: () => void refresh() });
    }
  }, [id, apply, t]);

  // Initial load
  useEffect(() => {
    void refresh().finally(() => setPhase("idle"));
  }, [refresh]);

  // Load the local draft whenever the question changes.
  useEffect(() => {
    if (!question) return;
    setText(drafts.load(question.id));
    setFieldError(undefined);
    textarea.current?.focus();
  }, [question?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Countdown
  useEffect(() => {
    const t = setInterval(() => setRemaining(Math.max(0, Math.round((deadline.current - Date.now()) / 1000))), 1000);
    return () => clearInterval(t);
  }, []);

  const advance = useCallback(async () => {
    setProblem(undefined);
    setPhase("advancing");
    try {
      apply(await api.advance(id));
    } catch (e) {
      if (e instanceof ApiRequestError && e.status === 409) {
        // The state moved on (e.g. the interview was finished meanwhile) — just resync.
        await refresh();
        return;
      }
      setProblem({
        message: e instanceof ApiRequestError ? e.message : t("common.error"),
        retry: () => void advance(),
      });
      await refresh();
    } finally {
      setPhase("idle");
    }
  }, [id, apply, refresh, t]);

  // The server says what to do next; "advance" happens automatically unless an error is showing.
  useEffect(() => {
    if (!st || phase !== "idle") return;
    // A closed interview always goes to its report page (which also handles a missing report).
    if (st.next === "view_report" || st.next === "generate_report") {
      navigate(`/interview/${id}/report`, { replace: true });
      return;
    }
    if (st.next === "advance" && !problem) void advance();
  }, [st, phase, problem, advance, navigate, id]);

  function onChange(value: string) {
    setText(value);
    setFieldError(undefined);
    if (question) setSaveNote(drafts.save(question.id, value) && value ? t("room.draftSaved") : undefined);
  }

  async function submit() {
    if (!question) return;
    const answer = text.trim();
    if (!answer) {
      setFieldError(t("v.answer.required")); // T-04 (the server enforces it too)
      return;
    }
    setProblem(undefined);
    setPhase("submitting");
    try {
      const next = await api.answer(id, question.id, answer);
      drafts.clear(question.id);
      setText("");
      setSaveNote(t("room.answerSaved"));
      apply(next);
    } catch (e) {
      if (isAIError(e)) {
        // The answer was saved before the AI call (FR-10) — only the analysis needs a retry.
        drafts.clear(question.id);
        setText("");
        setSaveNote(t("room.answerSaved"));
        setProblem({ message: (e as ApiRequestError).message, retry: () => void advance() });
        await refresh();
      } else if (e instanceof ApiRequestError && e.status === 0) {
        setProblem({ message: t("room.offline"), retry: () => void submit(), retryLabel: t("room.resend") });
      } else if (e instanceof ApiRequestError && e.status === 409) {
        drafts.clear(question.id); // already answered (e.g. sent before the connection dropped)
        await refresh();
      } else if (e instanceof ApiRequestError && e.status === 400) {
        setFieldError(e.fields.text ?? e.message);
      } else {
        setProblem({ message: e instanceof ApiRequestError ? e.message : t("common.error") });
      }
    } finally {
      setPhase("idle");
    }
  }

  async function skip() {
    if (!question) return;
    setProblem(undefined);
    setPhase("skipping");
    try {
      drafts.clear(question.id);
      apply(await api.skip(id, question.id));
    } catch (e) {
      if (e instanceof ApiRequestError && e.status === 409) await refresh();
      else setProblem({ message: e instanceof ApiRequestError ? e.message : t("common.error"), retry: () => void skip() });
    } finally {
      setPhase("idle");
    }
  }

  async function finish() {
    if (phase !== "idle") return; // never race an in-flight answer/skip/advance
    setConfirmFinish(false);
    setProblem(undefined);
    setPhase("finishing");
    try {
      const next = await api.finish(id);
      if (question) drafts.clear(question.id);
      apply(next);
    } catch (e) {
      // e.g. the report failed — the interview is closed and the report page offers a retry.
      await refresh();
      setProblem({ message: e instanceof ApiRequestError ? e.message : t("common.error") });
    } finally {
      setPhase("idle");
    }
  }

  if (phase === "loading" || !st) {
    return problem ? <ProblemBox problem={problem} /> : <p className="center muted">{t("room.loading")}</p>;
  }

  const { progress, session } = st;
  const busy = phase !== "idle";
  const pct = Math.min(100, Math.round((Math.min(progress.mainAsked, progress.maxQuestions) / progress.maxQuestions) * 100));

  return (
    <div className="room">
      <header className="room__bar card">
        <div>
          <strong dir="auto">{session.targetRole}</strong>
          <span className="muted small"> · {t(`difficulty.${session.difficulty}`)}</span>
        </div>
        <div className="room__meta">
          <span>{t("room.questionOf", { n: Math.max(progress.mainAsked, 1), total: progress.maxQuestions })}</span>
          <span className={`timer${remaining <= 60 ? " timer--low" : ""}`} aria-label={t("room.timeLeft")}>
            ⏱ <bdi dir="ltr">{formatClock(remaining)}</bdi>
          </span>
        </div>
        <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ width: `${pct}%` }} />
        </div>
      </header>

      {problem && <ProblemBox problem={problem} />}

      {st.next === "answer" && question && (
        <section className="card question" aria-labelledby="q-text">
          <div className="question__tags">
            {question.isClarification ? (
              <span className="tag tag--warn">{t("room.clarification")}</span>
            ) : question.kind === "follow_up" ? (
              <span className="tag tag--blue">{t("room.followUp")}</span>
            ) : (
              <span className="tag">{t("room.question", { n: progress.mainAsked })}</span>
            )}
            <span className="tag tag--muted" dir="auto">{question.topic}</span>
          </div>
          <p id="q-text" className="question__text" dir="auto">
            {question.prompt}
          </p>

          <label htmlFor="answer" className="visually-hidden">
            {t("room.yourAnswer")}
          </label>
          <textarea
            id="answer"
            ref={textarea}
            dir="auto"
            rows={8}
            maxLength={LIMITS.answerMax}
            placeholder={t("room.placeholder")}
            value={text}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void submit();
            }}
            disabled={busy}
            aria-invalid={fieldError ? true : undefined}
            aria-describedby="answer-help"
          />
          <div id="answer-help" className="question__help">
            {fieldError ? (
              <span className="field__error" role="alert">
                {fieldError}
              </span>
            ) : (
              <span className="muted small" role="status" aria-live="polite">
                {phase === "submitting" ? t("room.analyzing") : saveNote ?? t("room.shortcut")}
              </span>
            )}
            <span className="muted small">
              <bdi dir="ltr">{text.length}</bdi>
            </span>
          </div>

          <div className="actions">
            <button className="btn btn--primary" type="button" onClick={submit} disabled={busy}>
              {phase === "submitting" ? t("room.sending") : t("room.send")}
            </button>
            <button className="btn btn--ghost" type="button" onClick={skip} disabled={busy}>
              {phase === "skipping" ? t("room.skipping") : t("room.skip")}
            </button>
            <FinishControl confirm={confirmFinish} setConfirm={setConfirmFinish} onFinish={finish} busy={busy} />
          </div>
          {progress.timeUp && <p className="alert alert--warn">{t("room.timeUpNote")}</p>}
        </section>
      )}

      {(phase === "advancing" || (st.next === "advance" && !problem)) && (
        <div className="card center thinking" role="status">
          <span className="spinner" aria-hidden="true" /> {t("room.preparing")}
        </div>
      )}

      {st.next === "advance" && problem && !busy && (
        <div className="card actions">
          <FinishControl confirm={confirmFinish} setConfirm={setConfirmFinish} onFinish={finish} busy={busy} />
        </div>
      )}

      {st.next === "finish" && (
        <section className="card center stack">
          <h2>{progress.timeUp ? t("room.doneTimeUp") : t("room.doneAll")}</h2>
          <p className="muted">{t("room.doneText")}</p>
          <div>
            <button className="btn btn--accent" type="button" onClick={finish} disabled={busy}>
              {phase === "finishing" ? t("room.preparingReport") : t("room.finishAndReport")}
            </button>
          </div>
        </section>
      )}

      {phase === "finishing" && st.next !== "finish" && (
        <div className="card center thinking" role="status">
          <span className="spinner" aria-hidden="true" /> {t("room.finishing")}
        </div>
      )}

      {st.next === "none" && (
        <section className="card center stack">
          <h2>{t("room.closedTitle")}</h2>
          <p className="muted">{t("room.closedText")}</p>
          <div>
            <Link className="btn btn--accent" to="/interview/new">
              {t("room.newInterview")}
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}

function FinishControl(props: { confirm: boolean; setConfirm: (v: boolean) => void; onFinish: () => void; busy: boolean }) {
  const { t } = useI18n();
  if (!props.confirm) {
    return (
      <button className="btn btn--ghost push-end" type="button" onClick={() => props.setConfirm(true)} disabled={props.busy}>
        {t("room.finish")}
      </button>
    );
  }
  return (
    <span className="push-end confirm">
      <span className="small">{t("room.finishConfirm")}</span>
      <button className="btn btn--danger btn--sm" type="button" onClick={props.onFinish} disabled={props.busy}>
        {t("room.finishYes")}
      </button>
      <button className="btn btn--ghost btn--sm-plain" type="button" onClick={() => props.setConfirm(false)}>
        {t("common.cancel")}
      </button>
    </span>
  );
}

function ProblemBox({ problem }: { problem: Problem }) {
  const { t } = useI18n();
  return (
    <div className="alert alert--error problem" role="alert">
      <span>{problem.message}</span>
      {problem.retry && (
        <button className="btn btn--primary btn--sm" type="button" onClick={problem.retry}>
          {problem.retryLabel ?? t("common.retry")}
        </button>
      )}
    </div>
  );
}
