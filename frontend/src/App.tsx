import { Link, Route, Routes } from "react-router-dom";
import { GuestOnly, RequireAuth, RequireProfile } from "./auth/guards";
import { Layout } from "./components/Layout";
import { useI18n } from "./i18n";
import History from "./pages/History";
import InterviewRoom from "./pages/InterviewRoom";
import InterviewSetup from "./pages/InterviewSetup";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Profile from "./pages/Profile";
import Register from "./pages/Register";
import Report from "./pages/Report";
import Status from "./pages/Status";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Landing />} />
        <Route path="register" element={<GuestOnly><Register /></GuestOnly>} />
        <Route path="login" element={<GuestOnly><Login /></GuestOnly>} />
        <Route path="profile" element={<RequireAuth><Profile /></RequireAuth>} />
        <Route
          path="interview/new"
          element={<RequireAuth><RequireProfile><InterviewSetup /></RequireProfile></RequireAuth>}
        />
        <Route path="interview/:id" element={<RequireAuth><InterviewRoom /></RequireAuth>} />
        <Route path="interview/:id/report" element={<RequireAuth><Report /></RequireAuth>} />
        <Route path="history" element={<RequireAuth><History /></RequireAuth>} />
        <Route path="status" element={<Status />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

function NotFound() {
  const { t } = useI18n();
  return (
    <div className="card form-card center stack">
      <h1>{t("notFound.title")}</h1>
      <Link to="/">{t("notFound.back")}</Link>
    </div>
  );
}
