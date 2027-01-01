import { ApiError } from '../../api/client';
import { customerApi } from '../../api/mobile-client';
import type { CurrentUser } from '../../types/api';
import {
  clearSession,
  getAccessToken,
  getSessionSnapshot,
  restoreSession,
  saveSession,
  subscribeSession,
} from './session-store';
import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';

type AuthContextValue = {
  user: CurrentUser | null;
  ready: boolean;
  restoreError: boolean;
  retryRestore(): Promise<void>;
  updateUser(user: Pick<CurrentUser, 'id' | 'full_name' | 'phone'>, expectedToken: string): void;
  signIn(input: { email: string; password: string; remember_me: boolean }): Promise<void>;
  register(input: { full_name: string; email: string; phone?: string; password: string }): Promise<void>;
  signOut(): Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function invalidSessionError(error: unknown) {
  return error instanceof ApiError && (error.status === 401 || (error.status === 403 && error.code === 'ACCOUNT_LOCKED'));
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const session = useSyncExternalStore(subscribeSession, getSessionSnapshot, getSessionSnapshot);
  const previousToken = useRef(session?.access_token ?? null);
  const [verified, setVerified] = useState<{ token: string; user: CurrentUser } | null>(null);
  const user = verified && verified.token === session?.access_token ? verified.user : null;
  const [ready, setReady] = useState(false);
  const [restoreError, setRestoreError] = useState(false);

  const validateStoredSession = useCallback(async (isActive: () => boolean = () => true) => {
    let token: string | undefined;
    try {
      const restored = getSessionSnapshot() ?? await restoreSession();
      token = restored?.access_token;
      if (!restored) {
        if (isActive()) setRestoreError(false);
        return;
      }
      const current = await customerApi.auth.me();
      if (current.role_code !== 'customer') await clearSession(restored.access_token);
      if (isActive()) {
        if (current.role_code === 'customer' && token && token === getAccessToken()) setVerified({ token, user: current });
        setRestoreError(false);
      }
    } catch (error) {
      if (isActive()) setRestoreError(!invalidSessionError(error));
    } finally {
      if (isActive()) setReady(true);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    void Promise.resolve().then(() => validateStoredSession(() => mounted));
    return () => { mounted = false; };
  }, [validateStoredSession]);

  const retryRestore = useCallback(() => validateStoredSession(), [validateStoredSession]);

  useEffect(() => {
    const prior = previousToken.current;
    if (prior && (!session || session.access_token !== prior)) queryClient.clear();
    previousToken.current = session?.access_token ?? null;
  }, [queryClient, session]);

  useEffect(() => {
    if (!session) return;
    const expire = () => {
      if (Date.parse(session.expires_at) <= Date.now()) {
        void clearSession(session.access_token).catch(() => setRestoreError(true));
      }
    };
    const timer = setTimeout(expire, Math.max(0, Date.parse(session.expires_at) - Date.now()));
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') expire(); });
    return () => { clearTimeout(timer); subscription.remove(); };
  }, [session]);

  const acceptAuth = useCallback(async (response: Awaited<ReturnType<typeof customerApi.auth.login>>) => {
    if (response.user.role_code !== 'customer') throw new Error('Ứng dụng Threadline chỉ dành cho tài khoản khách hàng.');
    await saveSession({ access_token: response.access_token, expires_at: response.expires_at });
    try {
      const current = await customerApi.auth.me();
      if (current.role_code !== 'customer') {
        await clearSession(response.access_token);
        throw new Error('Ứng dụng Threadline chỉ dành cho tài khoản khách hàng.');
      }
      if (getAccessToken() !== response.access_token) throw new Error('Phiên đăng nhập đã thay đổi.');
      setVerified({ token: response.access_token, user: current });
      setRestoreError(false);
      setReady(true);
    } catch (error) {
      if (!invalidSessionError(error) && getAccessToken()) setRestoreError(true);
      throw error;
    }
  }, []);

  const signIn = useCallback(async (input: { email: string; password: string; remember_me: boolean }) => {
    await acceptAuth(await customerApi.auth.login(input));
  }, [acceptAuth]);

  const register = useCallback(async (input: { full_name: string; email: string; phone?: string; password: string }) => {
    await acceptAuth(await customerApi.auth.register(input));
  }, [acceptAuth]);

  const signOut = useCallback(async () => {
    const token = getAccessToken();
    try {
      await customerApi.auth.logout();
    } catch {
      // A connection failure cannot prevent the local sign-out.
    }
    await clearSession(token ?? undefined);
  }, []);

  const updateUser = useCallback((updated: Pick<CurrentUser, 'id' | 'full_name' | 'phone'>, expectedToken: string) => {
    setVerified((current) => current?.token === expectedToken && getAccessToken() === expectedToken && current.user.id === updated.id
      ? { ...current, user: { ...current.user, full_name: updated.full_name, phone: updated.phone } }
      : current);
  }, []);

  return <AuthContext.Provider value={{ user, ready, restoreError, retryRestore, signIn, register, signOut, updateUser }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider.');
  return value;
}
