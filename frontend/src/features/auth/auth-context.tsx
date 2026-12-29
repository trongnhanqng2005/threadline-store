import { createContext, useContext, useEffect, useRef, useState } from "react";
import { ApiError, authExpiredEvent } from "@/lib/api-client";
import {
  clearAuthSession,
  readAuthSession,
  storeAuthSession,
} from "@/lib/auth-session";
import { getCurrentUser, logout as logoutRequest } from "@/features/auth/api";
import type { AuthResponse, AuthUser, CurrentUser } from "@/types/api";

type AuthStatus = "loading" | "authenticating" | "loggingOut" | "guest" | "authenticated" | "locked" | "unavailable";
type AuthState = { status: AuthStatus; user: AuthUser | CurrentUser | null };

type AuthContextValue = AuthState & {
  authenticate: (request: () => Promise<AuthResponse>) => Promise<void>;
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
  const logoutInProgress = useRef(false);

  useEffect(() => {
    if (state.status !== "loading") return;
    let active = true;

    getCurrentUser()
      .then((user) => {
        if (active) setState({ status: "authenticated", user });
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (isLocked(error)) {
          clearAuthSession();
          setState({ status: "locked", user: null });
        } else if (error instanceof ApiError && error.status === 401) {
          clearAuthSession();
          setState({ status: "guest", user: null });
        } else {
          setState({ status: "unavailable", user: null });
        }
      });

    return () => {
      active = false;
    };
  }, [state.status]);

  useEffect(() => {
    const expireSession = () => {
      if (logoutInProgress.current) return;
      clearAuthSession();
      setState({ status: "guest", user: null });
    };
    window.addEventListener(authExpiredEvent, expireSession);
    return () => window.removeEventListener(authExpiredEvent, expireSession);
  }, []);

  async function authenticate(request: () => Promise<AuthResponse>) {
    setState({ status: "authenticating", user: null });
    try {
      const response = await request();
      storeAuthSession({ access_token: response.access_token, expires_at: response.expires_at });
      const user = await getCurrentUser();
      setState({ status: "authenticated", user });
    } catch (error) {
      clearAuthSession();
      setState({ status: isLocked(error) ? "locked" : "guest", user: null });
      throw error;
    }
  }

  async function logout() {
    let confirmed = false;
    logoutInProgress.current = true;
    try {
      await logoutRequest();
      confirmed = true;
    } catch {
      // Sign out locally even when the API cannot confirm the request.
    } finally {
      clearAuthSession();
      setState({ status: "loggingOut", user: null });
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
    <AuthContext.Provider value={{ ...state, authenticate, logout, retryCurrentUser, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider.");
  return context;
}
