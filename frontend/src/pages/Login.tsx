import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { fieldErrors, loginSchema } from "../../../shared/schemas";
import { useAuth } from "../auth/AuthContext";
import { Field, FormError } from "../components/Field";
import { useI18n } from "../i18n";
import { ApiRequestError } from "../lib/api";

export default function Login() {
  const { login } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const navState = (location.state ?? {}) as { from?: string; notice?: string };
  const [form, setForm] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(undefined);
    const parsed = loginSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(Object.fromEntries(Object.entries(fieldErrors(parsed.error)).map(([k, v]) => [k, t(v)])));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const session = await login(parsed.data);
      const from = navState.from;
      const next = !session.profileComplete ? "/profile" : from && from !== "/login" ? from : "/interview/new";
      navigate(next, { replace: true });
    } catch (err) {
      // Wrong credentials → one clear, generic message (PRD §9).
      setFormError(err instanceof ApiRequestError ? err.message : t("common.error"));
      setForm((f) => ({ ...f, password: "" }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-card card">
      <h1>{t("auth.login.title")}</h1>
      <p className="muted">{t("auth.login.subtitle")}</p>
      {navState.notice && <div className="alert alert--ok">{t(navState.notice)}</div>}
      <form onSubmit={onSubmit} noValidate className="stack">
        <FormError message={formError} />
        <Field
          label={t("auth.email")}
          name="email"
          type="email"
          dir="ltr"
          autoComplete="email"
          value={form.email}
          onChange={set("email")}
          error={errors.email}
        />
        <Field
          label={t("auth.password")}
          name="password"
          type="password"
          dir="ltr"
          autoComplete="current-password"
          value={form.password}
          onChange={set("password")}
          error={errors.password}
        />
        <button className="btn btn--primary btn--block" type="submit" disabled={busy}>
          {busy ? t("auth.login.busy") : t("auth.login.submit")}
        </button>
      </form>
      <p className="muted center">
        {t("auth.login.noAccount")} <Link to="/register">{t("nav.register")}</Link>
      </p>
    </div>
  );
}
