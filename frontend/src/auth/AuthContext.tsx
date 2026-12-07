import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { ProfileResponse, SessionResponse } from "../../../shared/api";
import type { LoginInput, RegisterInput } from "../../../shared/schemas";
import { api, ApiRequestError } from "../lib/api";

type AuthState =
  | { status: "loading" }
  | { status: "anonymous" }
  | { status: "authenticated"; session: SessionResponse };

interface AuthContextValue {
  state: AuthState;
  register: (input: RegisterInput) => Promise<SessionResponse>;
  login: (input: LoginInput) => Promise<SessionResponse>;
  logout: () => Promise<void>;
  /** Update the cached profile after saving it. */
  applyProfile: (p: ProfileResponse) => void;
  /** Forget the session locally (e.g. after the server deleted the account and cleared the cookie). */
  forget: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading" });

  // Restore the session on load. 401 simply means "not signed in".
  useEffect(() => {
    const controller = new AbortController();
    api
      .me(controller.signal)
      .then((session) => setState({ status: "authenticated", session }))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (!(err instanceof ApiRequestError) || err.status !== 401) console.warn("Session check failed");
        setState({ status: "anonymous" });
      });
    return () => controller.abort();
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const session = await api.register(input);
    setState({ status: "authenticated", session });
    return session;
  }, []);

  const login = useCallback(async (input: LoginInput) => {
    const session = await api.login(input);
    setState({ status: "authenticated", session });
    return session;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setState({ status: "anonymous" });
    }
  }, []);

  const applyProfile = useCallback((p: ProfileResponse) => {
    setState((s) => (s.status === "authenticated" ? { status: "authenticated", session: { ...s.session, ...p } } : s));
  }, []);

  const forget = useCallback(() => setState({ status: "anonymous" }), []);

  const value = useMemo(
    () => ({ state, register, login, logout, applyProfile, forget }),
    [state, register, login, logout, applyProfile, forget],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
