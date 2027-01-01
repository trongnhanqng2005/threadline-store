import { getApiBaseUrl } from "../lib/api-config";
import { createApiClient, type RequestOptions } from "./client";
import type {
  AddressInput,
  ApiPagination,
  AuthResponse,
  Category,
  CheckoutPreview,
  CustomerAddress,
  CustomerCart,
  CustomerOrder,
  CustomerOrderSummary,
  CurrentUser,
  OrderPayment,
  OrderStatusHistory,
  ProductDetail,
  ProductSummary,
  StorefrontSettings,
} from "./types";

export type ProductQuery = {
  q?: string;
  category_id?: number;
  color_id?: number;
  size_id?: number;
  min_price?: string;
  max_price?: string;
  sort_by?: "name" | "created_at" | "price";
  sort_order?: "asc" | "desc";
  page?: number;
  limit?: number;
};

export type AddressList = { data: CustomerAddress[]; pagination: ApiPagination };
export type OrderList = { data: CustomerOrderSummary[]; pagination: ApiPagination };

function queryString(values: Record<string, string | number | boolean | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

function paginated<T>(data: T[], meta: Record<string, unknown>): { data: T[]; pagination: ApiPagination } {
  return { data, pagination: meta as ApiPagination };
}

export function createCustomerApi(options: { baseUrl?: string; getAccessToken?: () => string | null | Promise<string | null>; onUnauthorized?: (requestToken: string) => void | Promise<void> } = {}) {
  let client: ReturnType<typeof createApiClient> | null = null;
  const getClient = () => client ??= createApiClient({ baseUrl: options.baseUrl ?? getApiBaseUrl(), getAccessToken: options.getAccessToken, onUnauthorized: options.onUnauthorized });
  const request = <T,>(path: string, requestOptions?: RequestOptions) => getClient().request<T>(path, requestOptions);
  const requestWithMeta = <T,>(path: string, requestOptions?: RequestOptions) => getClient().requestWithMeta<T>(path, requestOptions);

  return {
    auth: {
      register: (input: { full_name: string; email: string; phone?: string | null; password: string }) =>
        request<AuthResponse>("/auth/register", { method: "POST", body: input, authenticated: false }),
      login: (input: { email: string; password: string; remember_me: boolean }) =>
        request<AuthResponse>("/auth/login", { method: "POST", body: input, authenticated: false }),
      logout: () => request<{ logged_out: true }>("/auth/logout", { method: "POST", body: {} }),
      me: (signal?: AbortSignal) => request<CurrentUser>("/me", { signal }),
      updateMe: (input: Partial<Pick<CurrentUser, "full_name" | "phone">>) =>
        request<Pick<CurrentUser, "id" | "full_name" | "email" | "phone">>("/me", { method: "PATCH", body: input }),
    },
    addresses: {
      list: async (page = 1, limit = 20, signal?: AbortSignal) => {
        const result = await requestWithMeta<CustomerAddress[]>(`/me/addresses${queryString({ page, limit })}`, { signal });
        return paginated(result.data, result.meta);
      },
      get: (id: string, signal?: AbortSignal) => request<CustomerAddress>(`/me/addresses/${encodeURIComponent(id)}`, { signal }),
      create: (input: AddressInput) => request<CustomerAddress>("/me/addresses", { method: "POST", body: input }),
      update: (id: string, input: Partial<AddressInput>) => request<CustomerAddress>(`/me/addresses/${encodeURIComponent(id)}`, { method: "PATCH", body: input }),
      setDefault: (id: string) => request<{ id: string; is_default: true }>(`/me/addresses/${encodeURIComponent(id)}/default`, { method: "PUT", body: {} }),
      remove: (id: string) => request<{ deleted: true }>(`/me/addresses/${encodeURIComponent(id)}`, { method: "DELETE" }),
    },
    catalog: {
      categories: (signal?: AbortSignal) => request<Category[]>("/categories", { authenticated: false, signal }),
      colors: (signal?: AbortSignal) => request<{ id: number; name: string; hex_code: string }[]>("/colors", { authenticated: false, signal }),
      sizes: (signal?: AbortSignal) => request<{ id: number; name: string; sort_order: number }[]>("/sizes", { authenticated: false, signal }),
      products: async (query: ProductQuery = {}, signal?: AbortSignal) => {
        const result = await requestWithMeta<ProductSummary[]>(`/products${queryString(query)}`, { authenticated: false, signal });
        return paginated(result.data, result.meta);
      },
      product: (id: string, signal?: AbortSignal) => request<ProductDetail>(`/products/${encodeURIComponent(id)}`, { authenticated: false, signal }),
      productBySlug: (slug: string, signal?: AbortSignal) => request<ProductDetail>(`/products/slug/${encodeURIComponent(slug)}`, { authenticated: false, signal }),
      settings: (signal?: AbortSignal) => request<StorefrontSettings>("/storefront/settings", { authenticated: false, signal }),
    },
    cart: {
      get: (signal?: AbortSignal) => request<CustomerCart>("/me/cart", { signal }),
      add: (variantId: string, quantity: number) => request<{ id: string; variant_id: string; quantity: number }>("/me/cart/items", { method: "POST", body: { variant_id: variantId, quantity } }),
      update: (itemId: string, quantity: number) => request<{ id: string; variant_id: string; quantity: number }>(`/me/cart/items/${encodeURIComponent(itemId)}`, { method: "PATCH", body: { quantity } }),
      remove: (itemId: string) => request<{ deleted: true }>(`/me/cart/items/${encodeURIComponent(itemId)}`, { method: "DELETE" }),
      sync: (items: { variant_id: string; quantity: number }[], idempotencyKey: string) => request<CustomerCart>("/me/cart/sync", { method: "PUT", body: { items, idempotency_key: idempotencyKey } }),
    },
    checkout: {
      preview: (addressId: string) => request<CheckoutPreview>("/checkout/preview", { method: "POST", body: { address_id: addressId } }),
      createOrder: (input: { address_id: string; quote_token: string; payment_method: "cod" | "payos"; customer_note?: string }) =>
        request<CustomerOrderSummary & { payment?: OrderPayment["attempts"][number] }>("/orders", { method: "POST", body: input }),
    },
    orders: {
      list: async (query: { page?: number; limit?: number; order_status?: string; from?: string; to?: string } = {}, signal?: AbortSignal) => {
        const result = await requestWithMeta<CustomerOrderSummary[]>(`/me/orders${queryString(query)}`, { signal });
        return paginated(result.data, result.meta);
      },
      get: (id: string, signal?: AbortSignal) => request<CustomerOrder>(`/me/orders/${encodeURIComponent(id)}`, { signal }),
      statusHistory: (id: string, signal?: AbortSignal) => request<OrderStatusHistory[]>(`/me/orders/${encodeURIComponent(id)}/status-history`, { signal }),
      requestCancellation: (id: string, reason: string) => request<Pick<CustomerOrderSummary, "id" | "order_status"> & { cancel_reason: string }>(`/me/orders/${encodeURIComponent(id)}/cancellation`, { method: "POST", body: { cancel_reason: reason } }),
    },
    payments: {
      get: (orderId: string, signal?: AbortSignal) => request<OrderPayment>(`/me/orders/${encodeURIComponent(orderId)}/payment`, { signal }),
      check: (orderId: string) => request<OrderPayment>(`/me/orders/${encodeURIComponent(orderId)}/payment/check`, { method: "POST" }),
      retry: (orderId: string) => request<OrderPayment>(`/me/orders/${encodeURIComponent(orderId)}/payment/retry`, { method: "POST" }),
      cancel: (orderId: string) => request<OrderPayment>(`/me/orders/${encodeURIComponent(orderId)}/payment/cancel`, { method: "POST" }),
    },
  };
}

export type CustomerApi = ReturnType<typeof createCustomerApi>;

let configuredCustomerApi: CustomerApi | null = null;

export function configureCustomerApi(options: { baseUrl?: string; getAccessToken?: () => string | null | Promise<string | null>; onUnauthorized?: (requestToken: string) => void | Promise<void> }): void {
  configuredCustomerApi = createCustomerApi(options);
}

export function getConfiguredCustomerApi(): CustomerApi {
  if (!configuredCustomerApi) throw new Error("configureCustomerApi must be called before using customer API methods.");
  return configuredCustomerApi;
}

export const register = (input: Parameters<CustomerApi["auth"]["register"]>[0]) => getConfiguredCustomerApi().auth.register(input);
export const login = (input: Parameters<CustomerApi["auth"]["login"]>[0]) => getConfiguredCustomerApi().auth.login(input);
export const logout = () => getConfiguredCustomerApi().auth.logout();
export const getCurrentUser = () => getConfiguredCustomerApi().auth.me();
export const updateCurrentUser = (input: Parameters<CustomerApi["auth"]["updateMe"]>[0]) => getConfiguredCustomerApi().auth.updateMe(input);

export const getCategories = () => getConfiguredCustomerApi().catalog.categories();
export const getColors = () => getConfiguredCustomerApi().catalog.colors();
export const getSizes = () => getConfiguredCustomerApi().catalog.sizes();
export const getProducts = (query?: ProductQuery) => getConfiguredCustomerApi().catalog.products(query);
export const getProduct = (id: string) => getConfiguredCustomerApi().catalog.product(id);
export const getProductBySlug = (slug: string) => getConfiguredCustomerApi().catalog.productBySlug(slug);
export const getStorefrontSettings = () => getConfiguredCustomerApi().catalog.settings();

export const listAddresses = (page?: number, limit?: number) => getConfiguredCustomerApi().addresses.list(page, limit);
export const getAddress = (id: string) => getConfiguredCustomerApi().addresses.get(id);
export const createAddress = (input: AddressInput) => getConfiguredCustomerApi().addresses.create(input);
export const updateAddress = (id: string, input: Partial<AddressInput>) => getConfiguredCustomerApi().addresses.update(id, input);
export const setAddressDefault = (id: string) => getConfiguredCustomerApi().addresses.setDefault(id);
export const deleteAddress = (id: string) => getConfiguredCustomerApi().addresses.remove(id);

export const getCart = () => getConfiguredCustomerApi().cart.get();
export const addCartItem = (variantId: string, quantity: number) => getConfiguredCustomerApi().cart.add(variantId, quantity);
export const updateCartItem = (itemId: string, quantity: number) => getConfiguredCustomerApi().cart.update(itemId, quantity);
export const removeCartItem = (itemId: string) => getConfiguredCustomerApi().cart.remove(itemId);
export const syncCart = (items: { variant_id: string; quantity: number }[], idempotencyKey: string) => getConfiguredCustomerApi().cart.sync(items, idempotencyKey);

export const previewCheckout = (addressId: string) => getConfiguredCustomerApi().checkout.preview(addressId);
export const createOrder = (input: Parameters<CustomerApi["checkout"]["createOrder"]>[0]) => getConfiguredCustomerApi().checkout.createOrder(input);
export const listOrders = (query?: Parameters<CustomerApi["orders"]["list"]>[0]) => getConfiguredCustomerApi().orders.list(query);
export const getOrder = (id: string) => getConfiguredCustomerApi().orders.get(id);
export const getOrderStatusHistory = (id: string) => getConfiguredCustomerApi().orders.statusHistory(id);
export const requestOrderCancellation = (id: string, reason: string) => getConfiguredCustomerApi().orders.requestCancellation(id, reason);

export const getOrderPayment = (orderId: string) => getConfiguredCustomerApi().payments.get(orderId);
export const checkOrderPayment = (orderId: string) => getConfiguredCustomerApi().payments.check(orderId);
export const retryOrderPayment = (orderId: string) => getConfiguredCustomerApi().payments.retry(orderId);
export const cancelOrderPayment = (orderId: string) => getConfiguredCustomerApi().payments.cancel(orderId);
