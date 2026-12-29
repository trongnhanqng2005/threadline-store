import { ApiError, readApi } from "@/lib/api-client";
import type {
  ApiEnvelope,
  Category,
  Color,
  ProductDetail,
  ProductFilters,
  ProductPage,
  ProductSummary,
  Size,
  StorefrontSettings,
} from "@/types/api";

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || "/api/v1").replace(/\/+$/, "");

function withQuery(path: string, values: Record<string, string | number | undefined>) {
  const query = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && String(value).trim() !== "") query.set(key, String(value));
  });
  const suffix = query.toString();
  return `${apiBaseUrl}${path}${suffix ? `?${suffix}` : ""}`;
}

export function getCategories(signal?: AbortSignal) {
  return readApi<Category[]>(withQuery("/categories", { tree: "true" }), signal);
}

export function getColors(signal?: AbortSignal) {
  return readApi<Color[]>(`${apiBaseUrl}/colors`, signal);
}

export function getSizes(signal?: AbortSignal) {
  return readApi<Size[]>(withQuery("/sizes", { sort_by: "sort_order", sort_order: "asc" }), signal);
}

export async function getProducts(filters: ProductFilters, signal?: AbortSignal): Promise<ProductPage> {
  const response = await fetch(
    withQuery("/products", {
      q: filters.q,
      category_id: filters.category_id,
      color_id: filters.color_id,
      size_id: filters.size_id,
      min_price: filters.min_price,
      max_price: filters.max_price,
      sort_by: filters.sort_by ?? "created_at",
      sort_order: filters.sort_order ?? "desc",
      page: filters.page ?? 1,
      limit: filters.limit ?? 20,
    }),
    { headers: { Accept: "application/json" }, cache: "no-store", signal },
  );

  const envelope: ApiEnvelope<ProductSummary[]> | null = await response.json().catch(() => null);
  if (!response.ok || envelope?.success !== true) {
    throw new ApiError(
      envelope?.success === false
        ? envelope.error.message
        : `API response was unsuccessful (HTTP ${response.status}).`,
      response.status,
      envelope?.success === false ? envelope.error.code : undefined,
    );
  }

  const meta = envelope.meta;
  return {
    products: envelope.data,
    page: Number(meta.page ?? filters.page ?? 1),
    limit: Number(meta.limit ?? filters.limit ?? 20),
    total: Number(meta.total ?? envelope.data.length),
    total_pages: Number(meta.total_pages ?? 1),
  };
}

export function getProductBySlug(slug: string, signal?: AbortSignal) {
  return readApi<ProductDetail>(`${apiBaseUrl}/products/slug/${encodeURIComponent(slug)}`, signal);
}

export function getStorefrontSettings(signal?: AbortSignal) {
  return readApi<StorefrontSettings>(`${apiBaseUrl}/storefront/settings`, signal);
}
