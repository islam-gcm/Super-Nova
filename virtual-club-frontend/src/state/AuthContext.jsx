import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { endpoints, sessionToken } from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [sessionError, setSessionError] = useState("");
  const authEpoch = useRef(0);

  const refresh = useCallback(async () => {
    const epoch = authEpoch.current;
    setChecking(true);
    setSessionError("");
    try {
      const response = await endpoints.auth.me();
      if (epoch !== authEpoch.current) return null;
      setUser(response.data.user);
      return response.data.user;
    } catch (error) {
      if (epoch !== authEpoch.current) return null;
      if (error.status === 401) {
        sessionToken.clear();
        setUser(null);
      } else {
        setSessionError("The club server is unavailable. Your session is still saved; try reconnecting.");
      }
      return null;
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const login = useCallback(async (credentials) => {
    const session = await endpoints.auth.login(credentials);
    authEpoch.current += 1;
    sessionToken.set(session.data.accessToken);
    setUser(session.data.user);
    setSessionError("");
    return session.data.user;
  }, []);

  const activate = useCallback(async (credentials) => {
    const session = await endpoints.auth.activate(credentials);
    authEpoch.current += 1;
    sessionToken.set(session.data.accessToken);
    setUser(session.data.user);
    setSessionError("");
    return session.data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await endpoints.auth.logout();
    } finally {
      authEpoch.current += 1;
      sessionToken.clear();
      setUser(null);
      setSessionError("");
    }
  }, []);

  const hasRole = useCallback((...roles) => roles.some((role) => user?.roles?.includes(role)), [user]);
  const value = useMemo(
    () => ({ user, checking, sessionError, login, activate, logout, refresh, hasRole }),
    [user, checking, sessionError, login, activate, logout, refresh, hasRole]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
