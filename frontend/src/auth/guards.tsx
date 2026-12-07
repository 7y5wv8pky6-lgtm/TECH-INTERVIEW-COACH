import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useI18n } from "../i18n";
import { useAuth } from "./AuthContext";

function Loading() {
  const { t } = useI18n();
  return (
    <p className="center muted" role="status">
      {t("common.loading")}
    </p>
  );
}

/** Only for signed-in users; others go to /login and come back afterwards. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { state } = useAuth();
  const location = useLocation();
  if (state.status === "loading") return <Loading />;
  if (state.status === "anonymous") return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

/** T-03 (client side): interview screens require a complete profile. The server enforces it too (stage 5). */
export function RequireProfile({ children }: { children: ReactNode }) {
  const { state } = useAuth();
  if (state.status !== "authenticated") return <Loading />;
  if (!state.session.profileComplete) return <Navigate to="/profile" replace state={{ needProfile: true }} />;
  return <>{children}</>;
}

/** Login/register pages: signed-in users are sent onward. */
export function GuestOnly({ children }: { children: ReactNode }) {
  const { state } = useAuth();
  if (state.status === "loading") return <Loading />;
  if (state.status === "authenticated") {
    return <Navigate to={state.session.profileComplete ? "/interview/new" : "/profile"} replace />;
  }
  return <>{children}</>;
}
