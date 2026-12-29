export const guestCartStorageKey = "threadline.guest.cart.v1";
export const cartPriceObservationsStorageKey = "threadline.cart.price-observations.v1";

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
