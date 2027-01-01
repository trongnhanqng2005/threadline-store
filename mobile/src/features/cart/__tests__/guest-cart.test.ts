import { addGuestLine, mergeGuestCart, readGuestCart } from '../guest-cart';
import { ApiError } from '../../../api/client';

const mockStorage = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn((key: string) => Promise.resolve(mockStorage.get(key) ?? null)),
    setItem: jest.fn((key: string, value: string) => { mockStorage.set(key, value); return Promise.resolve(); }),
    removeItem: jest.fn((key: string) => { mockStorage.delete(key); return Promise.resolve(); }),
  },
}));

describe('guest cart sync', () => {
  beforeEach(() => mockStorage.clear());

  function session(customerId = '42', accessToken = 'token-1') {
    return {
      customerId,
      sessionToken: accessToken,
      getCurrentSession: () => ({ customerId, accessToken }),
    };
  }

  it('reuses the same idempotency key after an uncertain sync and clears only after success', async () => {
    await addGuestLine({ variant_id: '901', product_slug: 'ao-thun', quantity: 2 });
    const keys: string[] = [];
    await expect(mergeGuestCart({ ...session(), sync: async (_items, key) => {
      keys.push(key);
      throw new Error('Network ended before response.');
    } })).rejects.toThrow('Network ended before response.');
    expect((await readGuestCart()).map((line) => line.quantity)).toEqual([2]);

    const result = await mergeGuestCart({ ...session(), sync: async (items, key) => {
      keys.push(key);
      expect(items).toEqual([{ variant_id: '901', quantity: 2 }]);
      return { items: [] };
    } });

    expect(result.synced).toBe(true);
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/i);
    expect(keys[1]).toBe(keys[0]);
    expect(await readGuestCart()).toEqual([]);
  });

  it('retains guest lines on server conflict', async () => {
    const line = { variant_id: '901', product_slug: 'ao-thun', quantity: 2 };
    await addGuestLine(line);
    await expect(mergeGuestCart({ ...session(), sync: async () => { throw new ApiError('out of stock', 409, 'OUT_OF_STOCK'); } })).rejects.toMatchObject({ code: 'OUT_OF_STOCK' });
    expect(await readGuestCart()).toEqual([line]);
  });

  it('recovers an orphaned receipt when the accepted cart was already cleared', async () => {
    const line = { variant_id: '901', product_slug: 'ao-thun', quantity: 1 };
    await addGuestLine(line);
    await expect(mergeGuestCart({ ...session(), sync: async () => { throw new Error('timeout'); } })).rejects.toThrow('timeout');
    mockStorage.delete('threadline.guest.cart.v1');
    await expect(addGuestLine(line)).resolves.toEqual([line]);
    expect(mockStorage.has('threadline.guest.cart-sync.v1')).toBe(false);
  });

  it('does not issue a new key for an edited snapshot while a prior result is unknown', async () => {
    await addGuestLine({ variant_id: '901', product_slug: 'ao-thun', quantity: 2 });
    await expect(mergeGuestCart({ ...session(), sync: async () => { throw new Error('timeout'); } })).rejects.toThrow('timeout');
    await expect(addGuestLine({ variant_id: '902', product_slug: 'ao-khoac', quantity: 1 })).rejects.toThrow('previous cart sync has an unknown result');
    expect(await readGuestCart()).toHaveLength(1);
    await expect(mergeGuestCart({ ...session(), sync: async () => null })).resolves.toMatchObject({ synced: true });
  });

  it('binds a pending receipt to its customer and checks the exact session before and after dispatch', async () => {
    await addGuestLine({ variant_id: '901', product_slug: 'ao-thun', quantity: 1 });
    await expect(mergeGuestCart({ ...session('42'), sync: async () => { throw new Error('timeout'); } })).rejects.toThrow('timeout');
    await expect(mergeGuestCart({ ...session('43', 'token-2'), sync: async () => null })).rejects.toThrow('previous cart sync has an unknown result');

    let currentToken = 'token-1';
    let calls = 0;
    await expect(mergeGuestCart({
      ...session(),
      getCurrentSession: () => ({ customerId: '42', accessToken: currentToken }),
      sync: async () => { calls += 1; currentToken = 'token-2'; return null; },
    })).rejects.toThrow('Authentication session changed');
    expect(calls).toBe(1);
    expect(await readGuestCart()).toHaveLength(1);
  });

  it('does not dispatch or persist a receipt when the exact session changed before dispatch', async () => {
    await addGuestLine({ variant_id: '901', product_slug: 'ao-thun', quantity: 1 });
    let calls = 0;
    await expect(mergeGuestCart({
      ...session(),
      getCurrentSession: () => ({ customerId: '42', accessToken: 'new-token' }),
      sync: async () => { calls += 1; return null; },
    })).rejects.toThrow('Authentication session changed');
    expect(calls).toBe(0);
    expect(mockStorage.has('threadline.guest.cart-sync.v1')).toBe(false);
  });

  it('releases a definitive transactional conflict so a corrected snapshot can get a new key', async () => {
    await addGuestLine({ variant_id: '901', product_slug: 'ao-thun', quantity: 2 });
    const keys: string[] = [];
    await expect(mergeGuestCart({ ...session(), sync: async (_items, key) => { keys.push(key); throw new ApiError('out of stock', 409, 'OUT_OF_STOCK'); } })).rejects.toMatchObject({ code: 'OUT_OF_STOCK' });
    await addGuestLine({ variant_id: '902', product_slug: 'ao-khoac', quantity: 1 });
    await mergeGuestCart({ ...session(), sync: async (_items, key) => { keys.push(key); return null; } });
    expect(keys[1]).not.toBe(keys[0]);
  });

  it('keeps the receipt after an idempotency-key conflict because the earlier result may have applied', async () => {
    await addGuestLine({ variant_id: '901', product_slug: 'ao-thun', quantity: 2 });
    await expect(mergeGuestCart({ ...session(), sync: async () => { throw new ApiError('key reused', 409, 'IDEMPOTENCY_KEY_REUSED'); } })).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
    await expect(addGuestLine({ variant_id: '902', product_slug: 'ao-khoac', quantity: 1 })).rejects.toThrow('previous cart sync has an unknown result');
    expect(await readGuestCart()).toHaveLength(1);
  });
});
