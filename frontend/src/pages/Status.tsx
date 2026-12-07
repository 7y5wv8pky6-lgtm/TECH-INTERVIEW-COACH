import { useEffect, useState } from "react";
import type { HealthResponse } from "../../../shared/api";
import { useI18n } from "../i18n";
import { api, ApiRequestError } from "../lib/api";

/** /status — system check page: client → /api/health → Function → DB. */
export default function Status() {
  const { t } = useI18n();
  const [data, setData] = useState<HealthResponse>();
  const [err, setErr] = useState<string>();

  useEffect(() => {
    const c = new AbortController();
    api
      .health(c.signal)
      .then(setData)
      .catch((e: unknown) => !c.signal.aborted && setErr(e instanceof ApiRequestError ? e.message : t("common.error")));
    return () => c.abort();
  }, [t]);

  const label = (ok: boolean) => (ok ? t("status.configured") : t("status.notConfigured"));
  return (
    <div className="card form-card stack" aria-live="polite">
      <h1>{t("status.title")}</h1>
      {err && <div className="alert alert--error">{err}</div>}
      {!data && !err && <p className="muted">{t("status.checking")}</p>}
      {data && (
        <dl className="summary">
          <dt>{t("status.server")}</dt>
          <dd>{t("status.running", { v: data.version })}</dd>
          <dt>{t("status.database")}</dt>
          <dd>
            {label(data.config.database)} · {t("status.connection")}:{" "}
            {data.checks.database === "ok" ? t("status.ok") : data.checks.database === "error" ? t("status.failed") : "—"}
          </dd>
          <dt>{t("status.auth")}</dt>
          <dd>{label(data.config.auth)}</dd>
          <dt>{t("status.ai")}</dt>
          <dd>{label(data.config.ai)}</dd>
        </dl>
      )}
    </div>
  );
}
