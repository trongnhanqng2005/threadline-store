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

export type AuthUser = {
  id: ApiId;
  full_name: string;
  email?: string;
  phone?: string | null;
  role_code: string;
  status: string;
};

export type CurrentUser = AuthUser & {
  email: string;
  phone: string | null;
  created_at: string;
};

export type AuthResponse = {
  user: AuthUser;
  access_token: string;
  token_type: "Bearer";
  expires_at: string;
};

export type CustomerAddress = {
  id: ApiId;
  recipient_name: string;
  recipient_phone: string;
  province: string;
  district: string | null;
  ward: string;
  street_address: string;
  is_default: boolean;
};

export type CustomerAddressInput = Omit<CustomerAddress, "id">;

export type ApiPagination = {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
};

export type CartItem = {
  id?: ApiId;
  variant_id: ApiId;
  quantity: number;
  product: { id: ApiId; name: string; slug?: string; image_url: string | null };
  variant: {
    sku: string;
    color_name: string;
    size_name: string;
    price: string;
    stock_quantity: number;
    is_active?: boolean;
  };
};

export type CustomerCart = {
  id: ApiId | null;
  items: CartItem[];
  warnings?: unknown[];
};

export type CheckoutPreview = {
  items: Array<{
    variant_id: ApiId;
    quantity: number;
    unit_price: string;
    line_total: string;
  }>;
  subtotal_amount: string;
  discount_amount: string;
  shipping_fee: string;
  total_amount: string;
  payment_method: "cod" | "payos";
  quote_token: string;
};

export type CustomerOrderSummary = {
  id: ApiId;
  order_code: string;
  order_status: string;
  payment_status: string;
  total_amount: string;
  created_at: string;
  payment_method: "cod" | "payos";
};

export type CustomerOrder = CustomerOrderSummary & {
  recipient_name: string;
  recipient_phone: string;
  shipping_address: string;
  subtotal_amount: string;
  discount_amount: string;
  shipping_fee: string;
  items: Array<{
    id: ApiId;
    variant_id: ApiId;
    product_name: string;
    variant_sku: string;
    color_name: string;
    size_name: string;
    unit_price: string;
    quantity: number;
  }>;
  status_history: Array<{
    id: ApiId;
    from_status: string | null;
    to_status: string;
    note: string | null;
    created_at: string;
  }>;
};

export type PaymentAttempt = {
  id: ApiId;
  reference: string;
  amount: string;
  status: string;
  expires_at: string | null;
  checkout_url: string | null;
  qr_code: string | null;
  created_at: string;
};

export type PaymentEvent = {
  id: ApiId;
  event_type?: string;
  provider_transaction_id: string | null;
  amount: string | null;
  event_status: string;
  source?: "webhook" | "provider_reconciliation" | string;
  created_at: string;
};

export type OrderPayment = {
  order_id: ApiId;
  order_status: string;
  payment_method: "cod" | "payos";
  payment_status: string;
  attempts: PaymentAttempt[];
  events: PaymentEvent[];
  reconciliation?: { status: string; queued_at: string; resolved_at: string | null; late_paid_at?: string | null } | null;
};
