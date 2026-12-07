import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { EXPERIENCE_LEVELS, LANGUAGES, LIMITS, type ExperienceLevel, type Language } from "../../../shared/domain";
import { fieldErrors, profileSchema, ROLE_SUGGESTIONS, TOPIC_SUGGESTIONS } from "../../../shared/schemas";
import { useAuth } from "../auth/AuthContext";
import { Field, FormError } from "../components/Field";
import { ExperienceLabel } from "../components/labels";
import { useI18n } from "../i18n";
import { api, ApiRequestError } from "../lib/api";

/** Screen 2 (PRD §6): target role, experience, language, topics. Plus account deletion (FR-09). */
export default function Profile() {
  const { state, applyProfile } = useAuth();
  const { t, lang } = useI18n();
  const nav = (useLocation().state ?? {}) as { welcome?: boolean; needProfile?: boolean };
  const saved = state.status === "authenticated" ? state.session.profile : null;

  const [targetRole, setTargetRole] = useState(saved?.targetRole ?? "");
  const [experienceLevel, setExperience] = useState<ExperienceLevel | "">(saved?.experienceLevel ?? "");
  const [language, setLanguage] = useState<Language | "">(saved?.language ?? lang);
  const [topics, setTopics] = useState<string[]>(saved?.topics ?? []);
  const [customTopic, setCustomTopic] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");

  const complete = state.status === "authenticated" && state.session.profileComplete;
  const allTopics = [...new Set([...TOPIC_SUGGESTIONS[lang], ...topics])];
  const touched = () => setStatus("idle");

  function toggleTopic(topic: string) {
    touched();
    setTopics((list) => (list.includes(topic) ? list.filter((x) => x !== topic) : [...list, topic]));
  }

  function addCustomTopic() {
    const topic = customTopic.trim();
    if (topic && !topics.includes(topic) && topics.length < LIMITS.topicsMax) setTopics((list) => [...list, topic]);
    setCustomTopic("");
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(undefined);
    const parsed = profileSchema.safeParse({ targetRole, experienceLevel, language, topics });
    if (!parsed.success) {
      setErrors(Object.fromEntries(Object.entries(fieldErrors(parsed.error)).map(([k, v]) => [k, t(v)])));
      return;
    }
    setErrors({});
    setStatus("saving");
    try {
      applyProfile(await api.saveProfile(parsed.data));
      setStatus("saved");
    } catch (err) {
      setStatus("idle");
      if (err instanceof ApiRequestError) {
        setErrors(err.fields);
        if (!Object.keys(err.fields).length) setFormError(err.message);
      } else setFormError(t("profile.saveFailed"));
    }
  }

  return (
    <div className="stack-lg">
      <div className="card form-card">
        <h1>{t("profile.title")}</h1>
        {nav.welcome && <div className="alert alert--ok">{t("profile.welcome")}</div>}
        {nav.needProfile && !complete && <div className="alert alert--warn">{t("profile.needProfile")}</div>}
        <p className="muted">{t("profile.intro")}</p>

        <form onSubmit={onSubmit} noValidate className="stack">
          <FormError message={formError} />

          <Field
            label={t("profile.role")}
            name="targetRole"
            list="role-suggestions"
            dir="auto"
            placeholder={t("profile.rolePlaceholder")}
            value={targetRole}
            onChange={(e) => {
              setTargetRole(e.target.value);
              touched();
            }}
            error={errors.targetRole}
          />
          <datalist id="role-suggestions">
            {ROLE_SUGGESTIONS.map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>

          <fieldset className={`field${errors.experienceLevel ? " field--error" : ""}`}>
            <legend>{t("profile.experience")}</legend>
            <div className="chips">
              {EXPERIENCE_LEVELS.map((lvl) => (
                <label key={lvl} className={`chip${experienceLevel === lvl ? " chip--on" : ""}`}>
                  <input
                    type="radio"
                    name="experienceLevel"
                    value={lvl}
                    checked={experienceLevel === lvl}
                    onChange={() => {
                      setExperience(lvl);
                      touched();
                    }}
                  />
                  <ExperienceLabel level={lvl} />
                </label>
              ))}
            </div>
            {errors.experienceLevel && <small className="field__error">{errors.experienceLevel}</small>}
          </fieldset>

          <fieldset className={`field${errors.language ? " field--error" : ""}`}>
            <legend>{t("profile.language")}</legend>
            <div className="chips">
              {LANGUAGES.map((l) => (
                <label key={l} className={`chip${language === l ? " chip--on" : ""}`} lang={l}>
                  <input
                    type="radio"
                    name="language"
                    value={l}
                    checked={language === l}
                    onChange={() => {
                      setLanguage(l);
                      touched();
                    }}
                  />
                  {t(`lang.${l}`)}
                </label>
              ))}
            </div>
            <small className="muted">{t("profile.languageHint")}</small>
            {errors.language && <small className="field__error">{errors.language}</small>}
          </fieldset>

          <fieldset className={`field${errors.topics ? " field--error" : ""}`}>
            <legend>
              {t("profile.topics")}{" "}
              <span className="muted small">
                (<bdi dir="ltr">{topics.length}/{LIMITS.topicsMax}</bdi>)
              </span>
            </legend>
            <div className="chips">
              {allTopics.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  dir="auto"
                  className={`chip${topics.includes(topic) ? " chip--on" : ""}`}
                  aria-pressed={topics.includes(topic)}
                  onClick={() => toggleTopic(topic)}
                  disabled={!topics.includes(topic) && topics.length >= LIMITS.topicsMax}
                >
                  {topic}
                </button>
              ))}
            </div>
            <div className="inline">
              <input
                aria-label={t("profile.customTopic")}
                placeholder={t("profile.customTopicPlaceholder")}
                dir="auto"
                value={customTopic}
                maxLength={60}
                onChange={(e) => setCustomTopic(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustomTopic();
                  }
                }}
              />
              <button type="button" className="btn btn--ghost" onClick={addCustomTopic} disabled={!customTopic.trim()}>
                {t("profile.add")}
              </button>
            </div>
            {errors.topics && <small className="field__error">{errors.topics}</small>}
          </fieldset>

          <div className="actions">
            <button className="btn btn--primary" type="submit" disabled={status === "saving"}>
              {status === "saving" ? t("profile.saving") : t("profile.save")}
            </button>
            <span className="save-state" role="status" aria-live="polite">
              {status === "saved" && t("profile.saved")}
            </span>
            {complete && status !== "saving" && (
              <Link className="btn btn--accent push-end" to="/interview/new">
                {t("profile.continue")}
              </Link>
            )}
          </div>
        </form>
      </div>

      <DeleteAccount />
    </div>
  );
}

/** FR-09: permanent account deletion, confirmed with the password. */
function DeleteAccount() {
  const { forget } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function onDelete(e: FormEvent) {
    e.preventDefault();
    if (!password) {
      setErr(t("v.password.required"));
      return;
    }
    setBusy(true);
    setErr(undefined);
    try {
      await api.deleteAccount(password);
      forget();
      navigate("/login", { replace: true, state: { notice: "account.deleted" } });
    } catch (e2) {
      setErr(e2 instanceof ApiRequestError ? (e2.fields.password ?? e2.message) : t("common.error"));
      setBusy(false);
    }
  }

  return (
    <section className="card form-card danger-zone" aria-labelledby="delete-title">
      <h2 id="delete-title">{t("account.title")}</h2>
      <p className="muted">{t("account.text")}</p>
      {!open ? (
        <button className="btn btn--danger-outline" type="button" onClick={() => setOpen(true)}>
          {t("account.open")}
        </button>
      ) : (
        <form className="stack" onSubmit={onDelete} noValidate>
          <Field
            label={t("account.confirmPassword")}
            type="password"
            dir="ltr"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={err}
          />
          <div className="actions">
            <button className="btn btn--danger" type="submit" disabled={busy}>
              {busy ? t("account.deleting") : t("account.confirm")}
            </button>
            <button className="btn btn--ghost" type="button" onClick={() => setOpen(false)} disabled={busy}>
              {t("common.cancel")}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
