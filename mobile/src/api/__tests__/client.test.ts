import { ApiError, createApiClient } from '../client';

describe('API session invalidation', () => {
  it('clears only the token used by an authenticated request, including malformed 401 bodies', async () => {
    const onUnauthorized = jest.fn();
    const client = createApiClient({
      baseUrl: 'https://store.example/api/v1',
      getAccessToken: () => 'request-token',
      onUnauthorized,
      fetchImpl: async () => new Response('not-json', { status: 401 }),
    });

    await expect(client.request('/me')).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledWith('request-token');
  });
});
