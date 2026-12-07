import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { InterviewSummaryDTO } from "../../../shared/api";
import { useI18n } from "../i18n";
import { api, ApiRequestError } from "../lib/api";

/** Screen 6 (PRD §6, FR-08): previous interviews, progress metrics, open report / continue / delete. */
export default function History() {
  const { t, locale } = useI18n();
  const [items, setItems] = useState<InterviewSummaryDTO[]>();
  const [error, setError] = useState<string>();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string>();

  useEffect(() => {
    api
      .listInterviews()
      .then((r) => setItems(r.interviews))
      .catch((e: unknown) => setError(e instanceof ApiRequestError ? e.message : t("history.loadFailed")));
  }, [t]);

  // Progress metrics (PRD §13: change in score between first and later practice, same rubric).
  const scored = useMemo(
    () => (items ?? []).filter((i) => i.overallScore !== null).slice().reverse(), // oldest → newest
    [items],
  );
  const metrics = useMemo(() => {
    if (scored.length === 0) return null;
    const scores = scored.map((i) => i.overallScore!);
    return {
      completed: scores.length,
      average: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length),
      best: Math.round(Math.max(...scores)),
      change: scores.length > 1 ? Math.round(scores[scores.length - 1]! - scores[0]!) : null,
    };
  }, [scored]);

  async function remove(id: string) {
    setBusyId(id);
    setNotice(undefined);
    try {
      await api.deleteInterview(id);
      setItems((list) => list?.filter((i) => i.id !== id));
      setNotice(t("history.deleted"));
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : t("common.error"));
    } finally {
      setBusyId(null);
      setConfirmId(null);
    }
  }

  if (error && !items) return <div className="card form-card alert alert--error">{error}</div>;
  if (!items) return <p className="center muted">{t("common.loading")}</p>;

  const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });

  return (
    <div className="stack-lg history">
      <h1>{t("history.title")}</h1>

      {metrics && (
        <section className="tiles" aria-label={t("history.title")}>
          <Tile label={t("history.completed")} value={String(metrics.completed)} />
          <Tile label={t("history.average")} value={String(metrics.average)} />
          <Tile label={t("history.best")} value={String(metrics.best)} />
          <Tile
            label={t("history.change")}
            value={metrics.change === null ? "—" : `${metrics.change > 0 ? "+" : ""}${metrics.change}`}
          />
        </section>
      )}

      {scored.length >= 2 && (
        <section className="card">
          <h2 className="chart-title">{t("history.trend")}</h2>
          <TrendChart points={scored.map((i) => ({ score: i.overallScore!, label: fmtDate(i.startedAt) }))} />
        </section>
      )}

      {notice && (
        <div className="alert alert--ok" role="status">
          {notice}
        </div>
      )}
      {error && <div className="alert alert--error">{error}</div>}

      {items.length === 0 ? (
        <div className="card center stack">
          <p className="muted">{t("history.empty")}</p>
          <div>
            <Link className="btn btn--accent" to="/interview/new">
              {t("nav.newInterview")}
            </Link>
          </div>
        </div>
      ) : (
        <ul className="history__list">
          {items.map((i) => (
            <li key={i.id} className="card history__item">
              <div className="history__main">
                <div className="history__title">
                  <strong dir="auto">{i.targetRole}</strong>
                  <span className={`tag tag--status-${i.status}`}>{t(`history.status.${i.status}`)}</span>
                </div>
                <div className="muted small">
                  {fmtDate(i.startedAt)} · {t(`difficulty.${i.difficulty}`)} ·{" "}
                  {t("history.answered", { answered: i.answeredCount, total: i.questionCount })}
                </div>
              </div>
              <div className="history__score" aria-label={i.overallScore !== null ? t("report.scoreLabel", { score: Math.round(i.overallScore) }) : undefined}>
                {i.overallScore !== null ? <bdi dir="ltr">{Math.round(i.overallScore)}</bdi> : <span className="muted">—</span>}
              </div>
              <div className="history__actions">
                {i.status === "in_progress" ? (
                  <Link className="btn btn--primary btn--sm" to={`/interview/${i.id}`}>
                    {t("history.continue")}
                  </Link>
                ) : i.status === "completed" ? (
                  <Link className="btn btn--primary btn--sm" to={`/interview/${i.id}/report`}>
                    {t("history.openReport")}
                  </Link>
                ) : null}
                {confirmId === i.id ? (
                  <span className="confirm">
                    <span className="small">{t("history.deleteConfirm")}</span>
                    <button className="btn btn--danger btn--sm" type="button" onClick={() => remove(i.id)} disabled={busyId === i.id}>
                      {t("history.deleteYes")}
                    </button>
                    <button className="btn btn--ghost btn--sm-plain" type="button" onClick={() => setConfirmId(null)}>
                      {t("common.cancel")}
                    </button>
                  </span>
                ) : (
                  <button className="btn btn--ghost btn--sm-plain" type="button" onClick={() => setConfirmId(i.id)}>
                    {t("history.delete")}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="muted small center">{t("history.retention")}</p>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="tile card">
      <span className="tile__value">
        <bdi dir="ltr">{value}</bdi>
      </span>
      <span className="tile__label">{label}</span>
    </div>
  );
}

/**
 * Single-series score trend (0–100), oldest → newest, always drawn left-to-right (time axis convention)
 * even in RTL. One series → no legend; the section title names it. Hover/focus shows each point's value.
 */
function TrendChart({ points }: { points: { score: number; label: string }[] }) {
  const { t } = useI18n();
  const [active, setActive] = useState<number | null>(null);
  const W = 640;
  const H = 180;
  const pad = { l: 32, r: 16, t: 14, b: 26 };
  const x = (i: number) => pad.l + (points.length === 1 ? 0 : (i * (W - pad.l - pad.r)) / (points.length - 1));
  const y = (v: number) => pad.t + ((100 - v) * (H - pad.t - pad.b)) / 100;
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.score)}`).join(" ");
  const a = active !== null ? points[active] : null;

  return (
    <div className="trend" dir="ltr">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={t("history.trendLabel", { scores: points.map((p) => Math.round(p.score)).join(", ") })}
        onMouseLeave={() => setActive(null)}
      >
        {[0, 50, 100].map((g) => (
          <g key={g}>
            <line x1={pad.l} x2={W - pad.r} y1={y(g)} y2={y(g)} className="trend__grid" />
            <text x={pad.l - 8} y={y(g) + 4} textAnchor="end" className="trend__axis">
              {g}
            </text>
          </g>
        ))}
        <path d={path} className="trend__line" />
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={x(i)} cy={y(p.score)} r={active === i ? 6 : 4.5} className="trend__dot" />
            {/* Hit target larger than the mark */}
            <rect
              x={x(i) - 18}
              y={pad.t}
              width={36}
              height={H - pad.t - pad.b}
              fill="transparent"
              tabIndex={0}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              aria-label={`${p.label}: ${Math.round(p.score)}`}
            />
          </g>
        ))}
        <text x={x(0)} y={H - 6} textAnchor="start" className="trend__axis">
          {points[0]!.label}
        </text>
        <text x={x(points.length - 1)} y={H - 6} textAnchor="end" className="trend__axis">
          {points[points.length - 1]!.label}
        </text>
      </svg>
      {a && active !== null && (
        <div
          className="trend__tip"
          style={{ left: `${(x(active) / W) * 100}%`, top: `${(y(a.score) / H) * 100}%` }}
          role="status"
        >
          <strong>{Math.round(a.score)}</strong> <span>{a.label}</span>
        </div>
      )}
    </div>
  );
}
