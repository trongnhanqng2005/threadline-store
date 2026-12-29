import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ApiError, requestApi, requestApiWithMeta } from "@/lib/api-client";
import { useAuth } from "@/features/auth/auth-context";
import { formatVnd } from "@/lib/formatters";

type Meta = { page: number; limit: number; total: number; total_pages: number };
type Category = { id: string | number; parent_id: string | number | null; name: string; slug: string; sort_order: number; is_active: boolean };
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

const inputClass = "min-h-11 w-full border border-input-border bg-background px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";
const buttonClass = "inline-flex min-h-11 items-center justify-center border border-input-border px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 disabled:cursor-wait disabled:opacity-60";
const primaryClass = `${buttonClass} border-primary bg-primary text-primary-foreground`;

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
    return <main className="mx-auto max-w-3xl px-5 py-20"><h1 className="font-display text-3xl">Không có quyền truy cập</h1><p className="mt-3">Khu vực này chỉ dành cho nhân viên và quản trị viên.</p><a className="mt-6 inline-flex min-h-11 items-center underline" href="/">Về cửa hàng</a></main>;
  }
  const links = [["products", "/admin/products", "Sản phẩm"], ["categories", "/admin/categories", "Danh mục"], ["orders", "/admin/orders", "Đơn hàng"]];
  return <div className="min-h-screen bg-background text-foreground md:flex">
    <div className="flex min-h-16 items-center justify-between px-5 md:hidden">
      <a className="font-display text-xl" href="/admin/orders">THREADLINE / ADMIN</a>
      <button ref={trigger} type="button" className={buttonClass} aria-expanded={open} aria-controls="admin-nav" onClick={() => setOpen(value => !value)}>
        {open ? "Đóng menu quản trị" : "Mở menu quản trị"}
      </button>
    </div>
    <nav id="admin-nav" aria-label="Điều hướng quản trị" className={`${open ? "block" : "hidden"} border-b border-border px-5 pb-4 md:block md:min-h-screen md:w-60 md:shrink-0 md:border-b-0 md:border-r md:px-6 md:py-8`}>
      <a className="hidden font-display text-xl md:inline-flex" href="/admin/orders">THREADLINE / ADMIN</a>
      <div className="mt-2 grid gap-2 md:mt-8">
        {links.map(([key, href, label]) => <a key={key} href={href} aria-current={current === key ? "page" : undefined} onClick={() => close()} className={`inline-flex min-h-11 items-center px-2 underline-offset-4 hover:underline ${current === key ? "font-semibold underline" : ""}`}>{label}</a>)}
        <button className="min-h-11 px-2 text-left underline" onClick={() => void logout()}>Đăng xuất</button>
      </div>
    </nav>
    <main className="min-w-0 flex-1 px-5 py-8 sm:px-8 lg:px-12">{children}</main>
  </div>;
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
  return <nav aria-label="Phân trang" className="mt-5 flex flex-wrap items-center gap-2">
    <span className="mr-auto text-sm">Tổng {meta.total} · Trang {meta.page} / {meta.total_pages || 1}</span>
    <button className={buttonClass} disabled={meta.page <= 1} onClick={() => change(meta.page - 1)}>Trước</button>
    <button className={buttonClass} disabled={!meta.total_pages || meta.page >= meta.total_pages} onClick={() => change(meta.page + 1)}>Tiếp</button>
  </nav>;
}

function FilterDialog({ title, open, onOpen, onClose, children, reset, apply, count }: {
  title: string; open: boolean; onOpen: () => void; onClose: () => void; children: ReactNode; reset: () => void; apply: () => void; count: number;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (!open) {
      if (active) requestAnimationFrame(() => trigger.current?.focus());
      setActive(false);
      return;
    }
    setActive(true);
    const first = dialog.current?.querySelector<HTMLElement>("input,select,button");
    first?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.stopPropagation(); onClose(); }
      if (event.key !== "Tab" || !dialog.current) return;
      const focusable = [...dialog.current.querySelectorAll<HTMLElement>("button,input,select,[tabindex]:not([tabindex='-1'])")].filter(el => !el.hasAttribute("disabled"));
      if (!focusable.length) return;
      const firstItem = focusable[0], lastItem = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === firstItem) { event.preventDefault(); lastItem.focus(); }
      else if (!event.shiftKey && document.activeElement === lastItem) { event.preventDefault(); firstItem.focus(); }
    };
    document.addEventListener("keydown", keydown);
    return () => document.removeEventListener("keydown", keydown);
  }, [open, active, onClose]);
  return <>
    <button ref={trigger} type="button" className={`${buttonClass} md:hidden`} aria-expanded={open} aria-controls="admin-filter-dialog" onClick={onOpen}>
      {title} · {count}
    </button>
    {open && <div className="fixed inset-0 z-50 bg-black/40 p-4 md:hidden" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={dialog} id="admin-filter-dialog" role="dialog" aria-modal="true" aria-labelledby="filter-dialog-title" className="mx-auto mt-8 max-h-[85vh] max-w-lg overflow-auto border border-input-border bg-background p-5">
        <h2 id="filter-dialog-title" className="font-display text-2xl">{title}</h2>
        <div className="mt-5 grid gap-4">{children}</div>
        <div className="mt-6 flex flex-wrap gap-2"><button type="button" className={buttonClass} onClick={reset}>Đặt lại</button><button type="button" className={primaryClass} onClick={apply}>Áp dụng</button><button type="button" className={buttonClass} onClick={onClose}>Đóng</button></div>
      </div>
    </div>}
  </>;
}

function LabelField({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return <label className="grid min-w-0 gap-1 text-sm"><span>{label}</span>{children}{error && <span className="text-destructive" role="alert">{error}</span>}</label>;
}

function ProductFilters({ values, onChange }: { values: URLSearchParams; onChange: (next: URLSearchParams) => void }) {
  const [draft, setDraft] = useState(() => ({ q: values.get("q") ?? "", category_id: values.get("category_id") ?? "", status: values.get("status") ?? "" }));
  const [categories, setCategories] = useState<Category[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => { setDraft({ q: values.get("q") ?? "", category_id: values.get("category_id") ?? "", status: values.get("status") ?? "" }); }, [values.toString()]);
  useEffect(() => { void requestApiWithMeta<Category[]>("/admin/categories?page=1&limit=100").then(result => setCategories(result.data)).catch(() => undefined); }, []);
  const count = Number(Boolean(values.get("q"))) + Number(Boolean(values.get("category_id"))) + Number(Boolean(values.get("status")));
  const controls = <>
    <LabelField label="Tìm tên hoặc slug"><input name="q" type="search" autoComplete="off" className={inputClass} value={draft.q} onChange={event => setDraft({ ...draft, q: event.target.value })} /></LabelField>
    <LabelField label="Danh mục"><select name="category_id" className={inputClass} value={draft.category_id} onChange={event => setDraft({ ...draft, category_id: event.target.value })}><option value="">Tất cả danh mục</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></LabelField>
    <LabelField label="Trạng thái"><select name="status" className={inputClass} value={draft.status} onChange={event => setDraft({ ...draft, status: event.target.value })}><option value="">Tất cả</option>{["draft", "active", "inactive"].map(status => <option key={status}>{status}</option>)}</select></LabelField>
  </>;
  const apply = () => { const next = new URLSearchParams(); Object.entries(draft).forEach(([key, value]) => value && next.set(key, value.trim())); next.set("page", "1"); onChange(next); setOpen(false); };
  const reset = () => setDraft({ q: "", category_id: "", status: "" });
  return <section aria-label="Bộ lọc sản phẩm" className="mt-6 border-y border-border py-4">
    <FilterDialog title="Lọc sản phẩm" open={open} onOpen={() => setOpen(true)} onClose={() => { setDraft({ q: values.get("q") ?? "", category_id: values.get("category_id") ?? "", status: values.get("status") ?? "" }); setOpen(false); }} reset={reset} apply={apply} count={count}>{controls}</FilterDialog>
    <div className="hidden gap-3 md:grid md:grid-cols-[minmax(12rem,1fr)_minmax(10rem,0.7fr)_minmax(9rem,0.6fr)_auto] md:items-end">{controls}<button type="button" className={primaryClass} onClick={apply}>Áp dụng bộ lọc</button></div>
  </section>;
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
  return <AdminShell current="products"><header><p className="text-sm text-muted-foreground">Quản trị / Catalog</p><h1 className="mt-2 font-display text-4xl">Sản phẩm</h1><div className="mt-4 flex flex-wrap gap-2"><a className={primaryClass} href="/admin/products/new">Thêm sản phẩm</a><a className={buttonClass} href="/admin/categories">Danh mục</a></div></header>
    <ProductFilters values={query} onChange={next => setUrl("/admin/products", next)} />
    {error ? <p role="alert" className="mt-5">{error} <button className="min-h-11 underline" onClick={() => void load()}>Thử lại</button></p> : null}
    <div className="mt-4 min-h-72 divide-y divide-border" aria-busy={busy}>
      {busy ? <p role="status" className="py-12">Đang tải sản phẩm…</p> : products.length ? products.map(product => <article key={product.id} className="grid gap-2 py-4 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-center">
        <div><a className="font-medium underline" href={`/admin/products/${encodeURIComponent(product.id)}`}>{product.name}</a><p className="text-sm text-muted-foreground">{product.slug}</p></div>
        <span>Danh mục ID: {product.category_id}</span><span>{product.status}</span><a className={`${buttonClass} w-fit`} href={`/admin/products/${encodeURIComponent(product.id)}`}>Chỉnh sửa</a>
      </article>) : <div className="py-12"><p>{query.get("q") || query.get("category_id") || query.get("status") ? "Không có sản phẩm phù hợp." : "Chưa có sản phẩm."}</p>{(query.get("q") || query.get("category_id") || query.get("status")) && <button className="mt-3 min-h-11 underline" onClick={() => setUrl("/admin/products", new URLSearchParams())}>Xóa bộ lọc</button>}</div>}
    </div>
    <Pagination meta={meta} change={changePage} />
  </AdminShell>;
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
  const load = useCallback(async () => {
    setMessage("");
    try {
      const [categoryResult, colorResult, sizeResult] = await Promise.all([
        requestApiWithMeta<Category[]>("/admin/categories?page=1&limit=100"),
        requestApiWithMeta<Color[]>("/admin/colors?page=1&limit=100"),
        requestApiWithMeta<Size[]>("/admin/sizes?page=1&limit=100"),
      ]);
      setCategories(categoryResult.data); setColors(colorResult.data); setSizes(sizeResult.data);
      if (editing) {
        const product = await requestApi<ProductDetail>(`/admin/products/${encodeURIComponent(id!)}`);
        setValues({ category_id: String(product.category_id), name: product.name, slug: product.slug, description: product.description ?? "", status: product.status });
        setProductId(product.id); setVariants(product.variants); setImages(product.images);
      }
    } catch (error) { setMessage(explain(error)); setNotFound(error instanceof ApiError && error.status === 404); }
  }, [editing, id]);
  useEffect(() => { void load(); }, [load]);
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
  if (id && (!editing || notFound)) return <AdminShell current="products"><h1 className="font-display text-3xl">Không tìm thấy sản phẩm</h1><p role="alert" className="mt-4">{notFound ? message : "Đường dẫn sản phẩm không hợp lệ."}</p><a className="mt-4 inline-flex min-h-11 items-center underline" href="/admin/products">Quay lại danh sách</a></AdminShell>;
  return <AdminShell current="products"><a className="min-h-11 inline-flex items-center underline" href="/admin/products">← Danh sách sản phẩm</a>
    <h1 className="mt-3 font-display text-4xl">{editing ? "Chỉnh sửa sản phẩm" : "Thêm sản phẩm"}</h1>
    {message && <p role="status" className="mt-4">{message}</p>}
    {!editing && productId && <p className="mt-2 text-sm">Mã sản phẩm: {productId}</p>}
    <form onSubmit={save} className="mt-6 grid max-w-3xl gap-4">
      <h2 className="font-display text-2xl">Thông tin sản phẩm</h2>
      <LabelField label="Tên" error={errors.name}><input name="name" className={inputClass} required value={values.name} onChange={event => update("name", event.target.value)} /></LabelField>
      <LabelField label="Slug" error={errors.slug}><input name="slug" className={inputClass} required value={values.slug} onChange={event => update("slug", event.target.value)} /></LabelField>
      <LabelField label="Danh mục" error={errors.category_id}><select name="category_id" required className={inputClass} value={values.category_id} onChange={event => update("category_id", event.target.value)}><option value="">Chọn danh mục</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></LabelField>
      <LabelField label="Mô tả"><textarea name="description" className={`${inputClass} min-h-28 py-2`} value={values.description} onChange={event => update("description", event.target.value)} /></LabelField>
      <LabelField label="Trạng thái"><select name="status" className={inputClass} value={values.status} onChange={event => update("status", event.target.value)}>{["draft", "active", "inactive"].map(status => <option key={status}>{status}</option>)}</select></LabelField>
      <button disabled={busy} className={`${primaryClass} w-fit`}>{busy ? "Đang lưu…" : "Lưu sản phẩm"}</button>
    </form>
    {productId && <>
      <section className="mt-10 max-w-5xl border-t border-border pt-6">
        <h2 className="font-display text-2xl">Biến thể</h2>
        <div className="mt-3 divide-y divide-border">{variants.map(variant => <div key={variant.id} className="grid gap-2 py-4 md:grid-cols-[1fr_1fr_1fr_1fr_auto_auto] md:items-end">
          <span>{colorName(variant.color_id)} / {sizes.find(size => String(size.id) === String(variant.size_id))?.name ?? `Size ${variant.size_id}`}</span>
          <LabelField label="SKU"><input name={`variants.${variant.id}.sku`} className={inputClass} defaultValue={variant.sku} onBlur={event => { if (event.target.value !== variant.sku) void patchVariant(variant, { sku: event.target.value }); }} /></LabelField>
          <LabelField label="Giá (decimal)"><input name={`variants.${variant.id}.price`} inputMode="decimal" className={inputClass} defaultValue={variant.price} onBlur={event => { if (event.target.value !== variant.price) void patchVariant(variant, { price: event.target.value }); }} /></LabelField>
          <LabelField label="Tồn kho"><input name={`variants.${variant.id}.stock_quantity`} type="number" min="0" className={inputClass} defaultValue={variant.stock_quantity} onBlur={event => { if (Number(event.target.value) !== variant.stock_quantity) void patchVariant(variant, { stock_quantity: Number(event.target.value) }); }} /></LabelField>
          <span>{variant.is_active ? "Đang hoạt động" : "Đã vô hiệu hóa"}</span>
          {variant.is_active
            ? <button disabled={busy} className={buttonClass} onClick={() => void deactivateVariant(variant)}>Vô hiệu hóa</button>
            : <button disabled={busy} className={buttonClass} onClick={() => void patchVariant(variant, { is_active: true })}>Kích hoạt</button>}
          {variantRowErrors[variant.id] && <p role="alert" className="text-sm text-destructive md:col-span-6">{variantRowErrors[variant.id]}</p>}
        </div>)}</div>
        <form onSubmit={addVariant} className="mt-5 grid gap-3 border-t border-border pt-5 md:grid-cols-3">
          <h3 className="font-medium md:col-span-3">Thêm biến thể</h3>
          <LabelField label="Màu" error={errors.color_id}><select name="new_variant.color_id" required className={inputClass} value={variantForm.color_id} onChange={event => setVariantForm({ ...variantForm, color_id: event.target.value })}><option value="">Chọn màu</option>{colors.map(color => <option key={color.id} value={color.id}>{color.name}</option>)}</select></LabelField>
          <LabelField label="Kích cỡ" error={errors.size_id}><select name="new_variant.size_id" required className={inputClass} value={variantForm.size_id} onChange={event => setVariantForm({ ...variantForm, size_id: event.target.value })}><option value="">Chọn kích cỡ</option>{sizes.map(size => <option key={size.id} value={size.id}>{size.name}</option>)}</select></LabelField>
          <LabelField label="SKU" error={errors.sku}><input name="new_variant.sku" required className={inputClass} value={variantForm.sku} onChange={event => setVariantForm({ ...variantForm, sku: event.target.value })} /></LabelField>
          <LabelField label="Giá (decimal)" error={errors.price}><input name="new_variant.price" required inputMode="decimal" className={inputClass} value={variantForm.price} onChange={event => setVariantForm({ ...variantForm, price: event.target.value })} /></LabelField>
          <LabelField label="Tồn kho" error={errors.stock_quantity}><input name="new_variant.stock_quantity" required type="number" min="0" className={inputClass} value={variantForm.stock_quantity} onChange={event => setVariantForm({ ...variantForm, stock_quantity: event.target.value })} /></LabelField>
          <button disabled={busy || !colors.length || !sizes.length} className={`${primaryClass} self-end`}>Thêm biến thể</button>
        </form>
      </section>
      <section className="mt-10 max-w-5xl border-t border-border pt-6">
        <h2 className="font-display text-2xl">Hình ảnh</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{images.map(image => <article key={image.id} className="border-b border-border pb-4">
          <img src={image.image_url} alt={`Ảnh sản phẩm ${colorName(image.color_id)}`} className="aspect-[4/3] w-full object-contain bg-muted" />
          <p className="mt-2">{colorName(image.color_id)} · Thứ tự {image.sort_order} · {image.is_primary ? "Ảnh chính" : "Ảnh phụ"}</p>
          <div className="mt-2 flex flex-wrap gap-2"><button disabled={busy || image.is_primary} className={buttonClass} onClick={() => void patchImage(image, { is_primary: true })}>Đặt làm ảnh chính</button>
            <label className="inline-flex min-h-11 items-center gap-2 text-sm">Thứ tự <input name={`images.${image.id}.sort_order`} aria-label={`Thứ tự ảnh ${image.id}`} type="number" min="0" className={`${inputClass} w-20`} defaultValue={image.sort_order} onBlur={event => { if (Number(event.target.value) !== image.sort_order) void patchImage(image, { sort_order: Number(event.target.value) }); }} /></label>
            <button disabled={busy} className={buttonClass} onClick={() => void deleteImage(image)}>Xóa ảnh</button></div>
        </article>)}</div>
        <div className="mt-5 grid max-w-2xl gap-3 border-t border-border pt-5">
          <h3 className="font-medium">Tải ảnh lên</h3>
          <LabelField label="Tệp JPEG, PNG hoặc WebP (tối đa 5 MiB)"><input name="image_file" ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="min-h-11 w-full" onChange={event => chooseFile(event.target.files?.[0] ?? null)} /></LabelField>
          <LabelField label="Màu liên quan (không bắt buộc)"><select name="image_color_id" className={inputClass} value={colorId} onChange={event => setColorId(event.target.value)}><option value="">Ảnh dùng chung</option>{colors.map(color => <option key={color.id} value={color.id}>{color.name}</option>)}</select></LabelField>
          <LabelField label="Thứ tự"><input name="image_sort_order" className={inputClass} type="number" min="0" value={sortOrder} onChange={event => setSortOrder(event.target.value)} /></LabelField>
          {preview && <img src={preview} alt="Xem trước ảnh đang chọn" className="aspect-[4/3] max-h-72 w-full object-contain bg-muted" />}
          {uploadMessage && <p role="status">{uploadMessage}</p>}
          <button disabled={busy || !file} className={`${primaryClass} w-fit`} onClick={() => void uploadImage()}>{busy ? "Đang tải ảnh…" : "Tải ảnh lên"}</button>
        </div>
      </section>
      <button disabled={busy || values.status === "inactive"} className={`${buttonClass} mt-8`} onClick={() => void deactivate()}>Vô hiệu hóa sản phẩm</button>
    </>}
  </AdminShell>;
}

function CategoryPage() {
  const query = useLocationQuery();
  const [rows, setRows] = useState<Category[]>([]);
  const [all, setAll] = useState<Category[]>([]);
  const [meta, setMeta] = useState<Meta>({ page: 1, limit: 20, total: 0, total_pages: 0 });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ id: "", parent_id: "", name: "", slug: "", sort_order: "0", is_active: true });
  const [categoryFieldErrors, setCategoryFieldErrors] = useState<Record<string, string>>({});
  const [mobileOpen, setMobileOpen] = useState(false);
  const load = useCallback(async () => {
    setBusy(true); setError(""); setMessage("");
    try {
      const [result, parents] = await Promise.all([
        requestApiWithMeta<Category[]>(`/admin/categories?${query.toString() || "page=1&limit=20"}`),
        requestApiWithMeta<Category[]>("/admin/categories?page=1&limit=100"),
      ]);
      setRows(result.data); setAll(parents.data);
      setMeta({ page: Number(result.meta.page ?? 1), limit: Number(result.meta.limit ?? 20), total: Number(result.meta.total ?? 0), total_pages: Number(result.meta.total_pages ?? 0) });
    } catch (cause) { setError(explain(cause)); } finally { setBusy(false); }
  }, [query.toString()]);
  useEffect(() => { void load(); }, [load]);
  const filterChange = (key: string, value: string) => { const next = new URLSearchParams(query); value ? next.set(key, value) : next.delete(key); next.set("page", "1"); setUrl("/admin/categories", next); };
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setCategoryFieldErrors({}); setError(""); setMessage("");
    try {
      const body = { parent_id: form.parent_id ? Number(form.parent_id) : null, name: form.name.trim(), slug: form.slug.trim(), sort_order: Number(form.sort_order), is_active: form.is_active };
      if (form.id) await requestApi(`/admin/categories/${encodeURIComponent(form.id)}`, { method: "PATCH", body });
      else await requestApi("/admin/categories", { method: "POST", body });
      setForm({ id: "", parent_id: "", name: "", slug: "", sort_order: "0", is_active: true });
      await load();
      setMessage("Đã lưu danh mục.");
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
  return <AdminShell current="categories"><header><p className="text-sm text-muted-foreground">Quản trị / Catalog</p><h1 className="mt-2 font-display text-4xl">Danh mục</h1></header>
    {error && <p role="alert" className="mt-4">{error}</p>}
    {message && <p role="status" className="mt-4">{message}</p>}
    <div className="mt-6 flex flex-wrap gap-3 border-y border-border py-4">
      <LabelField label="Danh mục cha"><select className={`${inputClass} min-w-48`} value={query.get("parent_id") ?? ""} onChange={event => filterChange("parent_id", event.target.value)}><option value="">Tất cả</option><option value="null">Không có cha</option>{all.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></LabelField>
      <LabelField label="Trạng thái"><select className={`${inputClass} min-w-40`} value={query.get("is_active") ?? ""} onChange={event => filterChange("is_active", event.target.value)}><option value="">Tất cả</option><option value="true">Đang hoạt động</option><option value="false">Đã vô hiệu hóa</option></select></LabelField>
      <button className={`${buttonClass} self-end md:hidden`} aria-expanded={mobileOpen} aria-controls="category-form" onClick={() => setMobileOpen(value => !value)}>{mobileOpen ? "Đóng biểu mẫu" : "Thêm danh mục"}</button>
    </div>
    <form id="category-form" onSubmit={submit} className={`${mobileOpen || !form.id ? "grid" : "hidden"} mt-5 max-w-4xl gap-3 border-b border-border pb-5 md:grid md:grid-cols-3`}>
      <h2 className="font-display text-2xl md:col-span-3">{form.id ? "Chỉnh sửa danh mục" : "Thêm danh mục"}</h2>
      <LabelField label="Tên" error={categoryFieldErrors.name}><input required className={inputClass} value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></LabelField>
      <LabelField label="Slug" error={categoryFieldErrors.slug}><input required className={inputClass} value={form.slug} onChange={event => setForm({ ...form, slug: event.target.value })} /></LabelField>
      <LabelField label="Danh mục cha"><select className={inputClass} value={form.parent_id} onChange={event => setForm({ ...form, parent_id: event.target.value })}><option value="">Không có</option>{all.filter(item => String(item.id) !== form.id).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></LabelField>
      <LabelField label="Thứ tự"><input type="number" className={inputClass} value={form.sort_order} onChange={event => setForm({ ...form, sort_order: event.target.value })} /></LabelField>
      <LabelField label="Trạng thái"><select className={inputClass} value={String(form.is_active)} onChange={event => setForm({ ...form, is_active: event.target.value === "true" })}><option value="true">Đang hoạt động</option><option value="false">Đã vô hiệu hóa</option></select></LabelField>
      <div className="flex items-end gap-2"><button disabled={busy} className={primaryClass}>Lưu danh mục</button>{form.id && <button type="button" className={buttonClass} onClick={() => setForm({ id: "", parent_id: "", name: "", slug: "", sort_order: "0", is_active: true })}>Hủy sửa</button>}</div>
    </form>
    <div className="mt-4 min-h-64 divide-y divide-border" aria-busy={busy}>{busy ? <p role="status" className="py-12">Đang tải danh mục…</p> : rows.length ? rows.map(row => <article key={row.id} className="grid gap-2 py-4 md:grid-cols-[1fr_1fr_auto_auto_auto] md:items-center">
      <div><strong>{row.name}</strong><p className="text-sm text-muted-foreground">{row.slug}</p></div><span>Cha: {all.find(item => String(item.id) === String(row.parent_id))?.name ?? "Không có"}</span><span>Thứ tự {row.sort_order}</span><span>{row.is_active ? "Đang hoạt động" : "Đã vô hiệu hóa"}</span>
      <div className="flex gap-2"><button className={buttonClass} onClick={() => { setForm({ id: String(row.id), parent_id: row.parent_id ? String(row.parent_id) : "", name: row.name, slug: row.slug, sort_order: String(row.sort_order), is_active: row.is_active }); setMobileOpen(true); }}>Sửa</button>{row.is_active && <button disabled={busy} className={buttonClass} onClick={() => void deactivate(row)}>Vô hiệu hóa</button>}</div>
    </article>) : <p className="py-12">Không có danh mục phù hợp.</p>}</div>
    <Pagination meta={meta} change={page => { const next = new URLSearchParams(query); next.set("page", String(page)); setUrl("/admin/categories", next); }} />
  </AdminShell>;
}

type OrderFilters = { q: string; order_status: string; payment_status: string; from: string; to: string };
const emptyOrderFilters: OrderFilters = { q: "", order_status: "", payment_status: "", from: "", to: "" };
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
  const filters = <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
    <LabelField label="Trạng thái đơn"><select name="order_status" className={inputClass} value={draft.order_status} onChange={event => setDraft({ ...draft, order_status: event.target.value })}><option value="">Tất cả</option>{orderStatuses.map(status => <option key={status} value={status}>{orderStatusLabels[status]}</option>)}</select></LabelField>
    <LabelField label="Trạng thái thanh toán"><select name="payment_status" className={inputClass} value={draft.payment_status} onChange={event => setDraft({ ...draft, payment_status: event.target.value })}><option value="">Tất cả</option><option value="unpaid">{paymentStatusLabels.unpaid}</option><option value="paid">{paymentStatusLabels.paid}</option></select></LabelField>
    <LabelField label="Từ ngày"><input name="from" type="date" className={inputClass} value={draft.from} onChange={event => setDraft({ ...draft, from: event.target.value })} /></LabelField>
    <LabelField label="Đến ngày"><input name="to" type="date" className={inputClass} value={draft.to} onChange={event => setDraft({ ...draft, to: event.target.value })} /></LabelField>
  </div>;
  return <AdminShell current="orders"><header><p className="text-sm text-muted-foreground">Quản trị / Vận hành</p><h1 className="mt-2 font-display text-4xl">Đơn hàng</h1></header>
    <section aria-label="Bộ lọc đơn hàng" className="mt-6 border-y border-border py-4">
      <LabelField label="Tìm mã đơn, email hoặc số điện thoại"><input id="admin-order-search" name="q" type="search" autoComplete="off" className={inputClass} value={draft.q} onChange={event => setDraft({ ...draft, q: event.target.value })} /></LabelField>
      <div className="mt-3 flex flex-wrap items-center gap-3"><FilterDialog title="Lọc đơn hàng" open={open} onOpen={() => setOpen(true)} onClose={() => { setDraft(current => ({ ...values, q: current.q })); setOpen(false); }} reset={() => setDraft({ ...emptyOrderFilters, q: draft.q })} apply={() => apply()} count={count}>{filters}</FilterDialog>
        <div className="hidden min-w-0 flex-1 gap-3 md:grid md:grid-cols-[minmax(0,1fr)_auto] md:items-end">{filters}
        <button className={`${primaryClass} hidden md:inline-flex`} onClick={() => apply()}>Áp dụng bộ lọc</button>
        </div>
      </div>
    </section>
    {error && <p role="alert" className="mt-4">{error} <button className="min-h-11 underline" onClick={() => void load()}>Thử lại</button></p>}
    <div className="mt-4 min-h-72" aria-busy={busy}>
      {busy ? <p role="status" className="py-12">Đang tải đơn hàng…</p> : orders.length ? <>
        <div className="hidden lg:block">
          <table className="w-full border-y border-border text-left text-sm">
            <caption className="sr-only">Danh sách đơn hàng</caption>
            <thead className="border-b border-border text-muted-foreground"><tr>
              <th scope="col" className="py-3 pr-3 font-medium">Mã đơn / Ngày tạo</th>
              <th scope="col" className="px-3 py-3 font-medium">Tổng cộng</th>
              <th scope="col" className="px-3 py-3 font-medium">Trạng thái đơn</th>
              <th scope="col" className="px-3 py-3 font-medium">Thanh toán</th>
              <th scope="col" className="py-3 pl-3 font-medium">Thao tác</th>
            </tr></thead>
            <tbody className="divide-y divide-border">{orders.map(order => {
              const detailHref = `/admin/orders/${encodeURIComponent(order.id)}${window.location.search}`;
              return <tr key={order.id}>
                <th scope="row" className="py-4 pr-3 font-medium"><a className="underline" href={detailHref}>{order.order_code}</a><time className="mt-1 block text-sm font-normal text-muted-foreground" dateTime={order.created_at}>{new Date(order.created_at).toLocaleString("vi-VN")}</time></th>
                <td className="px-3 py-4 tabular-nums">{formatVnd(Number(order.total_amount))}</td>
                <td className="px-3 py-4">{orderStatusLabels[order.order_status] ?? "Đang cập nhật"}</td>
                <td className="px-3 py-4">{paymentStatusLabels[order.payment_status] ?? "Đang cập nhật"}</td>
                <td className="py-4 pl-3"><a className={buttonClass} href={detailHref}>Xem chi tiết</a></td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        <div className="divide-y divide-border lg:hidden">{orders.map(order => {
          const detailHref = `/admin/orders/${encodeURIComponent(order.id)}${window.location.search}`;
          return <article key={order.id} className="grid gap-2 py-5">
            <div><a className="font-medium underline" href={detailHref}>{order.order_code}</a><time className="mt-1 block text-sm text-muted-foreground" dateTime={order.created_at}>{new Date(order.created_at).toLocaleString("vi-VN")}</time></div>
            <p className="text-sm"><span className="text-muted-foreground">Đơn hàng:</span> {orderStatusLabels[order.order_status] ?? "Đang cập nhật"}</p>
            <p className="text-sm"><span className="text-muted-foreground">Thanh toán:</span> {paymentStatusLabels[order.payment_status] ?? "Đang cập nhật"}</p>
            <p className="text-sm"><span className="text-muted-foreground">Tổng cộng:</span> <span className="font-medium tabular-nums">{formatVnd(Number(order.total_amount))}</span></p>
            <a className={`${buttonClass} w-fit`} href={detailHref}>Xem chi tiết</a>
          </article>;
        })}</div>
      </> : <div className="py-12"><p>{count || values.q ? "Không có đơn hàng phù hợp với bộ lọc." : "Chưa có đơn hàng."}</p>{(count || values.q) && <button className="mt-3 min-h-11 underline" onClick={() => apply(emptyOrderFilters)}>Xóa bộ lọc</button>}</div>}
    </div>
    <Pagination meta={meta} change={page => { const next = new URLSearchParams(query); next.set("page", String(page)); setUrl("/admin/orders", next); }} />
  </AdminShell>;
}

export function AdminOrderDetailPage({ orderId }: { orderId: string }) {
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const load = useCallback(async () => {
    if (!/^[1-9]\d*$/.test(orderId)) { setError("Không tìm thấy đơn hàng."); setOrder(null); return false; }
    try { setOrder(await requestApi<OrderDetail>(`/admin/orders/${encodeURIComponent(orderId)}`)); setError(""); return true; }
    catch (cause) { setError(explain(cause)); return false; }
  }, [orderId]);
  useEffect(() => { void load(); }, [load]);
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
  if (error && !order) return <AdminShell current="orders"><h1 className="font-display text-3xl">Không tìm thấy đơn hàng</h1><p role="alert" className="mt-4">{error}</p><a className="mt-4 inline-flex min-h-11 items-center underline" href={`/admin/orders${window.location.search}`}>Quay lại danh sách</a></AdminShell>;
  if (!order) return <AdminShell current="orders"><p role="status">Đang tải đơn hàng…</p></AdminShell>;
  const next: Record<string, [string, string]> = { pending: ["preparing", "Xác nhận chuẩn bị"], preparing: ["shipping", "Bàn giao vận chuyển"], shipping: ["delivered", "Xác nhận đã giao"] };
  const delivery = next[order.order_status];
  const currentOrderStatus = orderStatusLabels[order.order_status] ?? "Đang cập nhật";
  const currentPaymentStatus = paymentStatusLabels[order.payment_status] ?? "Đang cập nhật";
  return <AdminShell current="orders"><a className="inline-flex min-h-11 items-center underline" href={`/admin/orders${window.location.search}`}>← Danh sách đơn hàng</a>
    <h1 ref={heading} tabIndex={-1} className="mt-4 font-display text-4xl">{order.order_code}</h1>
    <p className="mt-2">{currentOrderStatus} · {order.payment_method.toUpperCase()} · {currentPaymentStatus}</p>
    {error && <p role="alert" className="mt-4">{error}</p>}
    {success && <p role="status" className="mt-4">{success}</p>}
    <section className="mt-8 border-y border-border py-5"><h2 className="font-display text-2xl">Người nhận</h2><p className="mt-2">{order.recipient_name} · {order.recipient_phone}</p><p>{order.shipping_address}</p></section>
    {order.cancel_reason && <section className="mt-6"><h2 className="font-display text-xl">Lý do khách yêu cầu hủy</h2><p className="mt-2">{order.cancel_reason}</p></section>}
    <section className="mt-8"><h2 className="font-display text-2xl">Sản phẩm</h2>{order.items.map(item => <p className="border-b border-border py-3" key={item.id}>{item.product_name} · {item.variant_sku} · {item.color_name}/{item.size_name} × {item.quantity} — {formatVnd(Number(item.unit_price))}</p>)}
      <dl className="mt-4 grid max-w-md grid-cols-2 gap-x-6 gap-y-2"><dt>Tạm tính</dt><dd className="tabular-nums">{formatVnd(Number(order.subtotal_amount))}</dd><dt>Giảm giá</dt><dd className="tabular-nums">{formatVnd(Number(order.discount_amount))}</dd><dt>Phí giao hàng</dt><dd className="tabular-nums">{formatVnd(Number(order.shipping_fee))}</dd><dt className="font-semibold">Tổng cộng</dt><dd className="font-semibold tabular-nums">{formatVnd(Number(order.total_amount))}</dd></dl></section>
    <section className="mt-8"><h2 className="font-display text-2xl">Lịch sử trạng thái</h2>{order.status_history.map(event => <article className="border-b border-border py-3" key={event.id}><p>{event.from_status ? orderStatusLabels[event.from_status] ?? "Đang cập nhật" : "—"} → {orderStatusLabels[event.to_status] ?? "Đang cập nhật"}</p>{event.note && <p className="mt-1">{event.note}</p>}<p className="text-sm text-muted-foreground">{new Date(event.created_at).toLocaleString("vi-VN")}</p></article>)}</section>
    <section className="mt-8 grid max-w-2xl gap-3">
      {delivery && <button disabled={pending} className={`${primaryClass} w-fit`} onClick={() => void mutate(`/admin/orders/${encodeURIComponent(order.id)}/status`, { order_status: delivery[0] }, `Đã cập nhật trạng thái: ${orderStatusLabels[delivery[0]]}.`)}>{delivery[1]}</button>}
      {order.order_status === "cancel_requested" && <>
        <button disabled={pending} className={`${buttonClass} w-fit`} onClick={() => { if (window.confirm("Duyệt hủy và hoàn tồn đơn hàng?")) void mutate(`/admin/orders/${encodeURIComponent(order.id)}/status`, { order_status: "cancelled" }, "Đã duyệt yêu cầu hủy."); }}>Duyệt hủy</button>
        <LabelField label="Ghi chú từ chối (bắt buộc, tối đa 255 ký tự)" error={noteError}><textarea id="admin-cancellation-note" name="note" autoComplete="off" value={note} onChange={event => { setNote(event.target.value); setNoteError(""); }} className={`${inputClass} min-h-24 py-2`} /></LabelField>
        <button disabled={pending} className={`${buttonClass} w-fit`} onClick={() => {
          if (!note.trim() || [...note.trim()].length > 255) { setNoteError("Nhập ghi chú từ chối từ 1 đến 255 ký tự."); return; }
          void mutate(`/admin/orders/${encodeURIComponent(order.id)}/status`, { order_status: "pending", note }, "Đã từ chối yêu cầu hủy.");
        }}>Từ chối yêu cầu</button>
      </>}
      {order.order_status === "delivered" && order.payment_status === "unpaid" && <button disabled={pending} className={`${primaryClass} w-fit`} onClick={() => void mutate(`/admin/orders/${encodeURIComponent(order.id)}/payment-status`, { payment_status: "paid" }, "Đã ghi nhận đã thu COD.")}>Xác nhận đã thu COD</button>}
    </section>
  </AdminShell>;
}

export function AdminProductsPlaceholder({ title }: { title: string }) {
  return title === "Danh mục" ? <CategoryPage /> : <AdminProductsPage />;
}

export function AdminProductEditorRoute({ productId }: { productId?: string }) {
  return <ProductEditor id={productId} />;
}
