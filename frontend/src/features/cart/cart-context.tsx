import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/auth-context";
import { getStoredAccessToken } from "@/lib/auth-session";
import { ApiError } from "@/lib/api-client";
import {
  clearGuestCartIfUnchanged,
  clearPendingCartSyncIfUnchanged,
  pendingCartSyncKey,
  readGuestCart,
} from "@/features/cart/guest-cart";
import { syncCart } from "@/features/cart/api";

type SyncState = "idle" | "syncing" | "conflict" | "error";
type CartContextValue = {
  syncState: SyncState;
  syncMessage: string | null;
  conflicts: Record<string, string>;
  retrySync: () => Promise<void>;
};

const CartContext = createContext<CartContextValue | null>(null);

function failureMessage(error: unknown) {
  if (error instanceof ApiError && error.status === 409) {
    return "Một số sản phẩm trong giỏ chưa thể đồng bộ. Hãy kiểm tra số lượng còn hàng rồi thử lại.";
  }
  if (error instanceof ApiError && error.status >= 500) {
    return "Chưa thể đồng bộ giỏ hàng với cửa hàng. Giỏ khách vẫn được giữ lại.";
  }
  return "Chưa thể đồng bộ giỏ hàng. Giỏ khách vẫn được giữ lại.";
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const auth = useAuth();
  const queryClient = useQueryClient();
  const [syncState, setSyncState] = useState<SyncState>("idle");
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<Record<string, string>>({});
  const action = useRef(0);
  const inFlight = useRef<{ token: string; promise: Promise<void> } | null>(null);
  const attempted = useRef(new Set<string>());

  async function runSync(allowRetry = false) {
    const token = getStoredAccessToken();
    if (!token || auth.status !== "authenticated" || auth.user?.role_code !== "customer") return;
    const userId = String(auth.user.id);
    if (!allowRetry && (window.location.pathname === "/login" || window.location.pathname === "/register")) return;
    if (inFlight.current?.token === token) return inFlight.current.promise;
    const sync = async () => {
      if (getStoredAccessToken() !== token || auth.status !== "authenticated" || String(auth.user?.id) !== userId) return;
      const currentSnapshot = readGuestCart();
      if (!currentSnapshot.length) return;
      const operationKey = pendingCartSyncKey(currentSnapshot, userId);
      if (!operationKey) {
        setSyncState("error");
        setSyncMessage("Chưa thể lưu yêu cầu đồng bộ an toàn. Giỏ khách vẫn được giữ lại.");
        return;
      }
      const attemptKey = `${userId}:${JSON.stringify(currentSnapshot)}`;
      if (!allowRetry && attempted.current.has(attemptKey)) return;
      attempted.current.add(attemptKey);
      const currentAction = ++action.current;
      setSyncState("syncing");
      setSyncMessage(null);
      setConflicts({});
      const request = syncCart(
        currentSnapshot.map(({ variant_id, quantity }) => ({ variant_id, quantity })),
        operationKey,
      )
        .then(() => {
          if (action.current !== currentAction || getStoredAccessToken() !== token) return;
          const cleared = clearGuestCartIfUnchanged(currentSnapshot);
          if (cleared) clearPendingCartSyncIfUnchanged(currentSnapshot, userId);
          void queryClient.invalidateQueries({ queryKey: ["customer-cart"] });
          setSyncState(cleared ? "idle" : "error");
          if (!cleared) setSyncMessage("Giỏ hàng đã đồng bộ nhưng không thể xóa bản lưu trên thiết bị. Hãy kiểm tra giỏ hàng trước khi thử lại.");
        })
        .catch((error: unknown) => {
          if (action.current !== currentAction || getStoredAccessToken() !== token) return;
          setSyncState(error instanceof ApiError && error.status === 409 ? "conflict" : "error");
          setSyncMessage(failureMessage(error));
          if (error instanceof ApiError && Array.isArray(error.details.items)) {
            const next: Record<string, string> = {};
            for (const issue of error.details.items) {
              if (!issue || typeof issue !== "object") continue;
              const item = issue as { variant_id?: unknown; reason?: unknown; available_quantity?: unknown };
              if (typeof item.variant_id !== "string" && typeof item.variant_id !== "number") continue;
              const reason = item.reason === "unavailable"
                ? "Biến thể không còn kinh doanh."
                : item.reason === "insufficient_stock"
                  ? "Số lượng trong giỏ vượt quá tồn kho."
                  : item.reason === "quantity_limit"
                    ? "Số lượng trong giỏ vượt giới hạn."
                    : "Không đủ điều kiện đồng bộ.";
              const availability = typeof item.available_quantity === "number"
                ? ` Còn ${item.available_quantity}.`
                : "";
              next[String(item.variant_id)] = reason + availability;
            }
            setConflicts(next);
          }
        })
        .finally(() => {
          if (inFlight.current?.promise === request) inFlight.current = null;
        });
      inFlight.current = { token, promise: request };
      return request;
    };
    return navigator.locks
      ? navigator.locks.request("threadline-guest-cart-sync", sync)
      : sync();
  }

  useEffect(() => {
    action.current += 1;
    if (auth.status !== "authenticated" || auth.user?.role_code !== "customer") {
      setSyncState("idle");
      setSyncMessage(null);
      setConflicts({});
      return;
    }
    const snapshot = readGuestCart();
    if (snapshot.length) void runSync();
  }, [auth.status, auth.user?.id, auth.user?.role_code]);

  async function retrySync() {
    await runSync(true);
  }

  return (
    <CartContext.Provider value={{ syncState, syncMessage, conflicts, retrySync }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCartSync() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCartSync must be used within CartProvider.");
  return context;
}
