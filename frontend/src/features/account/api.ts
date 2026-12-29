import { requestApi, requestApiWithMeta } from "@/lib/api-client";
import type { ApiPagination, CustomerAddress, CustomerAddressInput } from "@/types/api";

export async function listAddresses(page: number, signal?: AbortSignal) {
  const result = await requestApiWithMeta<CustomerAddress[]>(
    `/me/addresses?page=${page}&limit=20`,
    { signal },
  );
  return { addresses: result.data, pagination: result.meta as ApiPagination };
}

export function createAddress(input: CustomerAddressInput) {
  return requestApi<CustomerAddress>("/me/addresses", {
    method: "POST",
    body: input,
  });
}

export function updateAddress(id: string, input: Partial<CustomerAddressInput>) {
  return requestApi<CustomerAddress>(`/me/addresses/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: input,
  });
}

export function setAddressDefault(id: string) {
  return requestApi<{ id: string; is_default: true }>(
    `/me/addresses/${encodeURIComponent(id)}/default`,
    { method: "PUT", body: {} },
  );
}

export function deleteAddress(id: string) {
  return requestApi<{ deleted: true }>(`/me/addresses/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
