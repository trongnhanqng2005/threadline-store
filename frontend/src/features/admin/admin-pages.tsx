import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ApiError, requestApi, requestApiWithMeta } from "@/lib/api-client";
import { useAuth } from "@/features/auth/auth-context";
import { formatVnd } from "@/lib/formatters";
import type { OrderPayment } from "@/types/api";
import {
  AlertTriangle,
  Check,
  CircleCheck,
  CircleDashed,
  ClipboardList,
  Clock3,
  ExternalLink,
  Layers3,
  LogOut,
  Menu,
  Package2,
  Scale,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Meta = { page: number; limit: number; total: number; total_pages: number };
type Category = { id: string | number; parent_id: string | number | null; name: string; slug: string; sort_order: number; is_active: boolean };
type CategoryPage = { data: Category[]; meta: Record<string, unknown> };
type Product = { id: string; category_id: string | number; name: string; slug: string; status: "draft" | "active" | "inactive" };
type Color = { id: string | number; name: string; hex_code: string };
type Size = { id: string | number; name: string; sort_order: number };
type Variant = { id: string; color_id: string | number; size_id: string | number; sku: string; price: string; stock_quantity: number; is_active: boolean };
type Image = { id: string; color_id: string | number | null; image_url: string; is_primary: boolean; sort_order: number };
type ProductDetail = Product & { description: string | null; variants: Variant[]; images: Image[] };
type Order = { id: string; order_code: string; order_status: string; payment_status: string; total_amount: string; created_at: string };
type OrderDetail = Order & {
  user_id: string; recipient_name: string; recipient_phone: string; shipping_address: string;
  subtotal_amount: string; discount_amount: string; shipping_fee: string; payment_method: string;
  cancel_reason: string | null;
  items: Array<{ id: string; product_name: string; variant_sku: string; color_name: string; size_name: string; unit_price: string; quantity: number }>;
  status_history: Array<{ id: string; from_status: string | null; to_status: string; changed_by_user_id?: string; note: string | null; created_at: string }>;
};
type AdminOrderPayment = Omit<OrderPayment, "reconciliation"> & { reconciliation: null | {
  status: string; queued_at: string; resolved_at: string | null; late_paid_at: string | null; evidence_source: "payos_dashboard" | "payos_support" | null;
  evidence_reference: string | null; staff_note: string | null; resolved_by_user_id: string | null; provider_lookup_result: string | null;
} };
type ReconciliationItem = { order_id: string; payment_reference: string; queued_at: string; status: "open" | "late_paid" };
type ReconciliationQueue = { items: ReconciliationItem[]; page: number; limit: number; total: number };
type EvidenceSource = "payos_dashboard" | "payos_support";

const inputClass =
  "min-h-11 w-full rounded-none border border-input bg-card px-3 text-sm text-foreground outline-none transition-colors duration-150 placeholder:text-muted-foreground/75 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1";
const buttonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-none border border-input bg-card px-4 text-sm font-medium text-foreground transition-colors duration-150 hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 disabled:cursor-wait disabled:opacity-60";
const primaryClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-none border border-primary bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors duration-150 hover:border-[var(--button-primary-hover-bg)] hover:bg-[var(--button-primary-hover-bg)] focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 disabled:cursor-wait disabled:opacity-60";

const badgeBase =
  "inline-flex min-h-7 items-center gap-1.5 whitespace-nowrap rounded-[2px] border px-2.5 py-0.5 text-xs font-medium leading-none";

type BadgeTone = "neutral" | "positive" | "solid-positive" | "warning" | "danger" | "dashed";

const badgeTones: Record<BadgeTone, string> = {
  neutral: "border-border-subtle bg-secondary text-foreground",
  positive: "border-[var(--editorial-focus)] bg-[color-mix(in_srgb,var(--editorial-focus)_10%,var(--card))] text-foreground",
  "solid-positive": "border-[var(--editorial-focus)] bg-[var(--editorial-focus)] text-[#fffefa]",
  warning: "border-input border-l-[3px] border-l-primary bg-card text-foreground",
  danger: "border-destructive bg-[color-mix(in_srgb,var(--destructive)_7%,var(--card))] text-destructive",
  dashed: "border-dashed border-input bg-background text-muted-foreground",
};

function StatusBadge({ children, tone = "neutral", icon }: { children: ReactNode; tone?: BadgeTone; icon?: ReactNode }) {
  return (
    <span data-slot="status-badge" className={`${badgeBase} ${badgeTones[tone]}`}>
      {icon}
      <span>{children}</span>
    </span>
  );
}

const orderStatuses = ["pending", "preparing", "cancel_requested", "shipping", "delivered", "cancelled"];
const orderStatusLabels: Record<string, string> = {
  pending: "Chờ xác nhận",
  preparing: "Đang chuẩn bị",
  cancel_requested: "Đang chờ xác nhận hủy",
  shipping: "Đang giao hàng",
  delivered: "Đã giao",
  cancelled: "Đã hủy",
};
const paymentStatusLabels: Record<string, string> = { unpaid: "Chưa thanh toán", paid: "Đã thanh toán" };
const paymentEventLabels: Record<string, string> = { late_success: "Đã nhận tiền sau khi đơn bị hủy — cần đối soát thủ công" };

function OrderStatusBadge({ status }: { status: string }) {
  const label = orderStatusLabels[status] ?? "Đang cập nhật";
  switch (status) {
    case "delivered":
      return <StatusBadge tone="positive" icon={<Check size={12} strokeWidth={2} aria-hidden="true" />}>{label}</StatusBadge>;
    case "shipping":
      return <StatusBadge tone="warning" icon={<Truck size={12} strokeWidth={1.75} aria-hidden="true" />}>{label}</StatusBadge>;
    case "preparing":
      return <StatusBadge tone="warning" icon={<Package2 size={12} strokeWidth={1.75} aria-hidden="true" />}>{label}</StatusBadge>;
    case "cancel_requested":
      return <StatusBadge tone="danger" icon={<AlertTriangle size={12} strokeWidth={1.75} aria-hidden="true" />}>{label}</StatusBadge>;
    case "cancelled":
      return <StatusBadge tone="danger" icon={<XCircle size={12} strokeWidth={1.75} aria-hidden="true" />}>{label}</StatusBadge>;
    default:
      return <StatusBadge tone="neutral" icon={<Clock3 size={12} strokeWidth={1.75} aria-hidden="true" />}>{label}</StatusBadge>;
  }
}

function PaymentStatusBadge({ status }: { status: string }) {
  const label = paymentStatusLabels[status] ?? "Đang cập nhật";
  if (status === "paid") {
    return <StatusBadge tone="solid-positive" icon={<CircleCheck size={12} strokeWidth={2} aria-hidden="true" />}>{label}</StatusBadge>;
  }
  return <StatusBadge tone="dashed" icon={<CircleDashed size={12} strokeWidth={1.75} aria-hidden="true" />}>{label}</StatusBadge>;
}

const productStatusLabels: Record<Product["status"], string> = {
  draft: "Bản nháp",
  active: "Đang hoạt động",
  inactive: "Đã vô hiệu hóa",
};

function ProductStatusBadge({ status }: { status: Product["status"] }) {
  if (status === "active") return <StatusBadge tone="positive" icon={<Check size={12} strokeWidth={2} aria-hidden="true" />}>{productStatusLabels[status]}</StatusBadge>;
  if (status === "inactive") return <StatusBadge tone="dashed" icon={<XCircle size={12} strokeWidth={1.75} aria-hidden="true" />}>{productStatusLabels[status]}</StatusBadge>;
  return <StatusBadge tone="neutral" icon={<Clock3 size={12} strokeWidth={1.75} aria-hidden="true" />}>{productStatusLabels[status]}</StatusBadge>;
}

async function loadAllAdminCategories(signal?: AbortSignal, firstPage?: CategoryPage) {
  const first = firstPage ?? await requestApiWithMeta<Category[]>("/admin/categories?page=1&limit=100", { signal });
  const totalPages = Number(first.meta.total_pages ?? 1);
  const remaining = await Promise.all(
    Array.from({ length: Math.max(0, totalPages - 1) }, (_, index) =>
      requestApiWithMeta<Category[]>(`/admin/categories?page=${index + 2}&limit=100`, { signal }),
    ),
  );
  return [first, ...remaining].flatMap(result => result.data);
}

function explain(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.";
    if (error.status === 403) return "Tài khoản không có quyền thực hiện thao tác này.";
    if (error.status === 404) return "Dữ liệu không còn khả dụng.";
    if (error.status === 409) {
      if (error.code === "RESOURCE_IN_USE") return "Danh mục đang được sử dụng và chưa thể vô hiệu hóa.";
      if (error.code === "DUPLICATE_SKU") return "SKU đã tồn tại.";
      if (error.code === "VARIANT_COMBINATION_EXISTS") return "Tổ hợp màu và kích cỡ đã tồn tại.";
      if (error.code === "DUPLICATE_SLUG") return "Slug đã được sử dụng.";
      return "Trạng thái dữ liệu đã thay đổi. Hãy tải lại và kiểm tra.";
    }
    if (error.status === 422) return "Thông tin chưa hợp lệ. Hãy kiểm tra các trường được đánh dấu.";
    if (error.status === 413) return "Tệp vượt quá dung lượng tối đa 5 MiB.";
    return error.message;
  }
  return error instanceof TypeError ? "Không kết nối được. Kiểm tra mạng rồi thử lại." : "Không thể hoàn tất yêu cầu.";
}

function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) return {};
  const fields = error.details.fields;
  if (!fields || typeof fields !== "object") return {};
  return Object.fromEntries(Object.entries(fields as Record<string, unknown>).map(([key, value]) => [
    key, Array.isArray(value) ? String(value[0] ?? "") : String(value),
  ]));
}

function utf8ByteLength(value: string) {
  return new TextEncoder().encode(value).length;
}

function AdminShell({ children, current }: { children: ReactNode; current: string }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useCallback((returnFocus = false) => {
    setOpen(false);
    if (returnFocus) requestAnimationFrame(() => trigger.current?.focus());
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") close(true); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);
  if (!user || !["staff", "admin"].includes(user.role_code)) {
    return (
      <main className="storefront-editorial mx-auto max-w-3xl bg-background px-5 py-20 text-foreground">
        <h1 className="font-display text-3xl font-normal">Không có quyền truy cập</h1>
        <p className="mt-3 text-sm text-muted-foreground">Khu vực này chỉ dành cho nhân viên và quản trị viên.</p>
        <a className="mt-6 inline-flex min-h-11 items-center underline underline-offset-4" href="/">Về cửa hàng</a>
      </main>
    );
  }
  const links = [
    ["orders", "/admin/orders", "Đơn hàng", ClipboardList],
    ["reconciliation", "/admin/payments/reconciliation", "Đối soát thanh toán", Scale],
    ["products", "/admin/products", "Sản phẩm", Package2],
    ["categories", "/admin/categories", "Danh mục", Layers3],
  ] as const;

  return (
    <div className="storefront-editorial min-h-screen bg-background text-foreground md:flex">
      <div className="flex min-h-16 items-center justify-between border-b border-border-subtle bg-card px-4 md:hidden">
        <a className="inline-flex min-h-11 items-center gap-2" href="/admin/orders">
          <span className="storefront-editorial-admin-wordmark text-[17px] font-medium uppercase">Threadline</span>
          <span className="border border-border-subtle bg-secondary px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-foreground">ADMIN</span>
        </a>
        <button
          ref={trigger}
          type="button"
          className={`${buttonClass} px-3 text-xs sm:px-4 sm:text-sm`}
          aria-expanded={open}
          aria-controls="admin-nav"
          onClick={() => setOpen(value => !value)}
        >
          {open ? <X size={16} strokeWidth={1.5} aria-hidden="true" /> : <Menu size={16} strokeWidth={1.5} aria-hidden="true" />}
          <span>{open ? "Đóng menu quản trị" : "Mở menu quản trị"}</span>
        </button>
      </div>

      <nav
        id="admin-nav"
        aria-label="Điều hướng quản trị"
        className={`${open ? "flex" : "hidden"} flex-col justify-between border-b border-border-subtle bg-card px-4 pb-5 pt-3 md:sticky md:top-0 md:flex md:h-screen md:min-h-screen md:w-60 md:shrink-0 md:border-b-0 md:border-r md:px-5 md:py-7`}
      >
        <div>
          <a className="hidden min-h-11 items-center gap-2 md:inline-flex" href="/admin/orders">
            <span className="storefront-editorial-admin-wordmark text-[19px] font-medium uppercase">Threadline</span>
            <span className="border border-border-subtle bg-secondary px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-foreground">ADMIN</span>
          </a>

          <p className="mt-2 hidden px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground md:mt-8 md:block">Vận hành</p>
          <div className="mt-1 grid gap-1 md:mt-2">
            {links.map(([key, href, label, Icon]) => {
              const active = current === key;
              return (
                <a
                  key={key}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => close()}
                  className={`inline-flex min-h-11 items-center gap-3 border-l-[3px] px-3 text-sm transition-colors duration-150 ${
                    active
                      ? "border-primary bg-secondary font-semibold text-foreground"
                      : "border-transparent text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                  }`}
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.6} />
                  <span>{label}</span>
                </a>
              );
            })}
          </div>
        </div>

        <div className="mt-4 border-t border-border-subtle pt-4">
          <div className="mb-2 hidden px-3 text-xs text-muted-foreground md:block">
            <p className="truncate font-medium text-foreground">{user.full_name}</p>
            <p className="mt-0.5 truncate text-[11px] uppercase tracking-[0.08em]">{user.role_code === "admin" ? "Quản trị viên" : "Nhân viên"}</p>
          </div>
          <a
            href="/"
            onClick={() => close()}
            className="inline-flex min-h-11 w-full items-center gap-3 px-3 text-sm text-muted-foreground transition-colors duration-150 hover:bg-secondary/60 hover:text-foreground"
          >
            <ExternalLink aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.6} />
            <span>Xem cửa hàng</span>
          </a>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex min-h-11 w-full items-center gap-3 px-3 text-left text-sm text-muted-foreground transition-colors duration-150 hover:bg-secondary/60 hover:text-foreground"
          >
            <LogOut aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.6} />
            <span>Đăng xuất</span>
          </button>
        </div>
      </nav>

      <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
        <div className="mx-auto max-w-[1440px]">
          {children}
        </div>
      </main>
    </div>
  );
}

function setUrl(path: string, params: URLSearchParams, replace = false) {
  const query = params.toString();
  const url = `${path}${query ? `?${query}` : ""}`;
  window.history[replace ? "replaceState" : "pushState"]({}, "", url);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

function useLocationQuery() {
  const [query, setQuery] = useState(() => new URLSearchParams(window.location.search));
  useEffect(() => {
    const update = () => setQuery(new URLSearchParams(window.location.search));
    window.addEventListener("popstate", update);
    return () => window.removeEventListener("popstate", update);
  }, []);
  return query;
}

function Pagination({ meta, change }: { meta: Meta; change: (page: number) => void }) {
  return (
    <nav aria-label="Phân trang" className="mt-4 flex flex-wrap items-center gap-2 border-t border-border-subtle pt-4">
      <span className="mr-auto text-xs text-muted-foreground tabular-nums">
        Tổng {meta.total} · Trang {meta.page} / {meta.total_pages || 1}
      </span>
      <button type="button" className={buttonClass} disabled={meta.page <= 1} onClick={() => change(meta.page - 1)}>Trước</button>
      <button type="button" className={buttonClass} disabled={!meta.total_pages || meta.page >= meta.total_pages} onClick={() => change(meta.page + 1)}>Tiếp</button>
    </nav>
  );
}

function FilterDialog({ title, open, onOpen, onClose, children, reset, apply, count }: {
  title: string; open: boolean; onOpen: () => void; onClose: () => void; children: ReactNode; reset: () => void; apply: () => void; count: number;
}) {
  return (
    <Dialog open={open} onOpenChange={nextOpen => nextOpen ? onOpen() : onClose()}>
      <DialogTrigger asChild>
        <button type="button" className={`${buttonClass} md:hidden`} aria-expanded={open}>{title} · {count}</button>
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="md:hidden">
        <DialogHeader><DialogTitle className="font-display text-2xl font-normal">{title}</DialogTitle></DialogHeader>
        <div className="grid gap-4">{children}</div>
        <DialogFooter>
          <button type="button" className={buttonClass} onClick={reset}>Đặt lại</button>
          <button type="button" className={primaryClass} onClick={apply}>Áp dụng</button>
          <DialogClose asChild><button type="button" className={buttonClass}>Đóng</button></DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LabelField({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 gap-1.5 text-xs font-medium text-muted-foreground">
      <span>{label}</span>
      <span className="text-foreground font-normal">{children}</span>
      {error && <span className="text-xs font-normal text-destructive" role="alert">{error}</span>}
    </label>
  );
}

type SelectOption = { value: string; label: string };

function AdminSelect({ label, value, onChange, options, placeholder, name, required = false, error }: {
  label: string; value: string; onChange: (value: string) => void; options: SelectOption[]; placeholder: string; name?: string; required?: boolean; error?: string;
}) {
  return (
    <LabelField label={label} error={error}>
      <Select name={name} value={value} onValueChange={onChange} required={required}>
        <SelectTrigger aria-label={label} className={`${inputClass} h-auto py-2 rounded-none shadow-none`}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent className="rounded-none border-input bg-card text-foreground shadow-none">
          {options.map(option => <SelectItem key={option.value} value={option.value} className="rounded-none">{option.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </LabelField>
  );
}

function ProductFilters({ values, onChange }: { values: URLSearchParams; onChange: (next: URLSearchParams) => void }) {
  const [draft, setDraft] = useState(() => ({ q: values.get("q") ?? "", category_id: values.get("category_id") ?? "", status: values.get("status") ?? "" }));
  const [categories, setCategories] = useState<Category[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => { setDraft({ q: values.get("q") ?? "", category_id: values.get("category_id") ?? "", status: values.get("status") ?? "" }); }, [values.toString()]);
  useEffect(() => {
    const controller = new AbortController();
    void loadAllAdminCategories(controller.signal)
      .then(result => { if (!controller.signal.aborted) setCategories(result); })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);
  const count = Number(Boolean(values.get("q"))) + Number(Boolean(values.get("category_id"))) + Number(Boolean(values.get("status")));
  const controls = <>
    <LabelField label="Tìm tên hoặc slug"><input name="q" type="search" autoComplete="off" className={inputClass} value={draft.q} onChange={event => setDraft({ ...draft, q: event.target.value })} /></LabelField>
    <AdminSelect label="Danh mục" name="category_id" value={draft.category_id || "__all__"} onChange={value => setDraft({ ...draft, category_id: value === "__all__" ? "" : value })} placeholder="Tất cả danh mục" options={[{ value: "__all__", label: "Tất cả danh mục" }, ...categories.map(category => ({ value: String(category.id), label: category.name }))]} />
    <AdminSelect label="Trạng thái" name="status" value={draft.status || "__all__"} onChange={value => setDraft({ ...draft, status: value === "__all__" ? "" : value })} placeholder="Tất cả" options={[{ value: "__all__", label: "Tất cả" }, ...Object.entries(productStatusLabels).map(([value, label]) => ({ value, label }))]} />
  </>;
  const apply = () => { const next = new URLSearchParams(); Object.entries(draft).forEach(([key, value]) => value && next.set(key, value.trim())); next.set("page", "1"); onChange(next); setOpen(false); };
  const reset = () => setDraft({ q: "", category_id: "", status: "" });
  return (
    <section aria-label="Bộ lọc sản phẩm" className="mt-5 border border-border-subtle bg-card p-4">
      <FilterDialog title="Lọc sản phẩm" open={open} onOpen={() => setOpen(true)} onClose={() => { setDraft({ q: values.get("q") ?? "", category_id: values.get("category_id") ?? "", status: values.get("status") ?? "" }); setOpen(false); }} reset={reset} apply={apply} count={count}>{controls}</FilterDialog>
      <div className="hidden gap-3 md:grid md:grid-cols-[minmax(12rem,1fr)_minmax(10rem,0.7fr)_minmax(9rem,0.6fr)_auto] md:items-end">
        {controls}
        <button type="button" className={primaryClass} onClick={apply}>Áp dụng bộ lọc</button>
      </div>
    </section>
  );
}

export function AdminProductsPage() {
  const query = useLocationQuery();
  const [products, setProducts] = useState<Product[]>([]);
  const [meta, setMeta] = useState<Meta>({ page: 1, limit: 20, total: 0, total_pages: 0 });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setBusy(true); setError("");
    try {
      const result = await requestApiWithMeta<Product[]>(`/admin/products?${query.toString() || "page=1&limit=20"}`);
      setProducts(result.data); setMeta({ page: Number(result.meta.page ?? 1), limit: Number(result.meta.limit ?? 20), total: Number(result.meta.total ?? 0), total_pages: Number(result.meta.total_pages ?? 0) });
    } catch (cause) { setError(explain(cause)); } finally { setBusy(false); }
  }, [query.toString()]);
  useEffect(() => { void load(); }, [load]);
  const changePage = (page: number) => { const next = new URLSearchParams(query); next.set("page", String(page)); setUrl("/admin/products", next); };
  return (
    <AdminShell current="products">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Quản trị / Catalog</p>
          <h1 className="mt-1 font-display text-3xl font-normal sm:text-4xl">Sản phẩm</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <a className={primaryClass} href="/admin/products/new">Thêm sản phẩm</a>
          <a className={buttonClass} href="/admin/categories">Danh mục</a>
        </div>
      </header>
      <ProductFilters values={query} onChange={next => setUrl("/admin/products", next)} />
      {error ? <p role="alert" className="mt-4 border border-destructive bg-card px-4 py-3 text-sm text-destructive">{error} <button type="button" className="ml-2 min-h-11 underline" onClick={() => void load()}>Thử lại</button></p> : null}
      <div className="mt-4 min-h-72 overflow-hidden border border-border-subtle bg-card" aria-busy={busy}>
        {busy ? <p role="status" className="py-12 text-center text-sm text-muted-foreground">Đang tải sản phẩm…</p> : products.length ? <>
          <table className="hidden w-full text-left text-sm md:table">
            <caption className="sr-only">Danh sách sản phẩm</caption>
            <thead className="border-b border-border-subtle bg-secondary/70 text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Sản phẩm</th>
                <th scope="col" className="px-4 py-3 font-semibold">Danh mục</th>
                <th scope="col" className="px-4 py-3 font-semibold">Trạng thái</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {products.map(product => (
                <tr key={product.id} className="transition-colors duration-100 hover:bg-secondary/40">
                  <th scope="row" className="px-4 py-3 font-medium">
                    <a className="underline-offset-4 hover:underline" href={`/admin/products/${encodeURIComponent(product.id)}`}>{product.name}</a>
                    <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{product.slug}</span>
                  </th>
                  <td className="px-4 py-3 text-muted-foreground tabular-nums">Danh mục ID: {product.category_id}</td>
                  <td className="px-4 py-3"><ProductStatusBadge status={product.status} /></td>
                  <td className="px-4 py-3 text-right"><a className={buttonClass} href={`/admin/products/${encodeURIComponent(product.id)}`}>Chỉnh sửa</a></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="divide-y divide-border-subtle md:hidden">
            {products.map(product => (
              <article key={product.id} className="grid gap-2.5 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <a className="font-medium underline-offset-4 hover:underline" href={`/admin/products/${encodeURIComponent(product.id)}`}>{product.name}</a>
                    <p className="mt-0.5 break-all text-xs text-muted-foreground">{product.slug}</p>
                  </div>
                  <ProductStatusBadge status={product.status} />
                </div>
                <p className="text-xs text-muted-foreground tabular-nums">Danh mục ID: {product.category_id}</p>
                <a className={`${buttonClass} w-fit`} href={`/admin/products/${encodeURIComponent(product.id)}`}>Chỉnh sửa</a>
              </article>
            ))}
          </div>
        </> : (
          <div className="py-12 text-center text-sm text-muted-foreground">
            <p>{query.get("q") || query.get("category_id") || query.get("status") ? "Không có sản phẩm phù hợp." : "Chưa có sản phẩm."}</p>
            {(query.get("q") || query.get("category_id") || query.get("status")) && <button type="button" className="mt-3 min-h-11 text-foreground underline underline-offset-4" onClick={() => setUrl("/admin/products", new URLSearchParams())}>Xóa bộ lọc</button>}
          </div>
        )}
      </div>
      <Pagination meta={meta} change={changePage} />
    </AdminShell>
  );
}

function ProductEditor({ id }: { id?: string }) {
  const editing = Boolean(id && /^[1-9]\d*$/.test(id));
  const [values, setValues] = useState({ category_id: "", name: "", slug: "", description: "", status: "draft" });
  const [categories, setCategories] = useState<Category[]>([]);
  const [colors, setColors] = useState<Color[]>([]);
  const [sizes, setSizes] = useState<Size[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [images, setImages] = useState<Image[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [variantRowErrors, setVariantRowErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [notFound, setNotFound] = useState(false);
  const [busy, setBusy] = useState(false);
  const [productId, setProductId] = useState(editing ? id! : "");
  const [variantForm, setVariantForm] = useState({ color_id: "", size_id: "", sku: "", price: "", stock_quantity: "0" });
  const [file, setFile] = useState<File | null>(null);
  const [colorId, setColorId] = useState("");
  const [sortOrder, setSortOrder] = useState("0");
  const [preview, setPreview] = useState("");
  const [uploadMessage, setUploadMessage] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const load = useCallback(async (signal?: AbortSignal) => {
    setMessage("");
    try {
      const [categoryResult, colorResult, sizeResult] = await Promise.all([
        loadAllAdminCategories(signal),
        requestApiWithMeta<Color[]>("/admin/colors?page=1&limit=100", { signal }),
        requestApiWithMeta<Size[]>("/admin/sizes?page=1&limit=100", { signal }),
      ]);
      if (signal?.aborted) return;
      setCategories(categoryResult); setColors(colorResult.data); setSizes(sizeResult.data);
      if (editing) {
        const product = await requestApi<ProductDetail>(`/admin/products/${encodeURIComponent(id!)}`, { signal });
        if (signal?.aborted) return;
        setValues({ category_id: String(product.category_id), name: product.name, slug: product.slug, description: product.description ?? "", status: product.status });
        setProductId(product.id); setVariants(product.variants); setImages(product.images);
      }
    } catch (error) { if (!signal?.aborted) { setMessage(explain(error)); setNotFound(error instanceof ApiError && error.status === 404); } }
  }, [editing, id]);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const update = (key: keyof typeof values, value: string) => { setValues(current => ({ ...current, [key]: value })); setErrors(current => { const copy = { ...current }; delete copy[key]; return copy; }); };
  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setErrors({}); setMessage("");
    try {
      const payload = { category_id: Number(values.category_id), name: values.name.trim(), slug: values.slug.trim(), description: values.description, status: values.status };
      const saved = productId
        ? await requestApi<Product>(`/admin/products/${encodeURIComponent(productId)}`, { method: "PATCH", body: payload })
        : await requestApi<Product>("/admin/products", { method: "POST", body: payload });
      setProductId(saved.id);
      if (!productId) window.history.replaceState({}, "", `/admin/products/${encodeURIComponent(saved.id)}`);
      setMessage("Đã lưu thông tin sản phẩm.");
    } catch (error) { setErrors(fieldErrors(error)); setMessage(explain(error)); } finally { setBusy(false); }
  }
  async function addVariant(event: FormEvent) {
    event.preventDefault(); setBusy(true); setErrors({});
    try {
      const body = { color_id: Number(variantForm.color_id), size_id: Number(variantForm.size_id), sku: variantForm.sku.trim(), price: variantForm.price, stock_quantity: Number(variantForm.stock_quantity), is_active: true };
      const result = await requestApi<Variant>(`/admin/products/${encodeURIComponent(productId)}/variants`, { method: "POST", body });
      setVariants(current => [...current, result]); setVariantForm({ color_id: "", size_id: "", sku: "", price: "", stock_quantity: "0" }); setMessage("Đã thêm biến thể.");
    } catch (error) { setErrors(fieldErrors(error)); setMessage(explain(error)); } finally { setBusy(false); }
  }
  async function patchVariant(variant: Variant, body: Partial<Variant>) {
    setBusy(true);
    setVariantRowErrors(current => { const copy = { ...current }; delete copy[variant.id]; return copy; });
    try { const saved = await requestApi<Variant>(`/admin/variants/${encodeURIComponent(variant.id)}`, { method: "PATCH", body }); setVariants(current => current.map(row => row.id === saved.id ? { ...row, ...saved } : row)); }
    catch (error) { setVariantRowErrors(current => ({ ...current, [variant.id]: explain(error) })); } finally { setBusy(false); }
  }
  async function deactivateVariant(variant: Variant) {
    if (!window.confirm(`Vô hiệu hóa biến thể ${variant.sku}?`)) return;
    setBusy(true);
    try { await requestApi(`/admin/variants/${encodeURIComponent(variant.id)}`, { method: "DELETE" }); setVariants(current => current.map(row => row.id === variant.id ? { ...row, is_active: false } : row)); }
    catch (error) { setMessage(explain(error)); } finally { setBusy(false); }
  }
  function chooseFile(next: File | null) {
    if (preview) URL.revokeObjectURL(preview);
    setPreview(""); setUploadMessage("");
    if (!next) { setFile(null); return; }
    if (!["image/jpeg", "image/png", "image/webp"].includes(next.type) || next.size > 5 * 1024 * 1024) {
      setFile(null); setUploadMessage("Chỉ nhận JPEG, PNG hoặc WebP tối đa 5 MiB."); return;
    }
    setFile(next); setPreview(URL.createObjectURL(next));
  }
  async function uploadImage() {
    if (!file || !productId) return;
    setBusy(true); setUploadMessage("Đang tải ảnh…");
    try {
      const body = new FormData(); body.set("file", file); if (colorId) body.set("color_id", colorId);
      body.set("sort_order", sortOrder); body.set("is_primary", String(images.length === 0));
      const image = await requestApi<Image>(`/admin/products/${encodeURIComponent(productId)}/images`, { method: "POST", body });
      setImages(current => [...current.map(row => ({ ...row, is_primary: image.is_primary ? false : row.is_primary })), image]);
      chooseFile(null); if (fileRef.current) fileRef.current.value = ""; setUploadMessage("Đã tải ảnh lên.");
    } catch (error) { setUploadMessage(explain(error)); } finally { setBusy(false); }
  }
  async function patchImage(image: Image, body: Partial<Image>) {
    setBusy(true);
    try {
      const saved = await requestApi<Image>(`/admin/products/${encodeURIComponent(productId)}/images/${encodeURIComponent(image.id)}`, { method: "PATCH", body });
      setImages(current => current.map(row => ({ ...row, ...(body.is_primary ? { is_primary: false } : {}), ...(row.id === image.id ? saved : {}) })));
    }
    catch (error) { setUploadMessage(explain(error)); } finally { setBusy(false); }
  }
  async function deleteImage(image: Image) {
    if (!window.confirm("Xóa ảnh này khỏi sản phẩm?")) return;
    setBusy(true);
    try {
      await requestApi(`/admin/products/${encodeURIComponent(productId)}/images/${encodeURIComponent(image.id)}`, { method: "DELETE" });
      const fresh = await requestApi<ProductDetail>(`/admin/products/${encodeURIComponent(productId)}`);
      setImages(fresh.images); setUploadMessage(image.is_primary && fresh.images.some(item => item.is_primary) ? "Đã xóa ảnh. Ảnh có thứ tự thấp nhất đã được đặt làm ảnh chính." : "Đã xóa ảnh.");
    } catch (error) { setUploadMessage(explain(error)); } finally { setBusy(false); }
  }
  async function deactivate() {
    if (!window.confirm("Vô hiệu hóa sản phẩm? Sản phẩm sẽ bị ẩn khỏi cửa hàng; snapshot đơn hàng vẫn được giữ.")) return;
    setBusy(true);
    try { await requestApi(`/admin/products/${encodeURIComponent(productId)}`, { method: "DELETE" }); setMessage("Sản phẩm đã được vô hiệu hóa."); setValues(current => ({ ...current, status: "inactive" })); }
    catch (error) { setMessage(explain(error)); } finally { setBusy(false); }
  }
  const colorName = (id: string | number | null) => id === null ? "Dùng chung" : colors.find(color => String(color.id) === String(id))?.name ?? "Màu hiện có";
  if (id && (!editing || notFound)) {
    return (
      <AdminShell current="products">
        <div className="border border-border-subtle bg-card p-8">
          <h1 className="font-display text-3xl font-normal">Không tìm thấy sản phẩm</h1>
          <p role="alert" className="mt-4 text-sm text-destructive">{notFound ? message : "Đường dẫn sản phẩm không hợp lệ."}</p>
          <a className="mt-4 inline-flex min-h-11 items-center underline underline-offset-4" href="/admin/products">Quay lại danh sách</a>
        </div>
      </AdminShell>
    );
  }
  return (
    <AdminShell current="products">
      <a className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground" href="/admin/products">← Danh sách sản phẩm</a>
      <header className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Quản trị / Catalog</p>
          <h1 className="mt-1 font-display text-3xl font-normal sm:text-4xl">{editing ? "Chỉnh sửa sản phẩm" : "Thêm sản phẩm"}</h1>
        </div>
        {!editing && productId ? <p className="text-xs text-muted-foreground tabular-nums">Mã sản phẩm: {productId}</p> : null}
      </header>
      {message && <p role="status" className="mt-4 border border-border-subtle bg-secondary/70 px-4 py-3 text-sm">{message}</p>}

      <form onSubmit={save} className="mt-5 grid max-w-4xl gap-4 border border-border-subtle bg-card p-5 sm:p-6">
        <h2 className="font-display text-2xl font-normal">Thông tin sản phẩm</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <LabelField label="Tên" error={errors.name}><input name="name" className={inputClass} required value={values.name} onChange={event => update("name", event.target.value)} /></LabelField>
          <LabelField label="Slug" error={errors.slug}><input name="slug" className={inputClass} required value={values.slug} onChange={event => update("slug", event.target.value)} /></LabelField>
          <AdminSelect label="Danh mục" name="category_id" value={values.category_id} onChange={value => update("category_id", value)} required error={errors.category_id} placeholder="Chọn danh mục" options={categories.map(category => ({ value: String(category.id), label: category.name }))} />
          <AdminSelect label="Trạng thái" name="status" value={values.status} onChange={value => update("status", value)} placeholder="Chọn trạng thái" options={Object.entries(productStatusLabels).map(([value, label]) => ({ value, label }))} />
        </div>
        <LabelField label="Mô tả"><textarea name="description" className={`${inputClass} min-h-28 py-2.5`} value={values.description} onChange={event => update("description", event.target.value)} /></LabelField>
        <div><button disabled={busy} className={`${primaryClass} w-fit`}>{busy ? "Đang lưu…" : "Lưu sản phẩm"}</button></div>
      </form>

      {productId && (
        <>
          <section className="mt-6 max-w-5xl border border-border-subtle bg-card p-5 sm:p-6">
            <h2 className="font-display text-2xl font-normal">Biến thể</h2>
            <div className="mt-4 divide-y divide-border-subtle">
              {variants.map(variant => (
                <div key={variant.id} className="grid gap-3 py-4 md:grid-cols-[minmax(7rem,0.9fr)_1fr_1fr_0.7fr_auto_auto] md:items-end">
                  <div className="text-sm font-medium">{colorName(variant.color_id)} / {sizes.find(size => String(size.id) === String(variant.size_id))?.name ?? `Size ${variant.size_id}`}</div>
                  <LabelField label="SKU"><input name={`variants.${variant.id}.sku`} className={inputClass} defaultValue={variant.sku} onBlur={event => { if (event.target.value !== variant.sku) void patchVariant(variant, { sku: event.target.value }); }} /></LabelField>
                  <LabelField label="Giá (decimal)"><input name={`variants.${variant.id}.price`} inputMode="decimal" className={`${inputClass} tabular-nums`} defaultValue={variant.price} onBlur={event => { if (event.target.value !== variant.price) void patchVariant(variant, { price: event.target.value }); }} /></LabelField>
                  <LabelField label="Tồn kho"><input name={`variants.${variant.id}.stock_quantity`} type="number" min="0" className={`${inputClass} tabular-nums`} defaultValue={variant.stock_quantity} onBlur={event => { if (Number(event.target.value) !== variant.stock_quantity) void patchVariant(variant, { stock_quantity: Number(event.target.value) }); }} /></LabelField>
                  <StatusBadge tone={variant.is_active ? "positive" : "dashed"}>{variant.is_active ? "Đang hoạt động" : "Đã vô hiệu hóa"}</StatusBadge>
                  {variant.is_active
                    ? <button type="button" disabled={busy} className={buttonClass} onClick={() => void deactivateVariant(variant)}>Vô hiệu hóa</button>
                    : <button type="button" disabled={busy} className={buttonClass} onClick={() => void patchVariant(variant, { is_active: true })}>Kích hoạt</button>}
                  {variantRowErrors[variant.id] && <p role="alert" className="text-xs text-destructive md:col-span-6">{variantRowErrors[variant.id]}</p>}
                </div>
              ))}
            </div>
            <form onSubmit={addVariant} className="mt-5 grid gap-3 border-t border-border-subtle pt-5 md:grid-cols-3">
              <h3 className="text-sm font-semibold md:col-span-3">Thêm biến thể</h3>
              <AdminSelect label="Màu" name="new_variant.color_id" value={variantForm.color_id} onChange={value => setVariantForm({ ...variantForm, color_id: value })} required error={errors.color_id} placeholder="Chọn màu" options={colors.map(color => ({ value: String(color.id), label: color.name }))} />
              <AdminSelect label="Kích cỡ" name="new_variant.size_id" value={variantForm.size_id} onChange={value => setVariantForm({ ...variantForm, size_id: value })} required error={errors.size_id} placeholder="Chọn kích cỡ" options={sizes.map(size => ({ value: String(size.id), label: size.name }))} />
              <LabelField label="SKU" error={errors.sku}><input name="new_variant.sku" required className={inputClass} value={variantForm.sku} onChange={event => setVariantForm({ ...variantForm, sku: event.target.value })} /></LabelField>
              <LabelField label="Giá (decimal)" error={errors.price}><input name="new_variant.price" required inputMode="decimal" className={`${inputClass} tabular-nums`} value={variantForm.price} onChange={event => setVariantForm({ ...variantForm, price: event.target.value })} /></LabelField>
              <LabelField label="Tồn kho" error={errors.stock_quantity}><input name="new_variant.stock_quantity" required type="number" min="0" className={`${inputClass} tabular-nums`} value={variantForm.stock_quantity} onChange={event => setVariantForm({ ...variantForm, stock_quantity: event.target.value })} /></LabelField>
              <button disabled={busy || !colors.length || !sizes.length} className={`${primaryClass} self-end`}>Thêm biến thể</button>
            </form>
          </section>

          <section className="mt-6 max-w-5xl border border-border-subtle bg-card p-5 sm:p-6">
            <h2 className="font-display text-2xl font-normal">Hình ảnh</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {images.map(image => (
                <article key={image.id} className="border border-border-subtle bg-background p-3">
                  <img src={image.image_url} alt={`Ảnh sản phẩm ${colorName(image.color_id)}`} className="aspect-[4/3] w-full bg-secondary object-contain" />
                  <p className="mt-2.5 text-xs text-muted-foreground">{colorName(image.color_id)} · Thứ tự {image.sort_order} · <strong className="font-medium text-foreground">{image.is_primary ? "Ảnh chính" : "Ảnh phụ"}</strong></p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" disabled={busy || image.is_primary} className={buttonClass} onClick={() => void patchImage(image, { is_primary: true })}>Đặt làm ảnh chính</button>
                    <label className="inline-flex min-h-11 items-center gap-2 text-xs text-muted-foreground">
                      Thứ tự
                      <input name={`images.${image.id}.sort_order`} aria-label={`Thứ tự ảnh ${image.id}`} type="number" min="0" className={`${inputClass} w-20 tabular-nums`} defaultValue={image.sort_order} onBlur={event => { if (Number(event.target.value) !== image.sort_order) void patchImage(image, { sort_order: Number(event.target.value) }); }} />
                    </label>
                    <button type="button" disabled={busy} className={buttonClass} onClick={() => void deleteImage(image)}>Xóa ảnh</button>
                  </div>
                </article>
              ))}
            </div>
            <div className="mt-5 grid max-w-2xl gap-3 border-t border-border-subtle pt-5">
              <h3 className="text-sm font-semibold">Tải ảnh lên</h3>
              <LabelField label="Tệp JPEG, PNG hoặc WebP (tối đa 5 MiB)"><input name="image_file" ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="min-h-11 w-full text-sm file:mr-3 file:border file:border-input file:bg-card file:px-3 file:py-2 file:text-xs file:font-medium" onChange={event => chooseFile(event.target.files?.[0] ?? null)} /></LabelField>
              <AdminSelect label="Màu liên quan (không bắt buộc)" name="image_color_id" value={colorId || "__shared__"} onChange={value => setColorId(value === "__shared__" ? "" : value)} placeholder="Ảnh dùng chung" options={[{ value: "__shared__", label: "Ảnh dùng chung" }, ...colors.map(color => ({ value: String(color.id), label: color.name }))]} />
              <LabelField label="Thứ tự"><input name="image_sort_order" className={`${inputClass} tabular-nums`} type="number" min="0" value={sortOrder} onChange={event => setSortOrder(event.target.value)} /></LabelField>
              {preview && <img src={preview} alt="Xem trước ảnh đang chọn" className="aspect-[4/3] max-h-72 w-full bg-secondary object-contain" />}
              {uploadMessage && <p role="status" className="text-sm">{uploadMessage}</p>}
              <button type="button" disabled={busy || !file} className={`${primaryClass} w-fit`} onClick={() => void uploadImage()}>{busy ? "Đang tải ảnh…" : "Tải ảnh lên"}</button>
            </div>
          </section>

          <button type="button" disabled={busy || values.status === "inactive"} className={`${buttonClass} mt-6 hover:border-destructive hover:text-destructive`} onClick={() => void deactivate()}>Vô hiệu hóa sản phẩm</button>
        </>
      )}
    </AdminShell>
  );
}

export function AdminCategoriesPage() {
  const query = useLocationQuery();
  const [rows, setRows] = useState<Category[]>([]);
  const [all, setAll] = useState<Category[]>([]);
  const [search, setSearch] = useState("");
  const [meta, setMeta] = useState<Meta>({ page: 1, limit: 20, total: 0, total_pages: 0 });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ id: "", parent_id: "", name: "", slug: "", sort_order: "0", is_active: true });
  const [categoryFieldErrors, setCategoryFieldErrors] = useState<Record<string, string>>({});
  const [formOpen, setFormOpen] = useState(false);
  const categoryNameInput = useRef<HTMLInputElement>(null);
  const addCategoryButton = useRef<HTMLButtonElement>(null);
  const dialogOpener = useRef<HTMLElement | null>(null);
  const loadId = useRef(0);
  const mounted = useRef(false);
  const queryString = query.toString();
  const load = useCallback(async (signal?: AbortSignal) => {
    const requestId = ++loadId.current;
    setBusy(true); setError(""); setMessage("");
    try {
      const params = new URLSearchParams(queryString || "page=1&limit=20");
      const visibleRequest = requestApiWithMeta<Category[]>(`/admin/categories?${params.toString()}`, { signal });
      const canReuseVisiblePage = !params.has("parent_id") && !params.has("is_active")
        && Number(params.get("page") ?? 1) === 1 && Number(params.get("limit") ?? 20) === 100;
      const parentsRequest = canReuseVisiblePage
        ? visibleRequest.then(result => loadAllAdminCategories(signal, result))
        : loadAllAdminCategories(signal);
      const [result, parents] = await Promise.all([visibleRequest, parentsRequest]);
      if (signal?.aborted || requestId !== loadId.current || !mounted.current) return;
      setRows(result.data); setAll(parents);
      setMeta({ page: Number(result.meta.page ?? 1), limit: Number(result.meta.limit ?? 20), total: Number(result.meta.total ?? 0), total_pages: Number(result.meta.total_pages ?? 0) });
    } catch (cause) {
      if (!signal?.aborted && requestId === loadId.current && mounted.current) setError(explain(cause));
    } finally {
      if (requestId === loadId.current && mounted.current) setBusy(false);
    }
  }, [queryString]);
  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    void load(controller.signal);
    return () => {
      mounted.current = false;
      controller.abort();
    };
  }, [load]);
  const visibleRows = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!term) return rows;
    const matches = rows.filter(row => `${row.name} ${row.slug}`.toLocaleLowerCase().includes(term));
    const visibleIds = new Set(matches.map(row => String(row.id)));
    for (const row of matches) {
      let parentId = row.parent_id;
      while (parentId !== null && !visibleIds.has(String(parentId))) {
        const parent = all.find(item => String(item.id) === String(parentId));
        if (!parent) break;
        visibleIds.add(String(parent.id));
        parentId = parent.parent_id;
      }
    }
    return [...all.filter(row => visibleIds.has(String(row.id))), ...matches.filter(row => !all.some(item => String(item.id) === String(row.id)))];
  }, [all, rows, search]);
  const filterChange = (key: string, value: string) => { const next = new URLSearchParams(query); value ? next.set(key, value) : next.delete(key); next.set("page", "1"); setUrl("/admin/categories", next); };
  function closeForm() {
    setFormOpen(false);
    setForm({ id: "", parent_id: "", name: "", slug: "", sort_order: "0", is_active: true });
    setCategoryFieldErrors({});
  }
  function editCategory(row: Category, opener: HTMLElement) {
    dialogOpener.current = opener;
    setForm({ id: String(row.id), parent_id: row.parent_id ? String(row.parent_id) : "", name: row.name, slug: row.slug, sort_order: String(row.sort_order), is_active: row.is_active });
    setCategoryFieldErrors({});
    setFormOpen(true);
  }
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setCategoryFieldErrors({}); setError(""); setMessage("");
    try {
      const body = { parent_id: form.parent_id ? Number(form.parent_id) : null, name: form.name.trim(), slug: form.slug.trim(), sort_order: Number(form.sort_order), is_active: form.is_active };
      if (form.id) await requestApi(`/admin/categories/${encodeURIComponent(form.id)}`, { method: "PATCH", body });
      else await requestApi("/admin/categories", { method: "POST", body });
      setForm({ id: "", parent_id: "", name: "", slug: "", sort_order: "0", is_active: true });
      await load();
      setMessage("Đã lưu danh mục.");
      setFormOpen(false);
    } catch (cause) { setCategoryFieldErrors(fieldErrors(cause)); setError(explain(cause)); } finally { setBusy(false); }
  }
  async function deactivate(category: Category) {
    if (!window.confirm(`Vô hiệu hóa danh mục “${category.name}”?`)) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await requestApi(`/admin/categories/${encodeURIComponent(category.id)}`, { method: "DELETE" });
      await load();
      setMessage("Danh mục đã được vô hiệu hóa.");
    }
    catch (cause) { setError(explain(cause)); } finally { setBusy(false); }
  }
  return (
    <AdminShell current="categories">
      <Dialog open={formOpen} onOpenChange={nextOpen => nextOpen ? setFormOpen(true) : closeForm()}>
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Quản trị / Catalog</p>
            <h1 className="mt-1 font-display text-3xl font-normal sm:text-4xl">Danh mục</h1>
          </div>
          <DialogTrigger asChild>
            <button ref={addCategoryButton} type="button" className={primaryClass} onClick={event => { dialogOpener.current = event.currentTarget; setForm({ id: "", parent_id: "", name: "", slug: "", sort_order: "0", is_active: true }); setCategoryFieldErrors({}); }}>
              + Thêm danh mục
            </button>
          </DialogTrigger>
        </header>
        {error && <p role="alert" className="mt-4 border border-destructive bg-card px-4 py-3 text-sm text-destructive">{error}</p>}
        {message && <p role="status" className="mt-4 border border-border-subtle bg-secondary/70 px-4 py-3 text-sm">{message}</p>}
        <div className="mt-5 grid gap-3 border border-border-subtle bg-card p-4 md:grid-cols-[minmax(14rem,1fr)_minmax(10rem,0.6fr)_minmax(10rem,0.6fr)]">
          <LabelField label="Tìm danh mục theo tên hoặc slug"><input type="search" autoComplete="off" className={inputClass} value={search} onChange={event => setSearch(event.target.value)} /></LabelField>
          <AdminSelect label="Danh mục cha" value={query.get("parent_id") ?? "__all__"} onChange={value => filterChange("parent_id", value === "__all__" ? "" : value)} placeholder="Tất cả" options={[{ value: "__all__", label: "Tất cả" }, { value: "null", label: "Không có cha" }, ...all.map(item => ({ value: String(item.id), label: item.name }))]} />
          <AdminSelect label="Trạng thái" value={query.get("is_active") ?? "__all__"} onChange={value => filterChange("is_active", value === "__all__" ? "" : value)} placeholder="Tất cả" options={[{ value: "__all__", label: "Tất cả" }, { value: "true", label: "Đang hoạt động" }, { value: "false", label: "Đã vô hiệu hóa" }]} />
        </div>
        <DialogContent
          showCloseButton={false}
          onOpenAutoFocus={event => { event.preventDefault(); categoryNameInput.current?.focus(); }}
          onCloseAutoFocus={event => {
            event.preventDefault();
            const opener = dialogOpener.current;
            (opener?.isConnected ? opener : addCategoryButton.current)?.focus();
          }}
        >
          <form onSubmit={submit} className="grid gap-4">
            <div className="flex items-start justify-between gap-4">
              <DialogHeader><DialogTitle className="font-display text-2xl font-normal">{form.id ? "Chỉnh sửa danh mục" : "Thêm danh mục"}</DialogTitle></DialogHeader>
              <DialogClose asChild><button type="button" className={buttonClass}>Đóng</button></DialogClose>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <LabelField label="Tên" error={categoryFieldErrors.name}><input ref={categoryNameInput} required className={inputClass} value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></LabelField>
              <LabelField label="Slug" error={categoryFieldErrors.slug}><input required className={inputClass} value={form.slug} onChange={event => setForm({ ...form, slug: event.target.value })} /></LabelField>
              <AdminSelect label="Danh mục cha" value={form.parent_id || "__none__"} onChange={value => setForm({ ...form, parent_id: value === "__none__" ? "" : value })} placeholder="Không có" options={[{ value: "__none__", label: "Không có" }, ...all.filter(item => String(item.id) !== form.id).map(item => ({ value: String(item.id), label: item.name }))]} />
              <LabelField label="Thứ tự"><input type="number" min="0" className={`${inputClass} tabular-nums`} value={form.sort_order} onChange={event => setForm({ ...form, sort_order: event.target.value })} /></LabelField>
              <AdminSelect label="Trạng thái" value={String(form.is_active)} onChange={value => setForm({ ...form, is_active: value === "true" })} placeholder="Chọn trạng thái" options={[{ value: "true", label: "Đang hoạt động" }, { value: "false", label: "Đã vô hiệu hóa" }]} />
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2 border-t border-border-subtle pt-4">
              <DialogClose asChild><button type="button" className={buttonClass}>Hủy</button></DialogClose>
              <button disabled={busy} className={primaryClass}>{busy ? "Đang lưu…" : "Lưu danh mục"}</button>
            </div>
          </form>
        </DialogContent>
        <div className="mt-4 overflow-hidden border border-border-subtle bg-card" aria-busy={busy}>
          {busy ? <p role="status" className="min-h-64 py-12 text-center text-sm text-muted-foreground">Đang tải danh mục…</p> : visibleRows.length ? <>
            <table className="hidden w-full text-left text-sm md:table">
              <caption className="sr-only">Danh sách danh mục</caption>
              <thead className="border-b border-border-subtle bg-secondary/70 text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Danh mục</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Danh mục cha</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Thứ tự</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Trạng thái</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {visibleRows.map(row => (
                  <tr key={row.id} className="transition-colors duration-100 hover:bg-secondary/40">
                    <th scope="row" className="px-4 py-3 font-medium">
                      {row.parent_id ? <span className="pl-4 text-muted-foreground">↳ </span> : null}{row.name}
                      <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{row.slug}</span>
                    </th>
                    <td className="px-4 py-3 text-muted-foreground">{all.find(item => String(item.id) === String(row.parent_id))?.name ?? "Không có"}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{row.sort_order}</td>
                    <td className="px-4 py-3">
                      <StatusBadge tone={row.is_active ? "positive" : "dashed"} icon={row.is_active ? <Check size={12} strokeWidth={2} aria-hidden="true" /> : <XCircle size={12} strokeWidth={1.75} aria-hidden="true" />}>
                        {row.is_active ? "Đang hoạt động" : "Đã vô hiệu hóa"}
                      </StatusBadge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-2">
                        <button type="button" className={buttonClass} onClick={event => editCategory(row, event.currentTarget)}>Sửa</button>
                        {row.is_active && <button type="button" disabled={busy} className={buttonClass} onClick={() => void deactivate(row)}>Vô hiệu hóa</button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="divide-y divide-border-subtle md:hidden">
              {visibleRows.map(row => (
                <article key={row.id} className="grid gap-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-medium">{row.parent_id ? "↳ " : ""}{row.name}</h2>
                      <p className="text-xs text-muted-foreground">{row.slug}</p>
                    </div>
                    <StatusBadge tone={row.is_active ? "positive" : "dashed"}>{row.is_active ? "Đang hoạt động" : "Đã vô hiệu hóa"}</StatusBadge>
                  </div>
                  <p className="text-xs text-muted-foreground">Danh mục cha: {all.find(item => String(item.id) === String(row.parent_id))?.name ?? "Không có"} · Thứ tự <span className="tabular-nums">{row.sort_order}</span></p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={buttonClass} onClick={event => editCategory(row, event.currentTarget)}>Sửa</button>
                    {row.is_active && <button type="button" disabled={busy} className={buttonClass} onClick={() => void deactivate(row)}>Vô hiệu hóa</button>}
                  </div>
                </article>
              ))}
            </div>
          </> : <p className="min-h-64 py-12 text-center text-sm text-muted-foreground">{search.trim() ? "Không có danh mục phù hợp trên trang hiện tại." : query.size ? "Không có danh mục phù hợp." : "Chưa có danh mục."}</p>}
        </div>
        <Pagination meta={meta} change={page => { const next = new URLSearchParams(query); next.set("page", String(page)); setUrl("/admin/categories", next); }} />
      </Dialog>
    </AdminShell>
  );
}

type OrderFilters = { q: string; order_status: string; payment_status: string; from: string; to: string };
const emptyOrderFilters: OrderFilters = { q: "", order_status: "", payment_status: "", from: "", to: "" };
function orderFilterFrom(query: URLSearchParams): OrderFilters { return { q: query.get("q") ?? "", order_status: query.get("order_status") ?? "", payment_status: query.get("payment_status") ?? "", from: query.get("from") ?? "", to: query.get("to") ?? "" }; }

export function AdminOrdersPage() {
  const query = useLocationQuery();
  const values = useMemo(() => orderFilterFrom(query), [query.toString()]);
  const [draft, setDraft] = useState(values);
  const [orders, setOrders] = useState<Order[]>([]);
  const [meta, setMeta] = useState<Meta>({ page: 1, limit: 20, total: 0, total_pages: 0 });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const filterDialogOpen = useRef(open);
  useEffect(() => { filterDialogOpen.current = open; }, [open]);
  useEffect(() => {
    setDraft(current => filterDialogOpen.current ? { ...current, q: values.q } : values);
  }, [values]);
  const load = useCallback(async () => {
    setBusy(true); setError("");
    try { const result = await requestApiWithMeta<Order[]>(`/admin/orders?${query.toString() || "page=1&limit=20"}`); setOrders(result.data); setMeta({ page: Number(result.meta.page ?? 1), limit: Number(result.meta.limit ?? 20), total: Number(result.meta.total ?? 0), total_pages: Number(result.meta.total_pages ?? 0) }); }
    catch (cause) { setError(explain(cause)); } finally { setBusy(false); }
  }, [query.toString()]);
  useEffect(() => { void load(); }, [load]);
  const apply = (nextValues = draft) => { const next = new URLSearchParams(); Object.entries(nextValues).forEach(([key, value]) => value && next.set(key, value.trim())); next.set("page", "1"); setUrl("/admin/orders", next); setOpen(false); };
  const count = Number(Boolean(values.order_status)) + Number(Boolean(values.payment_status)) + Number(Boolean(values.from)) + Number(Boolean(values.to));
  useEffect(() => {
    const search = draft.q;
    const timer = window.setTimeout(() => {
      if (search === values.q) return;
      const next = new URLSearchParams(window.location.search);
      if (search.trim()) next.set("q", search.trim());
      else next.delete("q");
      next.set("page", "1");
      setUrl("/admin/orders", next);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [draft.q, values.q]);
  const filters = (
    <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <AdminSelect label="Trạng thái đơn" name="order_status" value={draft.order_status || "__all__"} onChange={value => setDraft({ ...draft, order_status: value === "__all__" ? "" : value })} placeholder="Tất cả" options={[{ value: "__all__", label: "Tất cả" }, ...orderStatuses.map(value => ({ value, label: orderStatusLabels[value] }))]} />
      <AdminSelect label="Trạng thái thanh toán" name="payment_status" value={draft.payment_status || "__all__"} onChange={value => setDraft({ ...draft, payment_status: value === "__all__" ? "" : value })} placeholder="Tất cả" options={[{ value: "__all__", label: "Tất cả" }, ...Object.entries(paymentStatusLabels).map(([value, label]) => ({ value, label }))]} />
      <LabelField label="Từ ngày"><input name="from" type="date" className={`${inputClass} tabular-nums`} value={draft.from} onChange={event => setDraft({ ...draft, from: event.target.value })} /></LabelField>
      <LabelField label="Đến ngày"><input name="to" type="date" className={`${inputClass} tabular-nums`} value={draft.to} onChange={event => setDraft({ ...draft, to: event.target.value })} /></LabelField>
    </div>
  );
  return (
    <AdminShell current="orders">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Quản trị / Vận hành</p>
          <h1 className="mt-1 font-display text-3xl font-normal sm:text-4xl">Đơn hàng</h1>
        </div>
        {(count > 0 || values.q) ? (
          <button type="button" className="min-h-11 text-xs font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground" onClick={() => apply(emptyOrderFilters)}>
            Xóa bộ lọc
          </button>
        ) : null}
      </header>

      <section aria-label="Bộ lọc đơn hàng" className="mt-5 border border-border-subtle bg-card p-4">
        <LabelField label="Tìm mã đơn, email hoặc số điện thoại">
          <input id="admin-order-search" name="q" type="search" autoComplete="off" placeholder="Ví dụ: ORD-…, email hoặc SĐT" className={inputClass} value={draft.q} onChange={event => setDraft({ ...draft, q: event.target.value })} />
        </LabelField>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <FilterDialog title="Lọc đơn hàng" open={open} onOpen={() => setOpen(true)} onClose={() => { setDraft(current => ({ ...values, q: current.q })); setOpen(false); }} reset={() => setDraft({ ...emptyOrderFilters, q: draft.q })} apply={() => apply()} count={count}>
            {filters}
          </FilterDialog>
          <div className="hidden min-w-0 flex-1 gap-3 md:grid md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
            {filters}
            <button type="button" className={`${primaryClass} hidden md:inline-flex`} onClick={() => apply()}>Áp dụng bộ lọc</button>
          </div>
        </div>
      </section>

      {error && <p role="alert" className="mt-4 border border-destructive bg-card px-4 py-3 text-sm text-destructive">{error} <button type="button" className="ml-2 min-h-11 underline" onClick={() => void load()}>Thử lại</button></p>}

      <div className="mt-4 min-h-72 overflow-hidden border border-border-subtle bg-card" aria-busy={busy}>
        {busy ? <p role="status" className="py-12 text-center text-sm text-muted-foreground">Đang tải đơn hàng…</p> : orders.length ? <>
          <div className="hidden lg:block">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Danh sách đơn hàng</caption>
              <thead className="border-b border-border-subtle bg-secondary/70 text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Mã đơn / Ngày tạo</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Tổng cộng</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Trạng thái đơn</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Thanh toán</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {orders.map(order => {
                  const detailHref = `/admin/orders/${encodeURIComponent(order.id)}${window.location.search}`;
                  return (
                    <tr key={order.id} className="transition-colors duration-100 hover:bg-secondary/40">
                      <th scope="row" className="px-4 py-3 font-medium">
                        <a className="underline-offset-4 hover:underline" href={detailHref}>{order.order_code}</a>
                        <time className="mt-0.5 block text-xs font-normal text-muted-foreground tabular-nums" dateTime={order.created_at}>{new Date(order.created_at).toLocaleString("vi-VN")}</time>
                      </th>
                      <td className="px-4 py-3 text-right font-medium tabular-nums">{formatVnd(Number(order.total_amount))}</td>
                      <td className="px-4 py-3"><OrderStatusBadge status={order.order_status} /></td>
                      <td className="px-4 py-3"><PaymentStatusBadge status={order.payment_status} /></td>
                      <td className="px-4 py-3 text-right"><a className={buttonClass} href={detailHref}>Xem chi tiết</a></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="divide-y divide-border-subtle lg:hidden">
            {orders.map(order => {
              const detailHref = `/admin/orders/${encodeURIComponent(order.id)}${window.location.search}`;
              return (
                <article key={order.id} className="grid gap-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <a className="break-all font-medium underline-offset-4 hover:underline" href={detailHref}>{order.order_code}</a>
                      <time className="mt-0.5 block text-xs text-muted-foreground tabular-nums" dateTime={order.created_at}>{new Date(order.created_at).toLocaleString("vi-VN")}</time>
                    </div>
                    <span className="shrink-0 text-sm font-semibold tabular-nums">{formatVnd(Number(order.total_amount))}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <OrderStatusBadge status={order.order_status} />
                    <PaymentStatusBadge status={order.payment_status} />
                  </div>
                  <a className={`${buttonClass} w-fit`} href={detailHref}>Xem chi tiết</a>
                </article>
              );
            })}
          </div>
        </> : (
          <div className="py-12 text-center text-sm text-muted-foreground">
            <p>{count || values.q ? "Không có đơn hàng phù hợp với bộ lọc." : "Chưa có đơn hàng."}</p>
            {(count || values.q) && <button type="button" className="mt-3 min-h-11 text-foreground underline underline-offset-4" onClick={() => apply(emptyOrderFilters)}>Xóa bộ lọc</button>}
          </div>
        )}
      </div>
      <Pagination meta={meta} change={page => { const next = new URLSearchParams(query); next.set("page", String(page)); setUrl("/admin/orders", next); }} />
    </AdminShell>
  );
}

export function AdminReconciliationPage() {
  const query = useLocationQuery();
  const page = Math.max(1, Number(query.get("page") ?? 1) || 1);
  const [queue, setQueue] = useState<ReconciliationQueue | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setBusy(true); setError("");
    try {
      setQueue(await requestApi<ReconciliationQueue>(`/admin/payments/reconciliation?page=${page}&limit=20`));
    } catch (cause) {
      setQueue(null);
      if (cause instanceof ApiError && cause.status === 404) setError("Hàng đợi đối soát không còn khả dụng. Hãy tải lại hoặc quay lại sau.");
      else setError(explain(cause));
    } finally { setBusy(false); }
  }, [page]);
  useEffect(() => { void load(); }, [load]);
  const meta = queue ? { page: queue.page, limit: queue.limit, total: queue.total, total_pages: Math.ceil(queue.total / queue.limit) } : { page, limit: 20, total: 0, total_pages: 0 };
  const returnQuery = `?${query.toString() || `page=${page}`}`;
  return (
    <AdminShell current="reconciliation">
      <a className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground" href={`/admin/orders${returnQuery}`}>← Đơn hàng</a>
      <header className="mt-2">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Quản trị / Thanh toán</p>
        <h1 className="mt-1 font-display text-3xl font-normal sm:text-4xl">Đối soát thanh toán</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">Hàng đợi gồm các khoản cần nhân viên kiểm tra. Gửi bằng chứng giúp hệ thống đối soát; thao tác này không tự xác nhận đã thanh toán.</p>
      </header>
      {error ? <p role="alert" className="mt-4 border border-destructive bg-card px-4 py-3 text-sm text-destructive">{error} <button type="button" className="ml-2 min-h-11 underline" onClick={() => void load()}>Thử lại</button></p> : null}
      <div className="mt-5 min-h-56 overflow-hidden border border-border-subtle bg-card" aria-busy={busy}>
        {busy ? <p role="status" className="py-12 text-center text-sm text-muted-foreground">Đang tải hàng đợi đối soát…</p> : queue?.items.length ? <>
          <div className="hidden lg:block">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Các khoản thanh toán cần đối soát</caption>
              <thead className="border-b border-border-subtle bg-secondary/70 text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Đơn hàng</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Mã tham chiếu thanh toán</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Trạng thái đối soát</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Đưa vào hàng đợi</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {queue.items.map(item => (
                  <tr key={`${item.order_id}:${item.payment_reference}`} className="transition-colors duration-100 hover:bg-secondary/40">
                    <th scope="row" className="px-4 py-3 font-medium"><a className="underline-offset-4 hover:underline" href={`/admin/orders/${encodeURIComponent(item.order_id)}${returnQuery}`}>Đơn #{item.order_id}</a></th>
                    <td className="break-all px-4 py-3 tabular-nums">{item.payment_reference}</td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        tone={item.status === "late_paid" ? "danger" : "neutral"}
                        icon={item.status === "late_paid" ? <AlertTriangle size={12} strokeWidth={1.75} aria-hidden="true" /> : <Clock3 size={12} strokeWidth={1.75} aria-hidden="true" />}
                      >
                        {item.status === "late_paid" ? "Có khoản nhận muộn — cần theo dõi" : "Chờ đối soát"}
                      </StatusBadge>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground tabular-nums"><time dateTime={item.queued_at}>{new Date(item.queued_at).toLocaleString("vi-VN")}</time></td>
                    <td className="px-4 py-3 text-right"><a className={buttonClass} href={`/admin/orders/${encodeURIComponent(item.order_id)}${returnQuery}`}>Mở hồ sơ</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="divide-y divide-border-subtle lg:hidden">
            {queue.items.map(item => (
              <article key={`${item.order_id}:${item.payment_reference}`} className="grid gap-2.5 p-4">
                <a className="font-medium underline-offset-4 hover:underline" href={`/admin/orders/${encodeURIComponent(item.order_id)}${returnQuery}`}>Đơn #{item.order_id}</a>
                <p className="break-all text-xs text-muted-foreground tabular-nums">Mã tham chiếu: <span className="text-foreground">{item.payment_reference}</span></p>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge tone={item.status === "late_paid" ? "danger" : "neutral"}>{item.status === "late_paid" ? "Có khoản nhận muộn — cần theo dõi" : "Chờ đối soát"}</StatusBadge>
                  <time className="text-xs text-muted-foreground tabular-nums" dateTime={item.queued_at}>{new Date(item.queued_at).toLocaleString("vi-VN")}</time>
                </div>
                <a className={`${buttonClass} w-fit`} href={`/admin/orders/${encodeURIComponent(item.order_id)}${returnQuery}`}>Mở hồ sơ</a>
              </article>
            ))}
          </div>
        </> : queue ? <p className="py-12 text-center text-sm text-muted-foreground">Không có khoản thanh toán nào đang chờ nhân viên đối soát.</p> : null}
      </div>
      {queue ? <Pagination meta={meta} change={nextPage => { const next = new URLSearchParams(query); next.set("page", String(nextPage)); setUrl("/admin/payments/reconciliation", next); }} /> : null}
    </AdminShell>
  );
}

export function AdminOrderDetailPage({ orderId }: { orderId: string }) {
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [payments, setPayments] = useState<AdminOrderPayment | null>(null);
  const [paymentError, setPaymentError] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState("");
  const [success, setSuccess] = useState("");
  const [evidenceSource, setEvidenceSource] = useState<EvidenceSource>("payos_dashboard");
  const [paymentReference, setPaymentReference] = useState("");
  const [reconciliationNote, setReconciliationNote] = useState("");
  const [attested, setAttested] = useState(false);
  const [reconciliationError, setReconciliationError] = useState("");
  const [reconciliationSuccess, setReconciliationSuccess] = useState("");
  const [pending, setPending] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const load = useCallback(async () => {
    if (!/^[1-9]\d*$/.test(orderId)) { setError("Không tìm thấy đơn hàng."); setOrder(null); return false; }
    try { setOrder(await requestApi<OrderDetail>(`/admin/orders/${encodeURIComponent(orderId)}`)); setError(""); return true; }
    catch (cause) { setError(explain(cause)); return false; }
  }, [orderId]);
  useEffect(() => { void load(); }, [load]);
  const loadPayments = useCallback(async () => {
    try {
      setPayments(await requestApi<AdminOrderPayment>(`/admin/orders/${encodeURIComponent(orderId)}/payments`));
      setPaymentError("");
    } catch (cause) {
      setPaymentError(explain(cause));
    }
  }, [orderId]);
  useEffect(() => {
    if (order?.payment_method === "payos") void loadPayments();
  }, [loadPayments, order?.payment_method]);
  async function submitReconciliation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setReconciliationError(""); setReconciliationSuccess("");
    const cleanReference = paymentReference.trim();
    const cleanNote = reconciliationNote.trim();
    if (!cleanReference || utf8ByteLength(cleanReference) > 191) {
      setReconciliationError("Mã tham chiếu phải có từ 1 đến 191 byte UTF-8."); return;
    }
    if (!cleanNote || utf8ByteLength(cleanNote) > 500) {
      setReconciliationError("Ghi chú xác nhận phải có từ 1 đến 500 byte UTF-8."); return;
    }
    if (!attested) {
      setReconciliationError("Xác nhận rằng bằng chứng đã được kiểm tra trước khi gửi."); return;
    }
    if (!window.confirm(`Gửi bằng chứng từ ${evidenceSource === "payos_dashboard" ? "PayOS Dashboard" : "bộ phận hỗ trợ PayOS"}?\n\nMã tham chiếu: ${cleanReference}\n\nGhi chú: ${cleanNote}\n\nThao tác chỉ ghi nhận bằng chứng. PayOS payment status do máy chủ xác minh mới là căn cứ thanh toán.`)) return;
    setPending(true);
    try {
      const result = await requestApi<AdminOrderPayment>(`/admin/orders/${encodeURIComponent(orderId)}/payments/reconciliation/resolve`, {
        method: "POST",
        body: { evidence_source: evidenceSource, payment_reference: cleanReference, note: cleanNote },
      });
      setPayments(result);
      await load();
      setReconciliationSuccess(`Đã cập nhật kết quả đối soát từ máy chủ. Trạng thái thanh toán hiện tại: ${paymentStatusLabels[result.payment_status] ?? result.payment_status}. Bằng chứng nhân viên không tự xác nhận PayOS đã thanh toán.`);
      requestAnimationFrame(() => heading.current?.focus());
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 404) {
        setReconciliationError("Không tìm thấy đơn hàng hoặc mục đối soát đang mở. Bằng chứng chưa được xác nhận; hãy tải lại hồ sơ hoặc hàng đợi.");
      } else if (cause instanceof ApiError && cause.status === 409) {
        await loadPayments();
        await load();
        if (cause.code === "PAYMENT_ALREADY_PAID") setReconciliationError("Máy chủ xác nhận khoản thanh toán đã paid. Đã tải lại trạng thái; không gửi thêm bằng chứng.");
        else if (cause.code === "PAYMENT_PROVIDER_ACTIVE") setReconciliationError("Liên kết PayOS vẫn đang hoạt động. Chưa thể đóng đối soát; hãy chờ hoặc kiểm tra lại trạng thái.");
        else if (cause.code === "PAYMENT_PROVIDER_AMBIGUOUS") setReconciliationError("PayOS chưa trả trạng thái đủ rõ để đóng đối soát. Bằng chứng vẫn được giữ trong biểu mẫu; hãy kiểm tra lại sau.");
        else if (cause.code === "PAYMENT_RECONCILIATION_ALREADY_RESOLVED") setReconciliationError("Mục đối soát đã được xử lý. Đã tải lại trạng thái mới nhất.");
        else setReconciliationError("Mục đối soát không còn đủ điều kiện. Đã tải lại trạng thái mới nhất.");
      } else if (cause instanceof ApiError && cause.status === 503) {
        setReconciliationError("Chưa thể xác minh trạng thái với PayOS. Bằng chứng chưa được xác nhận; hãy giữ thông tin và thử lại sau.");
      } else if (cause instanceof ApiError && cause.status === 422) {
        setReconciliationError(fieldErrors(cause).payment_reference ?? fieldErrors(cause).note ?? "Thông tin đối soát chưa hợp lệ. Hãy kiểm tra các trường và gửi lại.");
      } else {
        setReconciliationError(explain(cause));
      }
    } finally { setPending(false); }
  }
  async function checkClosedReconciliation() {
    if (pending) return;
    setPending(true); setReconciliationError(""); setReconciliationSuccess("");
    try {
      const result = await requestApi<AdminOrderPayment>(`/admin/orders/${encodeURIComponent(orderId)}/payments/reconciliation/check`, { method: "POST" });
      setPayments(result);
      await load();
      const status = result.reconciliation?.status;
      if (status === "late_paid") setReconciliationSuccess("PayOS đã xác nhận khoản nhận muộn. Case đã chuyển về hàng đợi để nhân viên theo dõi; đơn vẫn giữ nguyên trạng thái.");
      else if (result.payment_status === "paid" || status === "settled") setReconciliationSuccess("Máy chủ hiện xác nhận PayOS đã thanh toán. Đơn không tự mở lại; hãy xem trạng thái đơn trước khi tiếp tục.");
      else setReconciliationSuccess(`PayOS chưa xác nhận đã thanh toán. Trạng thái đối soát hiện tại: ${status ?? "đang được cập nhật"}.`);
      requestAnimationFrame(() => heading.current?.focus());
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 503) setReconciliationError("PayOS hiện chưa thể kiểm tra. Trạng thái và bằng chứng đã lưu không thay đổi; hãy thử lại sau.");
      else if (cause instanceof ApiError && cause.status === 404) setReconciliationError("Không tìm thấy đơn hàng để kiểm tra lại. Bằng chứng và trạng thái đã lưu không bị thay đổi.");
      else if (cause instanceof ApiError && cause.status === 409 && cause.code === "PAYMENT_PROVIDER_AMBIGUOUS") setReconciliationError("PayOS chưa trả kết quả đủ rõ. Trạng thái đối soát và bằng chứng đã lưu được giữ nguyên; hãy thử lại sau.");
      else setReconciliationError(explain(cause));
    } finally { setPending(false); }
  }
  async function mutate(path: string, body: object, success: string) {
    setPending(true); setError(""); setSuccess(""); setNoteError("");
    try { await requestApi(path, { method: "PATCH", body }); setNote(""); await load(); setSuccess(success); requestAnimationFrame(() => heading.current?.focus()); }
    catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        const refreshed = await load();
        setError(refreshed
          ? "Trạng thái đơn đã thay đổi. Đã tải lại dữ liệu; hãy kiểm tra trước khi tiếp tục."
          : "Trạng thái đơn đã thay đổi, nhưng không thể tải lại dữ liệu. Hãy làm mới trang trước khi tiếp tục.");
      }
      else { setError(explain(cause)); if (cause instanceof ApiError && cause.status === 422) setNoteError(fieldErrors(cause).note ?? "Kiểm tra lại nội dung ghi chú."); }
    } finally { setPending(false); }
  }
  if (error && !order) {
    return (
      <AdminShell current="orders">
        <div className="border border-border-subtle bg-card p-8">
          <h1 className="font-display text-3xl font-normal">Không tìm thấy đơn hàng</h1>
          <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>
          <a className="mt-4 inline-flex min-h-11 items-center underline underline-offset-4" href={`/admin/orders${window.location.search}`}>Quay lại danh sách</a>
        </div>
      </AdminShell>
    );
  }
  if (!order) return <AdminShell current="orders"><p role="status" className="border border-border-subtle bg-card p-8 text-sm text-muted-foreground">Đang tải đơn hàng…</p></AdminShell>;
  const next: Record<string, [string, string]> = { pending: ["preparing", "Xác nhận chuẩn bị"], preparing: ["shipping", "Bàn giao vận chuyển"], shipping: ["delivered", "Xác nhận đã giao"] };
  const delivery = next[order.order_status];
  const paymentBlocksFulfillment = order.payment_method === "payos" && order.payment_status !== "paid";
  const activePayosLink = Boolean(payments?.attempts.some(attempt => attempt.status === "pending" && attempt.checkout_url));
  const paymentIsPaid = order.payment_status === "paid" || payments?.payment_status === "paid";
  const reconciliation = payments?.reconciliation ?? null;
  const currentOrderStatus = orderStatusLabels[order.order_status] ?? "Đang cập nhật";
  const currentPaymentStatus = paymentStatusLabels[order.payment_status] ?? "Đang cập nhật";

  return (
    <AdminShell current="orders">
      <a className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground" href={`/admin/orders${window.location.search}`}>← Danh sách đơn hàng</a>

      <header className="mt-2 border border-border-subtle bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 ref={heading} tabIndex={-1} className="min-w-0 break-all font-display text-3xl font-normal outline-none sm:text-4xl">{order.order_code}</h1>
            <p className="mt-2 text-sm text-muted-foreground">{currentOrderStatus} · {order.payment_method.toUpperCase()} · {currentPaymentStatus}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <OrderStatusBadge status={order.order_status} />
            <PaymentStatusBadge status={order.payment_status} />
            <span className="inline-flex min-h-7 items-center border border-border-subtle bg-secondary px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-foreground">
              {order.payment_method.toUpperCase()}
            </span>
          </div>
        </div>
      </header>

      {error && <p role="alert" className="mt-4 border border-destructive bg-card px-4 py-3 text-sm text-destructive">{error}</p>}
      {success && <p role="status" className="mt-4 border border-[var(--editorial-focus)] bg-[color-mix(in_srgb,var(--editorial-focus)_8%,var(--card))] px-4 py-3 text-sm">{success}</p>}

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="min-w-0 space-y-5">
          {order.cancel_reason && (
            <section className="border border-destructive bg-[color-mix(in_srgb,var(--destructive)_5%,var(--card))] p-5">
              <h2 className="font-display text-xl font-normal text-destructive">Lý do khách yêu cầu hủy</h2>
              <p className="mt-2 text-sm">{order.cancel_reason}</p>
            </section>
          )}

          <section className="border border-border-subtle bg-card p-5 sm:p-6">
            <h2 className="font-display text-2xl font-normal">Sản phẩm</h2>
            <div className="mt-4 divide-y divide-border-subtle border-y border-border-subtle text-sm">
              {order.items.map(item => (
                <div className="flex flex-wrap items-baseline justify-between gap-2 py-3" key={item.id}>
                  <p className="min-w-0">
                    <span className="font-medium">{item.product_name}</span>
                    <span className="text-muted-foreground"> · {item.variant_sku} · {item.color_name}/{item.size_name} × {item.quantity}</span>
                  </p>
                  <span className="shrink-0 font-medium tabular-nums">{formatVnd(Number(item.unit_price))}</span>
                </div>
              ))}
            </div>
            <dl className="mt-4 ml-auto grid max-w-xs grid-cols-2 gap-x-6 gap-y-2 text-sm">
              <dt className="text-muted-foreground">Tạm tính</dt><dd className="text-right tabular-nums">{formatVnd(Number(order.subtotal_amount))}</dd>
              <dt className="text-muted-foreground">Giảm giá</dt><dd className="text-right tabular-nums">{formatVnd(Number(order.discount_amount))}</dd>
              <dt className="text-muted-foreground">Phí giao hàng</dt><dd className="text-right tabular-nums">{formatVnd(Number(order.shipping_fee))}</dd>
              <dt className="border-t border-border-subtle pt-2 font-semibold">Tổng cộng</dt><dd className="border-t border-border-subtle pt-2 text-right font-semibold tabular-nums">{formatVnd(Number(order.total_amount))}</dd>
            </dl>
          </section>

          {order.payment_method === "payos" && (
            <section className="border border-border-subtle bg-card p-5 sm:p-6">
              <h2 className="font-display text-2xl font-normal">Lịch sử thanh toán PayOS</h2>
              {paymentError ? <p role="alert" className="mt-3 text-sm text-destructive">{paymentError} <button type="button" className="ml-2 min-h-11 underline" onClick={() => void loadPayments()}>Thử lại</button></p> : null}
              {!paymentError && !payments ? <p role="status" className="mt-3 text-sm text-muted-foreground">Đang tải lịch sử thanh toán…</p> : null}
              {payments?.events.some(event => event.event_status === "late_success") ? (
                <p role="status" className="mt-3 border border-destructive bg-[color-mix(in_srgb,var(--destructive)_6%,var(--card))] px-4 py-3 text-sm">
                  PayOS đã xác nhận nhận tiền sau khi đơn bị hủy. Đơn vẫn giữ trạng thái đã hủy; cần nhân viên đối soát thủ công. Không mở lại đơn hoặc tự hoàn tiền.
                </p>
              ) : null}
              {payments?.attempts.length ? (
                <ol className="mt-4 divide-y divide-border-subtle border-y border-border-subtle">
                  {payments.attempts.map(attempt => (
                    <li key={String(attempt.id)} className="grid min-w-0 gap-1 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto]">
                      <div>
                        <p className="break-all font-medium tabular-nums">{attempt.reference} · {attempt.status}</p>
                        <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">{formatVnd(Number(attempt.amount))}</p>
                      </div>
                      <time className="text-xs text-muted-foreground tabular-nums" dateTime={attempt.created_at}>{new Date(attempt.created_at).toLocaleString("vi-VN")}</time>
                    </li>
                  ))}
                </ol>
              ) : null}
              {payments?.events.length ? (
                <ul className="mt-4 space-y-2 text-xs text-muted-foreground">
                  {payments.events.map(event => (
                    <li key={String(event.id)} className="break-words">
                      <span className="font-medium text-foreground">{paymentEventLabels[event.event_status] ?? event.event_type ?? event.event_status}</span>
                      {event.source ? ` · ${event.source === "provider_reconciliation" ? "Đối soát nhà cung cấp" : event.source === "webhook" ? "Webhook" : event.source}` : ""}
                      {event.provider_transaction_id ? ` · Mã giao dịch ${event.provider_transaction_id}` : ""}
                      {` · ${new Date(event.created_at).toLocaleString("vi-VN")}`}
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          )}

          {order.payment_method === "payos" && payments && (
            <section className="border border-border-subtle bg-card p-5 sm:p-6">
              <h2 className="font-display text-2xl font-normal">Đối soát thủ công</h2>
              <p className="mt-2 max-w-3xl text-sm text-muted-foreground">Ghi nhận nguồn và bằng chứng đã kiểm tra. Nhân viên không thể tự xác nhận thanh toán; chỉ kết quả PayOS được máy chủ xác minh mới cập nhật payment status.</p>
              {reconciliation ? (
                <dl className="mt-4 grid gap-3 border-y border-border-subtle py-4 text-sm sm:grid-cols-2">
                  <div><dt className="text-xs uppercase tracking-[0.08em] text-muted-foreground">Trạng thái đối soát</dt><dd className="mt-1 font-medium">{reconciliation.status === "open" ? "Đang chờ xử lý" : reconciliation.status === "closed_unpaid" ? "Đã đóng, không ghi nhận thanh toán" : reconciliation.status === "settled" ? "Đã đối soát với trạng thái paid" : reconciliation.status === "late_paid" ? "Có khoản nhận muộn — cần theo dõi" : reconciliation.status}</dd></div>
                  <div><dt className="text-xs uppercase tracking-[0.08em] text-muted-foreground">Đưa vào hàng đợi</dt><dd className="mt-1 tabular-nums">{new Date(reconciliation.queued_at).toLocaleString("vi-VN")}</dd></div>
                  {reconciliation.resolved_at ? <div><dt className="text-xs uppercase tracking-[0.08em] text-muted-foreground">Đã xử lý lúc</dt><dd className="mt-1 tabular-nums">{new Date(reconciliation.resolved_at).toLocaleString("vi-VN")}</dd></div> : null}
                  {reconciliation.late_paid_at ? <div><dt className="text-xs uppercase tracking-[0.08em] text-muted-foreground">Khoản nhận muộn lúc</dt><dd className="mt-1 tabular-nums">{new Date(reconciliation.late_paid_at).toLocaleString("vi-VN")}</dd></div> : null}
                  {reconciliation.evidence_source ? <div><dt className="text-xs uppercase tracking-[0.08em] text-muted-foreground">Nguồn bằng chứng</dt><dd className="mt-1">{reconciliation.evidence_source === "payos_dashboard" ? "PayOS Dashboard" : "Hỗ trợ PayOS"}</dd></div> : null}
                  {reconciliation.evidence_reference ? <div className="min-w-0"><dt className="text-xs uppercase tracking-[0.08em] text-muted-foreground">Mã tham chiếu đã ghi nhận</dt><dd className="mt-1 break-all font-medium tabular-nums">{reconciliation.evidence_reference}</dd></div> : null}
                  {reconciliation.staff_note ? <div className="min-w-0"><dt className="text-xs uppercase tracking-[0.08em] text-muted-foreground">Ghi chú nhân viên</dt><dd className="mt-1 break-words">{reconciliation.staff_note}</dd></div> : null}
                  {reconciliation.resolved_by_user_id ? <div><dt className="text-xs uppercase tracking-[0.08em] text-muted-foreground">Nhân viên xử lý</dt><dd className="mt-1 tabular-nums">#{reconciliation.resolved_by_user_id}</dd></div> : null}
                  {reconciliation.provider_lookup_result ? <div><dt className="text-xs uppercase tracking-[0.08em] text-muted-foreground">Kết quả tra cứu PayOS</dt><dd className="mt-1 break-words">{reconciliation.provider_lookup_result}</dd></div> : null}
                </dl>
              ) : <p className="mt-3 text-sm text-muted-foreground">Hồ sơ này không có mục đối soát đang mở.</p>}
              {reconciliationError ? <p role="alert" className="mt-4 border border-destructive bg-[color-mix(in_srgb,var(--destructive)_5%,var(--card))] px-4 py-3 text-sm text-destructive">{reconciliationError}</p> : null}
              {reconciliationSuccess ? <p role="status" className="mt-4 border border-border-subtle bg-secondary/70 px-4 py-3 text-sm">{reconciliationSuccess}</p> : null}
              {reconciliation?.status === "open" && paymentIsPaid ? <p role="status" className="mt-4 border border-border-subtle bg-secondary/50 px-4 py-3 text-sm">Máy chủ đã xác nhận thanh toán. Đã khóa thao tác đối soát; chỉ tiếp tục fulfillment theo trạng thái đơn.</p> : null}
              {reconciliation?.status === "late_paid" ? <p role="status" className="mt-4 border border-destructive bg-[color-mix(in_srgb,var(--destructive)_5%,var(--card))] px-4 py-3 text-sm">PayOS báo đã nhận tiền sau khi mục đối soát được đóng. Đơn hàng giữ nguyên trạng thái; cần nhân viên theo dõi giao dịch. Không mở lại đơn hoặc tự hoàn tiền.</p> : null}
              {reconciliation?.status === "closed_unpaid" ? <button type="button" disabled={pending} className={`${buttonClass} mt-4 w-fit`} onClick={() => void checkClosedReconciliation()}>{pending ? "Đang kiểm tra với PayOS…" : "Kiểm tra lại với PayOS"}</button> : null}
              {reconciliation?.status === "open" && !paymentIsPaid && activePayosLink ? <p role="status" className="mt-4 border border-border-subtle bg-secondary/50 px-4 py-3 text-sm">Liên kết PayOS vẫn đang hoạt động. Chưa thể đóng mục đối soát khi khoản thanh toán còn hiệu lực.</p> : null}
              {reconciliation?.status === "open" && !paymentIsPaid && !activePayosLink ? (
                <form className="mt-5 grid max-w-2xl gap-4" onSubmit={event => void submitReconciliation(event)}>
                  <LabelField label="Nguồn bằng chứng"><select id="admin-reconciliation-evidence-source" name="evidence_source" className={inputClass} value={evidenceSource} onChange={event => setEvidenceSource(event.target.value as EvidenceSource)}><option value="payos_dashboard">PayOS Dashboard</option><option value="payos_support">Hỗ trợ PayOS</option></select></LabelField>
                  <LabelField label="Mã tham chiếu thanh toán"><input className={inputClass} name="payment_reference" autoComplete="off" required value={paymentReference} onChange={event => setPaymentReference(event.target.value)} /></LabelField>
                  <LabelField label="Ghi chú xác nhận (được lưu trong nhật ký đối soát)"><textarea className={`${inputClass} min-h-28 py-2.5`} name="note" required value={reconciliationNote} onChange={event => setReconciliationNote(event.target.value)} /></LabelField>
                  <label className="flex min-h-11 items-start gap-3 text-sm"><input id="admin-reconciliation-attestation" name="evidence_attestation" type="checkbox" className="mt-1 size-5 shrink-0 accent-[var(--primary)] focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2" checked={attested} onChange={event => setAttested(event.target.checked)} /><span>Tôi xác nhận nguồn, mã tham chiếu và ghi chú phản ánh bằng chứng tôi đã kiểm tra. Tôi hiểu thao tác này không tự đánh dấu đơn PayOS đã thanh toán.</span></label>
                  <button type="submit" disabled={pending} className={`${primaryClass} w-fit`}>{pending ? "Đang xác minh và gửi…" : "Gửi bằng chứng đối soát"}</button>
                </form>
              ) : null}
            </section>
          )}

          <section className="border border-border-subtle bg-card p-5 sm:p-6">
            <h2 className="font-display text-2xl font-normal">Lịch sử trạng thái</h2>
            <ol className="mt-4 border-l border-border-subtle pl-5">
              {order.status_history.map(event => (
                <li className="relative pb-4 last:pb-0" key={event.id}>
                  <span aria-hidden="true" className="absolute -left-[1.45rem] top-1.5 size-2 bg-primary" />
                  <p className="text-sm font-medium">{event.from_status ? orderStatusLabels[event.from_status] ?? "Đang cập nhật" : "—"} → {orderStatusLabels[event.to_status] ?? "Đang cập nhật"}</p>
                  {event.note && <p className="mt-1 text-sm text-muted-foreground">{event.note}</p>}
                  <time className="mt-0.5 block text-xs text-muted-foreground tabular-nums">{new Date(event.created_at).toLocaleString("vi-VN")}</time>
                </li>
              ))}
            </ol>
          </section>
        </div>

        {/* Sticky action & recipient workbench */}
        <aside className="space-y-5 xl:sticky xl:top-6">
          <section className="border border-border-subtle bg-card p-5">
            <h2 className="font-display text-xl font-normal">Người nhận</h2>
            <p className="mt-2 text-sm font-medium">{order.recipient_name}</p>
            <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">{order.recipient_phone}</p>
            <p className="mt-2 break-words text-sm leading-relaxed text-muted-foreground">{order.shipping_address}</p>
          </section>

          <section className="grid gap-3 border border-border-subtle bg-card p-5">
            <h2 className="font-display text-xl font-normal">Xử lý đơn hàng</h2>
            {paymentBlocksFulfillment && order.order_status === "pending" ? (
              <p className="border border-border-subtle bg-secondary/60 px-3.5 py-3 text-xs leading-relaxed text-foreground">
                Chỉ có thể bắt đầu xử lý PayOS sau khi máy chủ xác nhận đã thanh toán.
              </p>
            ) : null}
            {delivery && !paymentBlocksFulfillment && (
              <button type="button" disabled={pending} className={`${primaryClass} w-full`} onClick={() => void mutate(`/admin/orders/${encodeURIComponent(order.id)}/status`, { order_status: delivery[0] }, `Đã cập nhật trạng thái: ${orderStatusLabels[delivery[0]]}.`)}>
                {delivery[1]}
              </button>
            )}
            {order.order_status === "cancel_requested" && (
              <div className="grid gap-3 border-t border-border-subtle pt-3">
                <button type="button" disabled={pending} className={`${buttonClass} w-full hover:border-destructive hover:text-destructive`} onClick={() => { if (window.confirm("Duyệt hủy và hoàn tồn đơn hàng?")) void mutate(`/admin/orders/${encodeURIComponent(order.id)}/status`, { order_status: "cancelled" }, "Đã duyệt yêu cầu hủy."); }}>
                  Duyệt hủy
                </button>
                <LabelField label="Ghi chú từ chối (bắt buộc, tối đa 255 ký tự)" error={noteError}>
                  <textarea id="admin-cancellation-note" name="note" autoComplete="off" value={note} onChange={event => { setNote(event.target.value); setNoteError(""); }} className={`${inputClass} min-h-24 py-2.5`} />
                </LabelField>
                <button
                  type="button"
                  disabled={pending}
                  className={`${buttonClass} w-full`}
                  onClick={() => {
                    if (!note.trim() || [...note.trim()].length > 255) { setNoteError("Nhập ghi chú từ chối từ 1 đến 255 ký tự."); return; }
                    void mutate(`/admin/orders/${encodeURIComponent(order.id)}/status`, { order_status: "pending", note }, "Đã từ chối yêu cầu hủy.");
                  }}
                >
                  Từ chối yêu cầu
                </button>
              </div>
            )}
            {order.payment_method === "cod" && order.order_status === "delivered" && order.payment_status === "unpaid" && (
              <button type="button" disabled={pending} className={`${primaryClass} w-full`} onClick={() => void mutate(`/admin/orders/${encodeURIComponent(order.id)}/payment-status`, { payment_status: "paid" }, "Đã ghi nhận đã thu COD.")}>
                Xác nhận đã thu COD
              </button>
            )}
            {!delivery && order.order_status !== "cancel_requested" && !(order.payment_method === "cod" && order.order_status === "delivered" && order.payment_status === "unpaid") ? (
              <p className="text-xs text-muted-foreground">Không có thao tác vận hành khả dụng ở trạng thái hiện tại.</p>
            ) : null}
          </section>
        </aside>
      </div>
    </AdminShell>
  );
}

export function AdminProductsPlaceholder({ title }: { title: string }) {
  return title === "Danh mục" ? <AdminCategoriesPage /> : <AdminProductsPage />;
}

export function AdminProductEditorRoute({ productId }: { productId?: string }) {
  return <ProductEditor id={productId} />;
}
