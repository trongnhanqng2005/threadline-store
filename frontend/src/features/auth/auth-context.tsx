import { createContext, useContext, useEffect, useRef, useState } from "react";
import { ApiError, authExpiredEvent } from "@/lib/api-client";
import {
  AUTH_SESSION_STORAGE_KEY,
  clearAuthSession,
  getAuthSessionScopePreference,
  readAuthSession,
  storeAuthSession,
  syncRememberedAuthSession,
} from "@/lib/auth-session";
import { getCurrentUser, logout as logoutRequest } from "@/features/auth/api";
import type { AuthResponse, AuthUser, CurrentUser } from "@/types/api";

type AuthStatus = "loading" | "authenticating" | "loggingOut" | "guest" | "authenticated" | "locked" | "unavailable";
type AuthState = { status: AuthStatus; user: AuthUser | CurrentUser | null };

type AuthContextValue = AuthState & {
  authenticate: (request: () => Promise<AuthResponse>) => Promise<void>;
  authenticateLogin: (request: () => Promise<AuthResponse>, rememberMe: boolean) => Promise<void>;
  logout: () => Promise<{ confirmed: boolean }>;
  retryCurrentUser: () => void;
  updateUser: (user: Partial<CurrentUser>) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function initialAuthState(): AuthState {
  return { status: readAuthSession() ? "loading" : "guest", user: null };
}

function isLocked(error: unknown) {
  return error instanceof ApiError && error.code === "ACCOUNT_LOCKED";
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>(initialAuthState);
  const [refresh, setRefresh] = useState(0);
  const logoutInProgress = useRef(false);
  const operation = useRef(0);

  useEffect(() => {
    if (state.status !== "loading") return;
    let active = true;
    const action = operation.current;
    const accessToken = readAuthSession()?.access_token;
    if (!accessToken) {
      setState({ status: "guest", user: null });
      return;
    }

    getCurrentUser()
      .then((user) => {
        if (active && operation.current === action && readAuthSession()?.access_token === accessToken) {
          setState({ status: "authenticated", user });
        }
      })
      .catch((error: unknown) => {
        if (!active || operation.current !== action) return;
        if (isLocked(error)) {
          clearAuthSession(accessToken);
          setState({ status: "locked", user: null });
        } else if (error instanceof ApiError && error.status === 401) {
          clearAuthSession(accessToken);
          setState({ status: "guest", user: null });
        } else {
          setState({ status: "unavailable", user: null });
        }
      });

    return () => {
      active = false;
    };
  }, [state.status, refresh]);

  useEffect(() => {
    const expireSession = () => {
      if (logoutInProgress.current) return;
      operation.current += 1;
      setState({ status: "guest", user: null });
    };
    window.addEventListener(authExpiredEvent, expireSession);
    const syncRememberedSession = (event: StorageEvent) => {
      if (event.key !== AUTH_SESSION_STORAGE_KEY) return;
      try {
        if (event.storageArea !== window.localStorage) return;
      } catch {
        return;
      }
      if (getAuthSessionScopePreference() === "tab") return;
      operation.current += 1;
      if (syncRememberedAuthSession()) {
        setState({ status: "loading", user: null });
        setRefresh((value) => value + 1);
      } else {
        setState({ status: "guest", user: null });
      }
    };
    window.addEventListener("storage", syncRememberedSession);
    return () => {
      window.removeEventListener(authExpiredEvent, expireSession);
      window.removeEventListener("storage", syncRememberedSession);
    };
  }, []);

  async function authenticate(request: () => Promise<AuthResponse>, rememberMe = false) {
    const action = ++operation.current;
    setState({ status: "authenticating", user: null });
    let accessToken: string | null = null;
    try {
      const response = await request();
      if (operation.current !== action) return;
      accessToken = response.access_token;
      storeAuthSession({ access_token: response.access_token, expires_at: response.expires_at }, rememberMe);
      const user = await getCurrentUser();
      if (operation.current === action && readAuthSession()?.access_token === accessToken) {
        setState({ status: "authenticated", user });
      }
    } catch (error) {
      if (operation.current === action) {
        if (accessToken) clearAuthSession(accessToken);
        setState({ status: isLocked(error) ? "locked" : "guest", user: null });
      }
      throw error;
    }
  }

  async function logout() {
    let confirmed = false;
    const action = ++operation.current;
    const accessToken = readAuthSession()?.access_token;
    logoutInProgress.current = true;
    try {
      await logoutRequest();
      confirmed = true;
    } catch {
      // Sign out locally even when the API cannot confirm the request.
    } finally {
      if (accessToken) clearAuthSession(accessToken);
      if (operation.current === action) setState({ status: "loggingOut", user: null });
      logoutInProgress.current = false;
    }
    return { confirmed };
  }

  function retryCurrentUser() {
    if (readAuthSession()) setState({ status: "loading", user: null });
    else setState({ status: "guest", user: null });
  }

  function updateUser(user: Partial<CurrentUser>) {
    setState((current) =>
      current.status === "authenticated" && current.user
        ? { status: "authenticated", user: { ...current.user, ...user } }
        : current,
    );
  }

  return (
    <AuthContext.Provider value={{ ...state, authenticate, authenticateLogin: (request, rememberMe) => authenticate(request, rememberMe), logout, retryCurrentUser, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider.");
  return context;
}
