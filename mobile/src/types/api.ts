export type ApiEnvelope<T> = {
  success: true;
  data: T;
  error: null;
  meta: Record<string, unknown>;
};

export type ApiErrorEnvelope = {
  success: false;
  data: null;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta: Record<string, unknown>;
};

export type ApiPagination = {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
};

export type AuthUser = {
  id: string;
  full_name: string;
  role_code: "customer" | "staff" | "admin";
  status: string;
};

export type AuthResponse = {
  access_token: string;
  token_type: "Bearer";
  expires_at: string;
  user: AuthUser;
};

export type CurrentUser = AuthUser & {
  email: string;
  phone: string | null;
  created_at: string;
};

export type CustomerAddress = {
  id: string;
  recipient_name: string;
  recipient_phone: string;
  province: string;
  district: string | null;
  ward: string;
  street_address: string;
  is_default: boolean;
};

export type AddressInput = Omit<CustomerAddress, "id">;

export type Category = {
  id: number;
  parent_id: number | null;
  name: string;
  slug: string;
  sort_order: number;
  children?: Category[];
};

export type ProductSummary = {
  id: string;
  category_id: number;
  name: string;
  slug: string;
  status: string;
  primary_image_url: string | null;
  price_min: string;
  price_max: string;
};

export type ProductDetail = ProductSummary & {
  description: string | null;
  images: {
    id: string;
    color_id: number | null;
    image_url: string;
    is_primary: boolean;
    sort_order: number;
  }[];
  variants: {
    id: string;
    color: { id: number; name: string; hex_code: string };
    size: { id: number; name: string; sort_order: number };
    sku: string;
    price: string;
    stock_quantity: number;
    is_active: boolean;
  }[];
};

export type StorefrontSettings = {
  store_name: string;
  store_phone: string;
  store_email: string;
  store_address: string;
  shipping_flat_fee: string;
  return_policy: string;
};

export type CartItem = {
  id: string;
  variant_id: string;
  quantity: number;
  product: { id: string; name: string; image_url: string | null };
  variant: { sku: string; color_name: string; size_name: string; price: string; stock_quantity: number; is_active: boolean };
};

export type CustomerCart = { id: string | null; items: CartItem[] };

export type CheckoutPreview = {
  items: { variant_id: string; quantity: number; unit_price: string; line_total: string }[];
  subtotal_amount: string;
  discount_amount: string;
  shipping_fee: string;
  total_amount: string;
  payment_method: "cod";
  quote_token: string;
};

export type CustomerOrderSummary = {
  id: string;
  order_code: string;
  order_status: string;
  payment_method: "cod" | "payos";
  payment_status: string;
  total_amount: string;
  created_at: string;
};

export type CustomerOrder = CustomerOrderSummary & {
  recipient_name: string;
  recipient_phone: string;
  shipping_address: string;
  subtotal_amount: string;
  discount_amount: string;
  shipping_fee: string;
  items: {
    id: string;
    variant_id: string;
    product_name: string;
    variant_sku: string;
    color_name: string;
    size_name: string;
    unit_price: string;
    quantity: number;
  }[];
  status_history: OrderStatusHistory[];
};

export type OrderStatusHistory = {
  id: string;
  from_status: string | null;
  to_status: string;
  changed_by_user_id: string | null;
  note: string | null;
  created_at: string;
};

export type OrderPayment = {
  order_id: string;
  order_status: string;
  payment_method: "payos";
  payment_status: string;
  attempts: {
    id: string;
    reference: string;
    amount: string;
    status: string;
    expires_at: string;
    checkout_url: string | null;
    qr_code: string | null;
    created_at: string;
  }[];
  events: {
    id: string;
    event_status: string;
    provider_transaction_id: string | null;
    amount: string;
    created_at: string;
  }[];
  reconciliation: { status: string; queued_at: string | null; resolved_at: string | null } | null;
};
