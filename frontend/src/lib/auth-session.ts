export const AUTH_SESSION_STORAGE_KEY = "threadline.auth.session.v1";
const AUTH_SESSION_SCOPE_KEY = "threadline.auth.scope.v1";

export type StoredAuthSession = {
  access_token: string;
  expires_at: string;
};

type SessionScope = "tab" | "remembered";
type SessionSelection = { session: StoredAuthSession; scope: SessionScope; storage: "session" | "local" | "memory" };

let memorySession: StoredAuthSession | null = null;
let memoryScope: SessionScope | null = null;

function storageSession(storage: Storage) {
  try {
    const raw = storage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as Partial<StoredAuthSession>;
    if (
      typeof session.access_token !== "string" ||
      session.access_token === "" ||
      typeof session.expires_at !== "string" ||
      !Number.isFinite(Date.parse(session.expires_at)) ||
      Date.parse(session.expires_at) <= Date.now()
    ) {
      storage.removeItem(AUTH_SESSION_STORAGE_KEY);
      return null;
    }
    return { access_token: session.access_token, expires_at: session.expires_at };
  } catch {
    return null;
  }
}

function storedScope() {
  try {
    const scope = window.sessionStorage.getItem(AUTH_SESSION_SCOPE_KEY);
    return scope === "tab" || scope === "remembered" ? scope : null;
  } catch {
    return null;
  }
}

function setStoredScope(scope: SessionScope | null) {
  try {
    if (scope) window.sessionStorage.setItem(AUTH_SESSION_SCOPE_KEY, scope);
    else window.sessionStorage.removeItem(AUTH_SESSION_SCOPE_KEY);
  } catch {
    // The in-memory scope still protects this tab when session storage is unavailable.
  }
}

function selectAuthSession(): SessionSelection | null {
  const preference = storedScope() ?? memoryScope;
  if (preference === "tab") {
    try {
      const session = storageSession(window.sessionStorage);
      if (session) return { session, scope: "tab", storage: "session" };
    } catch {
      // Fall back to the tab's in-memory session.
    }
    if (memorySession && memoryScope === "tab" && Date.parse(memorySession.expires_at) > Date.now()) {
      return { session: memorySession, scope: "tab", storage: "memory" };
    }
    return null;
  }

  if (preference === "remembered") {
    try {
      const session = storageSession(window.localStorage);
      if (session) {
        memorySession = session;
        memoryScope = "remembered";
        return { session, scope: "remembered", storage: "local" };
      }
    } catch {
      // Fall back to this tab's memory if local storage is unavailable.
    }
    if (memorySession && memoryScope === "remembered" && Date.parse(memorySession.expires_at) > Date.now()) {
      return { session: memorySession, scope: "remembered", storage: "memory" };
    }
    return null;
  }

  // Legacy v1 sessionStorage tokens have no scope marker and remain tab scoped.
  try {
    const session = storageSession(window.sessionStorage);
    if (session) return { session, scope: "tab", storage: "session" };
  } catch {
    // Continue to the shared store or in-memory fallback.
  }
  try {
    const session = storageSession(window.localStorage);
    if (session) return { session, scope: "remembered", storage: "local" };
  } catch {
    // Continue to the in-memory fallback.
  }
  if (memorySession && Date.parse(memorySession.expires_at) > Date.now() && memoryScope) {
    return { session: memorySession, scope: memoryScope, storage: "memory" };
  }
  memorySession = null;
  memoryScope = null;
  return null;
}

export function readAuthSession() {
  return selectAuthSession()?.session ?? null;
}

export function getAuthSessionScopePreference(): SessionScope | null {
  const preference = storedScope() ?? memoryScope;
  if (preference) return preference;
  return selectAuthSession()?.scope ?? null;
}

export function syncRememberedAuthSession() {
  try {
    const session = storageSession(window.localStorage);
    if (session) {
      memorySession = session;
      memoryScope = "remembered";
      setStoredScope("remembered");
      return true;
    }
  } catch {
    // Continue with the tab-local fallback below.
  }
  if (memoryScope === "remembered") {
    memorySession = null;
    memoryScope = null;
  }
  return false;
}

export function storeAuthSession(session: StoredAuthSession, rememberMe = false) {
  const scope: SessionScope = rememberMe ? "remembered" : "tab";
  memorySession = session;
  memoryScope = scope;
  setStoredScope(scope);

  if (rememberMe) {
    try {
      window.sessionStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
    } catch {
      // The remembered store below determines whether persistence is available.
    }
    try {
      window.localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));
      return true;
    } catch {
      // Keep the active session in memory if browser storage is restricted.
      return false;
    }
  }

  try {
    window.sessionStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));
    return true;
  } catch {
    // Keep the active session in memory if browser storage is restricted.
    return false;
  }
}

export function clearAuthSession(expectedToken: string) {
  const selected = selectAuthSession();
  if (selected?.session.access_token !== expectedToken) return false;
  if (memorySession?.access_token === expectedToken) {
    memorySession = null;
    memoryScope = null;
  }
  try {
    if (selected.storage === "session") window.sessionStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
    if (selected.storage === "local") window.localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
  } catch {
    // Storage can be unavailable in restricted browser contexts.
  }
  return true;
}

export function getStoredAccessToken() {
  return readAuthSession()?.access_token ?? null;
}
