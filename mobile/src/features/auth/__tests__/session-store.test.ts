import * as SecureStore from 'expo-secure-store';
import { clearSession, getAccessToken, restoreSession, saveSession } from '../session-store';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

describe('secure auth session', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
    (SecureStore.setItemAsync as jest.Mock).mockResolvedValue(undefined);
    (SecureStore.deleteItemAsync as jest.Mock).mockResolvedValue(undefined);
    await clearSession();
    jest.clearAllMocks();
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
    (SecureStore.setItemAsync as jest.Mock).mockResolvedValue(undefined);
    (SecureStore.deleteItemAsync as jest.Mock).mockResolvedValue(undefined);
  });

  it('writes the bearer session to SecureStore and exposes only the in-memory token', async () => {
    const session = { access_token: 'jwt-token', expires_at: '2099-01-01T00:00:00Z' };
    await saveSession(session);

    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('threadline.auth.session.v1', JSON.stringify(session));
    expect(getAccessToken()).toBe('jwt-token');
  });

  it('restores only a valid, unexpired session and removes expired credentials', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce(JSON.stringify({
      access_token: 'old-token',
      expires_at: '2000-01-01T00:00:00Z',
    }));

    await expect(restoreSession()).resolves.toBeNull();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('threadline.auth.session.v1');
    expect(getAccessToken()).toBeNull();
  });

  it('does not let a stale 401 clear a newer login', async () => {
    await saveSession({ access_token: 'new-token', expires_at: '2099-01-01T00:00:00Z' });
    await clearSession('old-token');

    expect(getAccessToken()).toBe('new-token');
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
  });

  it('finishes clearing the previous persisted session before writing a new login', async () => {
    await saveSession({ access_token: 'old-token', expires_at: '2099-01-01T00:00:00Z' });
    const newer = { access_token: 'new-token', expires_at: '2099-01-01T00:00:00Z' };
    const deleting = clearSession('old-token');
    const saving = saveSession(newer);
    await Promise.all([deleting, saving]);
    const deleteCall = jest.mocked(SecureStore.deleteItemAsync).mock.invocationCallOrder.at(-1)!;
    const saveCall = jest.mocked(SecureStore.setItemAsync).mock.invocationCallOrder.at(-1)!;
    expect(deleteCall).toBeLessThan(saveCall);
    expect(getAccessToken()).toBe('new-token');
  });
});
