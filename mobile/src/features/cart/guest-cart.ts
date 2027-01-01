import AsyncStorage from '@react-native-async-storage/async-storage';

const cartKey = 'threadline.guest.cart.v1';
const syncKey = 'threadline.guest.cart-sync.v1';
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type GuestCartLine = { variant_id: string; product_slug: string; quantity: number };
type PendingSync = { customer_id: string; snapshot: GuestCartLine[]; idempotency_key: string };

export class PendingCartSyncUnresolvedError extends Error {
  constructor() {
    super('A previous cart sync has an unknown result. Retry that exact cart before syncing another snapshot.');
    this.name = 'PendingCartSyncUnresolvedError';
  }
}

async function assertGuestCartEditable() {
  if (!(await AsyncStorage.getItem(syncKey))) return;
  if (await AsyncStorage.getItem(cartKey) !== null) throw new PendingCartSyncUnresolvedError();
  // Cart removal happens only after the backend has accepted the pending snapshot.
  await AsyncStorage.removeItem(syncKey);
}

function isDefinitiveSyncRejection(error: unknown) {
  if (!error || typeof error !== 'object' || !('status' in error) || !('code' in error)) return false;
  const value = error as { status?: unknown; code?: unknown };
  return value.status === 409 && value.code === 'OUT_OF_STOCK'
    || value.status === 422 && value.code === 'VALIDATION_ERROR';
}

function validLine(value: unknown): value is GuestCartLine {
  if (!value || typeof value !== 'object') return false;
  const line = value as Partial<GuestCartLine>;
  return typeof line.variant_id === 'string' && line.variant_id.length > 0
    && typeof line.product_slug === 'string' && line.product_slug.length > 0
    && Number.isSafeInteger(line.quantity) && Number(line.quantity) > 0 && Number(line.quantity) <= 1000;
}

function sameSnapshot(left: GuestCartLine[], right: GuestCartLine[]) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function uuidV4() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    return (character === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}

let queue = Promise.resolve();
function serialized<T>(work: () => Promise<T>): Promise<T> {
  const operation = queue.then(work, work);
  queue = operation.then(() => undefined, () => undefined);
  return operation;
}

async function readUnlocked(): Promise<GuestCartLine[]> {
  const raw = await AsyncStorage.getItem(cartKey);
  if (raw === null) return [];
  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value) || !value.every(validLine)) throw new Error('Không thể đọc giỏ hàng trên thiết bị.');
  return value;
}

async function writeUnlocked(lines: GuestCartLine[]) {
  if (lines.length) await AsyncStorage.setItem(cartKey, JSON.stringify(lines));
  else await AsyncStorage.removeItem(cartKey);
}

export function readGuestCart() {
  return serialized(readUnlocked);
}

export function addGuestLine(line: GuestCartLine) {
  return serialized(async () => {
    await assertGuestCartEditable();
    if (!validLine(line)) throw new Error('Số lượng hoặc biến thể sản phẩm không hợp lệ.');
    const lines = await readUnlocked();
    const existing = lines.find((item) => item.variant_id === line.variant_id);
    if (existing) {
      if (existing.quantity + line.quantity > 1000) throw new Error('Số lượng sản phẩm vượt giới hạn cho phép.');
      existing.quantity += line.quantity;
    }
    else lines.push(line);
    await writeUnlocked(lines);
    return lines;
  });
}

export const addGuestCartLine = addGuestLine;

export function updateGuestLine(variantId: string, quantity: number) {
  return serialized(async () => {
    await assertGuestCartEditable();
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 1000) throw new Error('Số lượng sản phẩm không hợp lệ.');
    const lines = await readUnlocked();
    await writeUnlocked(lines.map((line) => line.variant_id === variantId ? { ...line, quantity } : line));
    return readUnlocked();
  });
}

export function removeGuestLine(variantId: string) {
  return serialized(async () => {
    await assertGuestCartEditable();
    const lines = (await readUnlocked()).filter((line) => line.variant_id !== variantId);
    await writeUnlocked(lines);
    return lines;
  });
}

export function mergeGuestCart(options: {
  customerId: string;
  sessionToken: string;
  getCurrentSession: () => { customerId: string | null; accessToken: string | null };
  sync(items: { variant_id: string; quantity: number }[], key: string): Promise<unknown>;
}) {
  return serialized(async () => {
    const snapshot = await readUnlocked();
    if (!snapshot.length) {
      await assertGuestCartEditable();
      return { synced: false, snapshot, result: null };
    }

    const assertSession = () => {
      const current = options.getCurrentSession();
      if (current.customerId !== options.customerId || current.accessToken !== options.sessionToken) {
        throw new Error('Authentication session changed before cart sync completed.');
      }
    };
    assertSession();

    let pending: PendingSync | null = null;
    const storedReceipt = await AsyncStorage.getItem(syncKey);
    if (storedReceipt) {
      let value: unknown;
      try { value = JSON.parse(storedReceipt); } catch { throw new PendingCartSyncUnresolvedError(); }
      if (value && typeof value === 'object'
        && typeof (value as PendingSync).customer_id === 'string'
        && Array.isArray((value as PendingSync).snapshot)
        && (value as PendingSync).snapshot.every(validLine)
        && typeof (value as PendingSync).idempotency_key === 'string'
        && uuidPattern.test((value as PendingSync).idempotency_key)) pending = value as PendingSync;
      else throw new PendingCartSyncUnresolvedError();
    }

    if (pending && (pending.customer_id !== options.customerId || !sameSnapshot(pending.snapshot, snapshot))) {
      throw new PendingCartSyncUnresolvedError();
    }

    const receipt: PendingSync = pending ?? { customer_id: options.customerId, snapshot, idempotency_key: uuidV4() };
    if (!pending) await AsyncStorage.setItem(syncKey, JSON.stringify(receipt));

    try {
      assertSession();
    } catch (error) {
      if (!pending) await AsyncStorage.removeItem(syncKey);
      throw error;
    }
    let result: unknown;
    try {
      result = await options.sync(snapshot.map(({ variant_id, quantity }) => ({ variant_id, quantity })), receipt.idempotency_key);
    } catch (error) {
      if (isDefinitiveSyncRejection(error)) await AsyncStorage.removeItem(syncKey);
      throw error;
    }
    assertSession();
    const current = await readUnlocked();
    if (sameSnapshot(current, snapshot)) {
      await writeUnlocked([]);
      await AsyncStorage.removeItem(syncKey);
      return { synced: true, snapshot, result };
    }
    throw new PendingCartSyncUnresolvedError();
  });
}
