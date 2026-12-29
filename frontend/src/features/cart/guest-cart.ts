export const guestCartStorageKey = "threadline.guest.cart.v1";
export const cartPriceObservationsStorageKey = "threadline.cart.price-observations.v1";
const pendingCartSyncStorageKey = "threadline.guest.cart-sync.v1";

export type GuestCartLine = {
  variant_id: string;
  product_slug: string;
  quantity: number;
};

export function readCartPriceObservations(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(cartPriceObservationsStorageKey);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter((entry): entry is [string, string] =>
        typeof entry[1] === "string" && Number.isFinite(Number(entry[1])),
      ),
    );
  } catch {
    return {};
  }
}

export function observeCartPrice(variantId: string, price: string) {
  try {
    const observations = readCartPriceObservations();
    observations[variantId] = price;
    window.localStorage.setItem(cartPriceObservationsStorageKey, JSON.stringify(observations));
  } catch {
    // Price observations are display-only and must not block cart actions.
  }
}

export function forgetCartPrice(variantId: string) {
  try {
    const observations = readCartPriceObservations();
    delete observations[variantId];
    if (Object.keys(observations).length) {
      window.localStorage.setItem(cartPriceObservationsStorageKey, JSON.stringify(observations));
    } else {
      window.localStorage.removeItem(cartPriceObservationsStorageKey);
    }
  } catch {
    // Price observations are display-only and must not block cart actions.
  }
}

function isGuestLine(value: unknown): value is GuestCartLine {
  if (!value || typeof value !== "object") return false;
  const line = value as Partial<GuestCartLine>;
  return typeof line.variant_id === "string"
    && line.variant_id.length > 0
    && typeof line.product_slug === "string"
    && line.product_slug.length > 0
    && Number.isSafeInteger(line.quantity)
    && Number(line.quantity) > 0;
}

export function readGuestCart(): GuestCartLine[] {
  try {
    const raw = window.localStorage.getItem(guestCartStorageKey);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.every(isGuestLine)) {
      window.localStorage.removeItem(guestCartStorageKey);
      return [];
    }
    return parsed;
  } catch {
    return [];
  }
}

function writeGuestCart(lines: GuestCartLine[]) {
  try {
    if (lines.length) window.localStorage.setItem(guestCartStorageKey, JSON.stringify(lines));
    else window.localStorage.removeItem(guestCartStorageKey);
    return true;
  } catch {
    return false;
  }
}

export function addGuestCartLine(line: GuestCartLine) {
  const lines = readGuestCart();
  const existing = lines.find((item) => item.variant_id === line.variant_id);
  if (existing) {
    existing.quantity += line.quantity;
    existing.product_slug = line.product_slug;
  } else {
    lines.push(line);
  }
  return writeGuestCart(lines);
}

export function updateGuestCartLine(variantId: string, quantity: number) {
  const lines = readGuestCart().map((line) =>
    line.variant_id === variantId ? { ...line, quantity } : line,
  );
  return writeGuestCart(lines);
}

export function removeGuestCartLine(variantId: string) {
  return writeGuestCart(readGuestCart().filter((line) => line.variant_id !== variantId));
}

export function clearGuestCartIfUnchanged(snapshot: GuestCartLine[]) {
  try {
    const current = readGuestCart();
    if (JSON.stringify(current) !== JSON.stringify(snapshot)) return false;
    return writeGuestCart([]);
  } catch {
    return false;
  }
}

export function pendingCartSyncKey(snapshot: GuestCartLine[], userId: string): string | null {
  try {
    const serialized = JSON.stringify(snapshot);
    const stored = window.localStorage.getItem(pendingCartSyncStorageKey);
    if (stored) {
      const pending: unknown = JSON.parse(stored);
      if (
        pending && typeof pending === "object"
        && "userId" in pending && pending.userId === userId
        && "snapshot" in pending && JSON.stringify(pending.snapshot) === serialized
        && "key" in pending && typeof pending.key === "string"
        && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(pending.key)
      ) {
        return pending.key;
      }
    }
    const key = crypto.randomUUID();
    window.localStorage.setItem(
      pendingCartSyncStorageKey,
      JSON.stringify({ userId, snapshot, key }),
    );
    return key;
  } catch {
    return null;
  }
}

export function clearPendingCartSyncIfUnchanged(snapshot: GuestCartLine[], userId: string) {
  try {
    const stored = window.localStorage.getItem(pendingCartSyncStorageKey);
    if (!stored) return;
    const pending: unknown = JSON.parse(stored);
    if (
      pending && typeof pending === "object"
      && "userId" in pending && pending.userId === userId
      && "snapshot" in pending && JSON.stringify(pending.snapshot) === JSON.stringify(snapshot)
    ) {
      window.localStorage.removeItem(pendingCartSyncStorageKey);
    }
  } catch {
    // A stale pending operation is harmless; the server key is scoped to its cart.
  }
}
