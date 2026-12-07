import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { useI18n } from "../i18n";

const STEPS = ["s1", "s2", "s3", "s4"] as const;

/** Screen 1 (PRD §6): product description and entry buttons. */
export default function Landing() {
  const { state } = useAuth();
  const { t } = useI18n();
  const authed = state.status === "authenticated";

  return (
    <div className="stack-lg">
      <section className="hero">
        <p className="eyebrow">{t("landing.eyebrow")}</p>
        <h1>TECH INTERVIEW COACH</h1>
        <p className="tagline">{t("landing.tagline")}</p>
        <p className="hero__lead">{t("landing.lead")}</p>
        <div className="hero__actions">
          {authed ? (
            <Link className="btn btn--accent" to={state.session.profileComplete ? "/interview/new" : "/profile"}>
              {state.session.profileComplete ? t("landing.startInterview") : t("landing.completeProfile")}
            </Link>
          ) : (
            <>
              <Link className="btn btn--accent" to="/register">
                {t("landing.registerFree")}
              </Link>
              <Link className="btn btn--outline-light" to="/login">
                {t("landing.haveAccount")}
              </Link>
            </>
          )}
        </div>
      </section>

      <section aria-labelledby="journey">
        <h2 id="journey">{t("landing.journey")}</h2>
        <ol className="steps">
          {STEPS.map((s, i) => (
            <li key={s} className="card step">
              <span className="step__n">0{i + 1}</span>
              <h3>{t(`landing.${s}.title`)}</h3>
              <p className="muted">{t(`landing.${s}.text`)}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
