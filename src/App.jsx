import { Link, Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./auth.jsx";
import Landing from "./pages/Landing.jsx";
import AuthPage from "./pages/AuthPage.jsx";
import Profile from "./pages/Profile.jsx";
import Setup from "./pages/Setup.jsx";
import Interview from "./pages/Interview.jsx";
import Report from "./pages/Report.jsx";
import History from "./pages/History.jsx";

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="center-page"><div className="spinner" aria-label="טוען" /></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

function Header() {
  const { user, logout } = useAuth();
  return (
    <header className="topbar">
      <Link to={user ? "/setup" : "/"} className="brand">
        <span className="brand-dot" aria-hidden="true" />
        Tech Interview Coach
      </Link>
      {user && (
        <nav className="nav">
          <NavLink to="/setup">ראיון חדש</NavLink>
          <NavLink to="/history">היסטוריה</NavLink>
          <NavLink to="/profile">פרופיל</NavLink>
          <button className="link-btn" onClick={logout}>התנתקות</button>
        </nav>
      )}
    </header>
  );
}

export default function App() {
  const { user } = useAuth();
  return (
    <>
      <Header />
      <main className="container">
        <Routes>
          <Route path="/" element={user ? <Navigate to="/setup" replace /> : <Landing />} />
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/register" element={<AuthPage mode="register" />} />
          <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
          <Route path="/setup" element={<RequireAuth><Setup /></RequireAuth>} />
          <Route path="/interview/:id" element={<RequireAuth><Interview /></RequireAuth>} />
          <Route path="/report/:id" element={<RequireAuth><Report /></RequireAuth>} />
          <Route path="/history" element={<RequireAuth><History /></RequireAuth>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer className="footer">
        כלי לתרגול ולמידה בלבד. הציון אינו מנבא החלטת גיוס.
      </footer>
    </>
  );
}
