import { requestApi, requestApiWithMeta } from "@/lib/api-client";
import type {
  ApiPagination,
  CartItem,
  CheckoutPreview,
  CustomerAddress,
  CustomerCart,
  CustomerOrder,
  CustomerOrderSummary,
  OrderPayment,
} from "@/types/api";

export function getCart(signal?: AbortSignal) {
  return requestApi<CustomerCart>("/me/cart", { signal });
}

export function addCartItem(variantId: string, quantity: number) {
  return requestApi<CartItem>("/me/cart/items", {
    method: "POST",
    body: { variant_id: variantId, quantity },
  });
}

export function updateCartItem(itemId: string, quantity: number) {
  return requestApi<CartItem>(`/me/cart/items/${encodeURIComponent(itemId)}`, {
    method: "PATCH",
    body: { quantity },
  });
}

export function removeCartItem(itemId: string) {
  return requestApi<{ deleted: true }>(`/me/cart/items/${encodeURIComponent(itemId)}`, {
    method: "DELETE",
  });
}

export function syncCart(items: Array<{ variant_id: string; quantity: number }>, idempotencyKey: string) {
  return requestApi<CustomerCart>("/me/cart/sync", {
    method: "PUT",
    body: { items, idempotency_key: idempotencyKey },
  });
}

export function listCheckoutAddresses(signal?: AbortSignal) {
  return requestApiWithMeta<CustomerAddress[]>("/me/addresses?page=1&limit=100", { signal });
}

export function previewCheckout(addressId: string, signal?: AbortSignal) {
  return requestApi<CheckoutPreview>("/checkout/preview", {
    method: "POST",
    body: { address_id: addressId },
    signal,
  });
}

export function createOrder(input: {
  address_id: string;
  quote_token: string;
  payment_method: "cod" | "payos";
  customer_note?: string;
}) {
  return requestApi<CustomerOrderSummary & { payment?: OrderPayment["attempts"][number] }>("/orders", { method: "POST", body: input });
}

export async function listOrders(page: number, signal?: AbortSignal) {
  const result = await requestApiWithMeta<CustomerOrderSummary[]>(
    `/me/orders?page=${page}&limit=20`,
    { signal },
  );
  return { orders: result.data, pagination: result.meta as ApiPagination };
}

export function getOrder(id: string, signal?: AbortSignal) {
  return requestApi<CustomerOrder>(`/me/orders/${encodeURIComponent(id)}`, { signal });
}

export function getOrderStatusHistory(id: string, signal?: AbortSignal) {
  return requestApi<CustomerOrder["status_history"]>(
    `/me/orders/${encodeURIComponent(id)}/status-history`,
    { signal },
  );
}

export function requestOrderCancellation(id: string, reason: string) {
  return requestApi<CustomerOrderSummary>(`/me/orders/${encodeURIComponent(id)}/cancellation`, {
    method: "POST",
    body: { cancel_reason: reason },
  });
}

export function getOrderPayment(id: string, signal?: AbortSignal) {
  return requestApi<OrderPayment>(`/me/orders/${encodeURIComponent(id)}/payment`, { signal });
}

export function checkOrderPayment(id: string) {
  return requestApi<OrderPayment>(`/me/orders/${encodeURIComponent(id)}/payment/check`, { method: "POST" });
}

export function retryOrderPayment(id: string) {
  return requestApi<OrderPayment>(`/me/orders/${encodeURIComponent(id)}/payment/retry`, { method: "POST" });
}

export function cancelOrderPayment(id: string) {
  return requestApi<OrderPayment>(`/me/orders/${encodeURIComponent(id)}/payment/cancel`, { method: "POST" });
}
