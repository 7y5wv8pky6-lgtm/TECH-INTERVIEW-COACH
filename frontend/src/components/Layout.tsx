import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { useI18n } from "../i18n";

export function Layout() {
  const { state, logout } = useAuth();
  const { t, lang, setLang } = useI18n();
  const navigate = useNavigate();

  async function onLogout() {
    await logout();
    navigate("/", { replace: true });
  }

  const other = lang === "he" ? "en" : "he";
  const langButton = (
    <button
      type="button"
      className="btn btn--ghost lang-toggle"
      onClick={() => setLang(other)}
      aria-label={t("common.langSwitchLabel")}
      lang={other}
    >
      {t("common.langSwitch")}
    </button>
  );

  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="brand" aria-label={t("nav.home")}>
          <span className="brand__mark" aria-hidden="true">
            TIC
          </span>
          <span>Tech Interview Coach</span>
        </Link>
        <nav className="topbar__nav">
          {state.status === "authenticated" ? (
            <>
              <NavLink to="/interview/new">{t("nav.newInterview")}</NavLink>
              <NavLink to="/history">{t("nav.history")}</NavLink>
              <NavLink to="/profile">{t("nav.profile")}</NavLink>
              <span className="topbar__user" title={state.session.user.email}>
                {t("nav.hello", { name: state.session.user.name })}
              </span>
              <button type="button" className="btn btn--ghost" onClick={onLogout}>
                {t("nav.logout")}
              </button>
            </>
          ) : state.status === "anonymous" ? (
            <>
              <NavLink to="/login">{t("nav.login")}</NavLink>
              <Link to="/register" className="btn btn--primary btn--sm">
                {t("nav.register")}
              </Link>
            </>
          ) : null}
          {langButton}
        </nav>
      </header>
      <main className="content">
        <Outlet />
      </main>
      <footer className="footer">{t("common.disclaimer")}</footer>
    </div>
  );
}
