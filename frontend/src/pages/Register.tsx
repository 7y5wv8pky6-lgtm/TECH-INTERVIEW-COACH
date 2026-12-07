import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { fieldErrors, registerSchema } from "../../../shared/schemas";
import { useAuth } from "../auth/AuthContext";
import { Field, FormError } from "../components/Field";
import { useI18n } from "../i18n";
import { ApiRequestError } from "../lib/api";

export default function Register() {
  const { register } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(undefined);
    const parsed = registerSchema.safeParse(form); // UX only — the server validates again
    if (!parsed.success) {
      setErrors(Object.fromEntries(Object.entries(fieldErrors(parsed.error)).map(([k, v]) => [k, t(v)])));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await register(parsed.data);
      navigate("/profile", { replace: true, state: { welcome: true } }); // T-01: on to the profile
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setErrors(err.fields);
        if (!Object.keys(err.fields).length) setFormError(err.message);
      } else setFormError(t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-card card">
      <h1>{t("auth.register.title")}</h1>
      <p className="muted">{t("auth.register.subtitle")}</p>
      <form onSubmit={onSubmit} noValidate className="stack">
        <FormError message={formError} />
        <Field label={t("auth.name")} name="name" autoComplete="name" value={form.name} onChange={set("name")} error={errors.name} />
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
          autoComplete="new-password"
          value={form.password}
          onChange={set("password")}
          error={errors.password}
          hint={t("auth.passwordHint")}
        />
        <button className="btn btn--primary btn--block" type="submit" disabled={busy}>
          {busy ? t("auth.register.busy") : t("auth.register.submit")}
        </button>
      </form>
      <p className="muted center">
        {t("auth.register.haveAccount")} <Link to="/login">{t("nav.login")}</Link>
      </p>
    </div>
  );
}
