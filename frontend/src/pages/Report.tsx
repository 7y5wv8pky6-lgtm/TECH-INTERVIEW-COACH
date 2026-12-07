import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { ReportResponse } from "../../../shared/api";
import { api, ApiRequestError } from "../lib/api";
import { useI18n } from "../i18n";

type View =
  | { kind: "loading" }
  | { kind: "ready"; data: ReportResponse }
  | { kind: "missing" } // interview completed but no valid report yet
  | { kind: "generating" }
  | { kind: "error"; message: string; canGenerate: boolean };

/** Screen 5 (PRD §6): score, dimensions, strengths, gaps, recommendations. */
export default function Report() {
  const { id = "" } = useParams();
  const { t, locale } = useI18n();
  const [view, setView] = useState<View>({ kind: "loading" });

  const load = useCallback(async () => {
    try {
      setView({ kind: "ready", data: await api.report(id) });
    } catch (e) {
      if (e instanceof ApiRequestError && e.status === 404) {
        // Either not ours / not existing, or completed without a report yet.
        try {
          const st = await api.interview(id);
          setView(st.next === "generate_report" ? { kind: "missing" } : { kind: "error", message: t("report.noReport"), canGenerate: false });
        } catch {
          setView({ kind: "error", message: t("report.notFound"), canGenerate: false });
        }
      } else setView({ kind: "error", message: e instanceof ApiRequestError ? e.message : t("report.loadFailed"), canGenerate: false });
    }
  }, [id, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function generate() {
    setView({ kind: "generating" });
    try {
      setView({ kind: "ready", data: await api.generateReport(id) });
    } catch (e) {
      setView({ kind: "error", message: e instanceof ApiRequestError ? e.message : t("common.error"), canGenerate: true });
    }
  }

  if (view.kind === "loading") return <p className="center muted">{t("report.loading")}</p>;
  if (view.kind === "generating") {
    return (
      <div className="card form-card center thinking" role="status">
        <span className="spinner" aria-hidden="true" /> {t("report.generating")}
      </div>
    );
  }
  if (view.kind === "missing" || view.kind === "error") {
    const canGenerate = view.kind === "missing" || view.canGenerate;
    return (
      <div className="card form-card center stack">
        <h1>{t("report.title")}</h1>
        <p className={view.kind === "error" ? "alert alert--error" : "muted"}>
          {view.kind === "error" ? view.message : t("report.missing")}
        </p>
        <div className="actions" style={{ justifyContent: "center" }}>
          {canGenerate && (
            <button className="btn btn--accent" type="button" onClick={generate}>
              {t("report.generate")}
            </button>
          )}
          <Link className="btn btn--ghost" to="/interview/new">
            {t("room.newInterview")}
          </Link>
        </div>
      </div>
    );
  }

  const { data } = view;
  const { report, session, rubric, items } = data;

  return (
    <div className="stack-lg report">
      <section className="card report__head">
        <ScoreRing score={report.overallScore} />
        <div className="stack">
          <div>
            <h1>{t("report.title")}</h1>
            <p className="muted">
              <span dir="auto">{session.targetRole}</span> · {t(`difficulty.${session.difficulty}`)} ·{" "}
              {new Date(session.startedAt).toLocaleDateString(locale)}
            </p>
          </div>
          <p dir="auto" lang={session.language}>{report.summary}</p>
          <ul className="dims">
            {rubric.map(({ dimension, weight }) => (
              <li key={dimension}>
                <div className="dims__label">
                  <span>
                    {t(`dim.${dimension}`)} <span className="muted small">(<bdi dir="ltr">{Math.round(weight * 100)}%</bdi>)</span>
                  </span>
                  <bdi dir="ltr">{Math.round(report.dimensionScores[dimension])}</bdi>
                </div>
                <div className="bar">
                  <span style={{ width: `${report.dimensionScores[dimension]}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="report__grid">
        <ListCard title={t("report.strengths")} tone="ok" items={report.strengths} lang={session.language} />
        <ListCard title={t("report.gaps")} tone="warn" items={report.gaps} lang={session.language} />
      </div>
      <ListCard title={t("report.recommendations")} tone="blue" items={report.recommendations} ordered lang={session.language} />

      <section className="card">
        <h2>{t("report.perQuestion")}</h2>
        <ol className="qa">
          {items.map((it) => (
            <li key={it.questionId}>
              <details>
                <summary>
                  <span className="qa__title" dir="auto">
                    {it.kind === "follow_up" ? (it.isClarification ? t("report.clarificationPrefix") : t("report.followUpPrefix")) : ""}
                    {it.prompt}
                  </span>
                  <span className={`tag${!it.analysis || !it.countedInScore ? " tag--muted" : ""}`}>
                    {it.status === "skipped" ? (
                      t("report.skipped")
                    ) : it.status === "pending" ? (
                      t("report.unanswered")
                    ) : it.analysis ? (
                      <bdi dir="ltr">{Math.round(it.analysis.weightedScore)}</bdi>
                    ) : (
                      t("report.notAnalysed")
                    )}
                  </span>
                </summary>
                <div className="qa__body stack">
                  {it.answer && (
                    <blockquote dir="auto" className="qa__answer">
                      {it.answer}
                    </blockquote>
                  )}
                  {it.analysis && (
                    <>
                      {!it.countedInScore && <p className="small muted">{t("report.notCounted")}</p>}
                      <p className="muted" dir="auto">{it.analysis.rationale}</p>
                      {it.analysis.strengths.length > 0 && (
                        <p dir="auto">
                          <strong>{t("report.itemStrengths")}</strong>
                          {it.analysis.strengths.join(" · ")}
                        </p>
                      )}
                      {it.analysis.improvements.length > 0 && (
                        <p dir="auto">
                          <strong>{t("report.itemImprovements")}</strong>
                          {it.analysis.improvements.join(" · ")}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </details>
            </li>
          ))}
        </ol>
      </section>

      <p className="muted small center">{t("report.disclaimer")}</p>
      <div className="actions" style={{ justifyContent: "center" }}>
        <Link className="btn btn--accent" to="/interview/new">
          {t("report.practiceAgain")}
        </Link>
        <Link className="btn btn--ghost" to="/history">
          {t("report.history")}
        </Link>
      </div>
    </div>
  );
}

function ScoreRing({ score }: { score: number }) {
  const { t } = useI18n();
  const r = 52;
  const c = 2 * Math.PI * r;
  const value = Math.max(0, Math.min(100, score));
  return (
    <div className="ring" role="img" aria-label={t("report.scoreLabel", { score: Math.round(value) })}>
      <svg viewBox="0 0 120 120" width="140" height="140" aria-hidden="true">
        <circle cx="60" cy="60" r={r} fill="none" stroke="var(--border)" strokeWidth="10" />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke="var(--teal)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${(value / 100) * c} ${c}`}
          transform="rotate(-90 60 60)"
        />
      </svg>
      <div className="ring__label">
        <strong>{Math.round(value)}</strong>
        <span>/100</span>
      </div>
    </div>
  );
}

function ListCard(props: { title: string; items: string[]; tone: "ok" | "warn" | "blue"; ordered?: boolean; lang: string }) {
  const { title, items, tone, ordered, lang } = props;
  const List = ordered ? "ol" : "ul";
  return (
    <section className={`card list-card list-card--${tone}`}>
      <h2>{title}</h2>
      <List lang={lang}>
        {items.map((x, i) => (
          <li key={i} dir="auto">
            {x}
          </li>
        ))}
      </List>
    </section>
  );
}
