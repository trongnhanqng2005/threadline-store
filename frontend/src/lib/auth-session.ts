export const AUTH_SESSION_STORAGE_KEY = "threadline.auth.session.v1";

export type StoredAuthSession = {
  access_token: string;
  expires_at: string;
};

export function readAuthSession(): StoredAuthSession | null {
  try {
    const raw = window.sessionStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (!raw) return null;

    const session = JSON.parse(raw) as Partial<StoredAuthSession>;
    if (
      typeof session.access_token !== "string" ||
      session.access_token === "" ||
      typeof session.expires_at !== "string" ||
      !Number.isFinite(Date.parse(session.expires_at)) ||
      Date.parse(session.expires_at) <= Date.now()
    ) {
      clearAuthSession();
      return null;
    }

    return { access_token: session.access_token, expires_at: session.expires_at };
  } catch {
    clearAuthSession();
    return null;
  }
}

export function storeAuthSession(session: StoredAuthSession) {
  window.sessionStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));
}

export function clearAuthSession() {
  try {
    window.sessionStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
  } catch {
    // Storage can be unavailable in restricted browser contexts.
  }
}

export function getStoredAccessToken() {
  return readAuthSession()?.access_token ?? null;
}
