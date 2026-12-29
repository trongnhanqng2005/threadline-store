export type ApiEnvelope<T> =
  | { success: true; data: T; error: null; meta: Record<string, unknown> }
  | {
      success: false;
      data: null;
      error: { code: string; message: string; details: Record<string, unknown> };
      meta: Record<string, unknown>;
    };

export type ApiId = string | number;

export type Category = {
  id: ApiId;
  parent_id: ApiId | null;
  name: string;
  slug: string;
  sort_order?: number;
  children?: Category[];
};

export type Color = { id: ApiId; name: string; hex_code: string };
export type Size = { id: ApiId; name: string; sort_order: number };

export type ProductSummary = {
  id: ApiId;
  category_id: ApiId;
  name: string;
  slug: string;
  status: string;
  primary_image_url: string | null;
  price_min: string;
  price_max: string;
};

export type ProductImage = {
  id: ApiId;
  color_id: ApiId | null;
  image_url: string;
  is_primary: boolean;
  sort_order: number;
};

export type ProductVariant = {
  id: ApiId;
  color: Color;
  size: Size;
  sku: string;
  price: string;
  stock_quantity: number;
  is_active: boolean;
};

export type ProductDetail = ProductSummary & {
  description: string | null;
  images: ProductImage[];
  variants: ProductVariant[];
};

export type StorefrontSettings = {
  store_name: string;
  store_phone: string;
  store_email: string;
  store_address: string;
  shipping_flat_fee: string;
  return_policy: string;
};

export type ProductFilters = {
  q?: string;
  category_id?: string;
  color_id?: string;
  size_id?: string;
  min_price?: string;
  max_price?: string;
  sort_by?: "name" | "created_at" | "price";
  sort_order?: "asc" | "desc";
  page?: number;
  limit?: number;
};

export type ProductPage = {
  products: ProductSummary[];
  page: number;
  limit: number;
  total: number;
  total_pages: number;
};
