import { ApiError } from '../../api/client';
import { customerApi } from '../../api/mobile-client';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/auth-context';
import { PendingCartSyncUnresolvedError, mergeGuestCart } from './guest-cart';
import { getAccessToken } from '../auth/session-store';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

type SyncState = 'idle' | 'syncing' | 'conflict' | 'error';
type CartSyncContextValue = { state: SyncState; message: string | null; conflicts: Record<string, string>; retry(): Promise<void> };
const CartSyncContext = createContext<CartSyncContextValue | null>(null);

function failureMessage(error: unknown) {
  if (error instanceof PendingCartSyncUnresolvedError) return 'Một lần đồng bộ trước chưa rõ kết quả. Hãy đăng nhập lại đúng tài khoản và thử lại chính giỏ hàng đó trước khi chỉnh giỏ.';
  if (error instanceof ApiError && error.code === 'OUT_OF_STOCK') return 'Một số sản phẩm không còn đủ hàng. Hãy điều chỉnh giỏ rồi thử đồng bộ lại.';
  if (error instanceof ApiError && error.code === 'IDEMPOTENCY_KEY_REUSED') return 'Giỏ hàng đã thay đổi trong lúc đồng bộ. Hãy tải lại giỏ hàng và thử lại.';
  if (error instanceof ApiError) return error.message;
  return 'Chưa thể đồng bộ giỏ hàng. Hãy kiểm tra kết nối rồi thử lại.';
}

function conflictDetails(error: unknown) {
  if (!(error instanceof ApiError) || !error.details || typeof error.details !== 'object') return {};
  const items = (error.details as { items?: unknown }).items;
  if (!Array.isArray(items)) return {};
  return Object.fromEntries(items.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const issue = item as { variant_id?: unknown; reason?: unknown; available_quantity?: unknown };
    if (typeof issue.variant_id !== 'string' && typeof issue.variant_id !== 'number') return [];
    const reason = issue.reason === 'unavailable' ? 'Biến thể không còn kinh doanh.' : issue.reason === 'quantity_limit' ? 'Số lượng vượt giới hạn cho phép.' : 'Số lượng vượt tồn kho.';
    const count = typeof issue.available_quantity === 'number' ? ` Còn ${issue.available_quantity}.` : '';
    return [[String(issue.variant_id), reason + count]];
  }));
}

export function CartSyncProvider({ children }: { children: React.ReactNode }) {
  const { user, ready } = useAuth();
  const queryClient = useQueryClient();
  const currentUser = useRef(user);
  const [state, setState] = useState<SyncState>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<Record<string, string>>({});
  const inFlight = useRef<{ key: string; promise: Promise<void> } | null>(null);

  useEffect(() => { currentUser.current = user; }, [user]);

  const retry = useCallback(async () => {
    if (!user) return;
    const customerId = String(user.id);
    const sessionToken = getAccessToken();
    if (!sessionToken) return;
    const inFlightKey = `${customerId}:${sessionToken}`;
    if (inFlight.current?.key === inFlightKey) return inFlight.current.promise;
    setState('syncing');
    setMessage(null);
    setConflicts({});
    const promise = (async () => {
      try {
        await mergeGuestCart({
          customerId,
          sessionToken,
          getCurrentSession: () => ({ customerId: currentUser.current ? String(currentUser.current.id) : null, accessToken: getAccessToken() }),
          sync: (items, key) => customerApi.cart.sync(items, key),
        });
        if (getAccessToken() !== sessionToken) return;
        await queryClient.invalidateQueries({ queryKey: ['cart', user.id] });
        setState('idle');
      } catch (error) {
        if (getAccessToken() !== sessionToken) return;
        setState(error instanceof ApiError && error.status === 409 ? 'conflict' : 'error');
        setMessage(failureMessage(error));
        setConflicts(conflictDetails(error));
      }
    })();
    inFlight.current = { key: inFlightKey, promise };
    try {
      await promise;
    } finally {
      if (inFlight.current?.promise === promise) inFlight.current = null;
    }
  }, [queryClient, user]);

  useEffect(() => {
    if (ready && user) void Promise.resolve().then(retry);
    if (!user) {
      void Promise.resolve().then(() => {
        setState('idle');
        setMessage(null);
        setConflicts({});
      });
    }
  }, [ready, retry, user]);

  return <CartSyncContext.Provider value={{ state, message, conflicts, retry }}>{children}</CartSyncContext.Provider>;
}

export function useCartSync() {
  const value = useContext(CartSyncContext);
  if (!value) throw new Error('useCartSync must be used inside CartSyncProvider.');
  return value;
}
