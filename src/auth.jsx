// מצב ההתחברות של המשתמש, משותף לכל המסכים.
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, getToken, setToken } from "./api.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setProfile(null);
      setLoading(false);
      return;
    }
    try {
      const me = await api("/me");
      setUser(me.user);
      setProfile(me.profile);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const onLogout = () => { setUser(null); setProfile(null); };
    window.addEventListener("tic:logout", onLogout);
    return () => window.removeEventListener("tic:logout", onLogout);
  }, [refresh]);

  const login = async (path, body) => {
    const data = await api(path, { method: "POST", body });
    setToken(data.token);
    setUser(data.user);
    const me = await api("/me");
    setProfile(me.profile);
    return me;
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    setProfile(null);
  };

  return (
    <AuthContext.Provider value={{ user, profile, setProfile, loading, login, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
