import { configureCustomerApi, getConfiguredCustomerApi } from './customer-api';
import { clearSession, getAccessToken } from '../features/auth/session-store';

configureCustomerApi({
  getAccessToken,
  onUnauthorized: (requestToken) => clearSession(requestToken),
});

export const customerApi = getConfiguredCustomerApi();
