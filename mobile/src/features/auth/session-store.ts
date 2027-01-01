import * as SecureStore from 'expo-secure-store';

const storageKey = 'threadline.auth.session.v1';

export type AuthSession = { access_token: string; expires_at: string };

let activeSession: AuthSession | null = null;
const listeners = new Set<() => void>();
let storageQueue = Promise.resolve();

function withStorage<T>(operation: () => Promise<T>): Promise<T> {
  const result = storageQueue.then(operation);
  storageQueue = result.then(() => undefined, () => undefined);
  return result;
}

function notify() {
  listeners.forEach((listener) => listener());
}

function validSession(value: unknown): value is AuthSession {
  if (typeof value !== 'object' || value === null) return false;
  const session = value as Partial<AuthSession>;
  return typeof session.access_token === 'string'
    && session.access_token.length > 0
    && typeof session.expires_at === 'string'
    && Number.isFinite(Date.parse(session.expires_at))
    && Date.parse(session.expires_at) > Date.now();
}

export function subscribeSession(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSessionSnapshot() {
  return activeSession;
}

export function getAccessToken() {
  return validSession(activeSession) ? activeSession.access_token : null;
}

export function restoreSession(): Promise<AuthSession | null> {
  return withStorage(async () => {
    if (validSession(activeSession)) return activeSession;
    const stored = await SecureStore.getItemAsync(storageKey);
    if (!stored) return null;
    let parsed: unknown;
    try { parsed = JSON.parse(stored); } catch { parsed = null; }
    if (!validSession(parsed)) {
      await SecureStore.deleteItemAsync(storageKey);
      return null;
    }
    activeSession = parsed;
    notify();
    return parsed;
  });
}

export function saveSession(session: AuthSession) {
  return withStorage(async () => {
    if (!validSession(session)) throw new Error('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
    await SecureStore.setItemAsync(storageKey, JSON.stringify(session));
    activeSession = session;
    notify();
  });
}

export function clearSession(expectedToken?: string) {
  return withStorage(async () => {
    if (expectedToken && activeSession?.access_token !== expectedToken) return;
    activeSession = null;
    notify();
    try {
      await SecureStore.deleteItemAsync(storageKey);
    } catch {
      await SecureStore.setItemAsync(storageKey, 'null');
    }
  });
}
