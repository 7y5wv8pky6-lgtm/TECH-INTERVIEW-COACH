import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { InterviewSummaryDTO } from "../../../shared/api";
import { DIFFICULTIES, DURATION_OPTIONS, type Difficulty, type DurationOption } from "../../../shared/domain";
import { useAuth } from "../auth/AuthContext";
import { FormError } from "../components/Field";
import { ExperienceLabel } from "../components/labels";
import { useI18n } from "../i18n";
import { api, ApiRequestError } from "../lib/api";

/** Screen 3 (PRD §6): length and difficulty, then start. */
export default function InterviewSetup() {
  const { state } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const profile = state.status === "authenticated" ? state.session.profile : null;

  const [duration, setDuration] = useState<DurationOption>(20);
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [inProgress, setInProgress] = useState<InterviewSummaryDTO | null>(null);

  useEffect(() => {
    api
      .listInterviews()
      .then((r) => setInProgress(r.interviews.find((i) => i.status === "in_progress") ?? null))
      .catch(() => {});
  }, []);

  async function start() {
    setBusy(true);
    setError(undefined);
    try {
      const s = await api.startInterview({ durationMinutes: duration, difficulty });
      navigate(`/interview/${s.session.id}`);
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === "PROFILE_INCOMPLETE") {
        navigate("/profile", { state: { needProfile: true } });
        return;
      }
      setError(err instanceof ApiRequestError ? err.message : t("setup.startFailed"));
      setBusy(false);
    }
  }

  return (
    <div className="card form-card stack">
      <h1>{t("setup.title")}</h1>

      {inProgress && (
        <div className="alert alert--info resume">
          <span>{t("setup.resume", { role: inProgress.targetRole })}</span>
          <Link className="btn btn--primary btn--sm" to={`/interview/${inProgress.id}`}>
            {t("setup.resumeButton")}
          </Link>
        </div>
      )}

      {profile && (
        <dl className="summary">
          <dt>{t("setup.role")}</dt>
          <dd dir="auto">{profile.targetRole}</dd>
          <dt>{t("setup.experience")}</dt>
          <dd>
            <ExperienceLabel level={profile.experienceLevel} />
          </dd>
          <dt>{t("setup.language")}</dt>
          <dd>{t(`lang.${profile.language}`)}</dd>
          <dt>{t("setup.topics")}</dt>
          <dd dir="auto">{profile.topics.join(" · ")}</dd>
        </dl>
      )}
      <Link to="/profile" className="small">
        {t("setup.editProfile")}
      </Link>

      <fieldset className="field">
        <legend>{t("setup.duration")}</legend>
        <div className="chips">
          {DURATION_OPTIONS.map((d) => (
            <label key={d} className={`chip${duration === d ? " chip--on" : ""}`}>
              <input type="radio" name="duration" checked={duration === d} onChange={() => setDuration(d)} />
              <bdi dir="ltr">{d}</bdi> {t("common.minutes")}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="field">
        <legend>{t("setup.difficulty")}</legend>
        <div className="chips">
          {DIFFICULTIES.map((d) => (
            <label key={d} className={`chip${difficulty === d ? " chip--on" : ""}`}>
              <input type="radio" name="difficulty" checked={difficulty === d} onChange={() => setDifficulty(d)} />
              {t(`difficulty.${d}`)}
            </label>
          ))}
        </div>
      </fieldset>

      <FormError message={error} />
      {inProgress && <p className="muted small">{t("setup.replaceWarning")}</p>}
      <div className="actions">
        <button className="btn btn--accent" type="button" onClick={start} disabled={busy}>
          {busy ? t("setup.starting") : t("setup.start")}
        </button>
      </div>
      <p className="muted small">{t("setup.privacy")}</p>
    </div>
  );
}
