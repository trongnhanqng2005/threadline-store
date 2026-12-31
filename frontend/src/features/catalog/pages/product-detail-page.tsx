import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, ChevronRight } from "lucide-react";
import { StorefrontLayout } from "@/components/layout/storefront-layout";
import { getProductBySlug, getStorefrontSettings } from "@/features/catalog/api";
import { CatalogMessage } from "@/features/catalog/components/catalog-ui";
import { ApiError } from "@/lib/api-client";
import { formatVnd } from "@/lib/formatters";
import type { ProductVariant } from "@/types/api";
import { useAuth } from "@/features/auth/auth-context";
import { addCartItem } from "@/features/cart/api";
import { addGuestCartLine, observeCartPrice } from "@/features/cart/guest-cart";

function canPurchase(variant: ProductVariant) {
  return variant.is_active && variant.stock_quantity > 0;
}

function firstVariant(variants: ProductVariant[]) {
  return variants.find(canPurchase) || variants[0];
}

export function ProductDetailPage({ slug }: { slug: string }) {
  const auth = useAuth();
  const queryClient = useQueryClient();
  const productQuery = useQuery({
    queryKey: ["product", slug],
    queryFn: ({ signal }) => getProductBySlug(slug, signal),
    retry: false,
  });
  const settingsQuery = useQuery({
    queryKey: ["storefront-settings"],
    queryFn: ({ signal }) => getStorefrontSettings(signal),
    retry: false,
  });
  const product = productQuery.data;
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [activeImage, setActiveImage] = useState(0);
  const [adding, setAdding] = useState(false);
  const [addMessage, setAddMessage] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);

  if (productQuery.isPending) {
    return (
      <StorefrontLayout editorial>
        <div role="status" className="grid gap-8 pb-16 pt-10 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="aspect-[3/4] animate-pulse bg-secondary" />
          <div className="space-y-5 py-4">
            <div className="h-4 w-1/4 animate-pulse bg-secondary" />
            <div className="h-12 w-3/4 animate-pulse bg-secondary" />
            <div className="h-6 w-1/3 animate-pulse bg-secondary" />
            <p className="sr-only">Đang tải chi tiết sản phẩm.</p>
          </div>
        </div>
      </StorefrontLayout>
    );
  }

  if (productQuery.isError || !product) {
    const notFound = productQuery.error instanceof ApiError && (productQuery.error.status === 404 || productQuery.error.code === "NOT_FOUND");
    return (
      <StorefrontLayout editorial>
        <div className="py-12 sm:py-20">
          <a href="/products" className="mb-8 inline-flex min-h-11 items-center gap-2 text-sm font-medium underline underline-offset-4">
            <ArrowLeft aria-hidden="true" className="size-4" /> Quay lại danh sách
          </a>
          <CatalogMessage
            title={notFound ? "Không tìm thấy sản phẩm" : "Chưa tải được sản phẩm"}
            message={notFound ? "Sản phẩm này có thể đã được gỡ hoặc đường dẫn không còn chính xác." : "Không thể kết nối với catalog lúc này. Vui lòng thử lại."}
            onRetry={notFound ? undefined : () => void productQuery.refetch()}
            role={notFound ? "status" : "alert"}
          />
        </div>
      </StorefrontLayout>
    );
  }

  const productData = product;
  const initialVariant = firstVariant(productData.variants);
  const selectedVariant = productData.variants.find((variant) => String(variant.id) === selectedVariantId) || initialVariant;
  const selectedColorId = selectedVariant?.color.id;
  const colorVariants = productData.variants.filter((variant) => String(variant.color.id) === String(selectedColorId));
  const colors = productData.variants.reduce<ProductVariant["color"][]>((items, variant) => {
    if (!items.some((color) => String(color.id) === String(variant.color.id))) items.push(variant.color);
    return items;
  }, []);
  const colorImages = productData.images.filter((image) => image.color_id !== null && String(image.color_id) === String(selectedColorId));
  const sharedImages = productData.images.filter((image) => image.color_id === null);
  const gallery = colorImages.length ? [...colorImages, ...sharedImages] : sharedImages.length ? sharedImages : productData.images;
  const selectedImage = gallery[Math.min(activeImage, Math.max(gallery.length - 1, 0))];
  const sizes = colorVariants.reduce<ProductVariant[]>((items, variant) => {
    if (!items.some((item) => String(item.size.id) === String(variant.size.id))) items.push(variant);
    return items;
  }, []);
  const selectedCanPurchase = selectedVariant ? canPurchase(selectedVariant) : false;
  const staffAccount = auth.status === "authenticated" && ["staff", "admin"].includes(auth.user?.role_code ?? "");

  async function addSelectedVariant() {
    if (!selectedVariant || !selectedCanPurchase || staffAccount) return;
    setAdding(true);
    setAddMessage(null);
    setAddError(null);
    try {
      if (auth.status === "authenticated") {
        await addCartItem(String(selectedVariant.id), 1);
        observeCartPrice(String(selectedVariant.id), selectedVariant.price);
        void queryClient.invalidateQueries({ queryKey: ["customer-cart"] });
      } else {
        const stored = addGuestCartLine({
          variant_id: String(selectedVariant.id),
          product_slug: productData.slug,
          quantity: 1,
        });
        if (!stored) throw new Error("storage");
        observeCartPrice(String(selectedVariant.id), selectedVariant.price);
      }
      setAddMessage("Đã thêm sản phẩm vào giỏ hàng.");
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        setAddError("Tài khoản quản trị không dùng giỏ hàng khách hàng");
      } else if (error instanceof ApiError && error.status === 409) {
        setAddError("Tồn kho vừa thay đổi. Hãy kiểm tra biến thể rồi thử lại.");
      } else {
        setAddError("Chưa thể thêm sản phẩm. Vui lòng thử lại.");
      }
    } finally {
      setAdding(false);
    }
  }

  function chooseColor(colorId: string | number) {
    const variants = productData.variants.filter((variant) => String(variant.color.id) === String(colorId));
    const currentSizeVariant = variants.find((variant) => String(variant.size.id) === String(selectedVariant?.size.id));
    const nextVariant = currentSizeVariant || firstVariant(variants);
    if (nextVariant) setSelectedVariantId(String(nextVariant.id));
    setActiveImage(0);
  }

  return (
    <StorefrontLayout editorial>
      <div className="pb-14 pt-7 sm:pb-20 sm:pt-10">
        <nav aria-label="Đường dẫn trang" className="mb-6 flex flex-wrap items-center gap-2 text-sm text-muted-foreground sm:mb-8">
          <a href="/" className="hover:text-foreground">Trang chủ</a>
          <ChevronRight aria-hidden="true" className="size-4" />
          <a href="/products" className="hover:text-foreground">Sản phẩm</a>
          <ChevronRight aria-hidden="true" className="size-4" />
          <span className="max-w-[55vw] truncate text-foreground" aria-current="page">{product.name}</span>
        </nav>

        <div className="grid items-start gap-8 lg:grid-cols-[1.12fr_0.88fr] lg:gap-14 xl:gap-20">
          <section aria-label={"Ảnh " + productData.name} className={"grid gap-3 sm:gap-4 " + (gallery.length > 1 ? "sm:grid-cols-[76px_1fr]" : "grid-cols-1")}>
            {gallery.length > 1 ? (
              <div className="order-2 flex gap-3 overflow-x-auto sm:order-1 sm:flex-col sm:overflow-visible">
                {gallery.map((image, index) => (
                  <button
                    key={image.id}
                    type="button"
                    aria-label={"Xem ảnh " + (index + 1) + " của " + productData.name}
                    aria-pressed={activeImage === index}
                    onClick={() => setActiveImage(index)}
                    className={"size-[68px] shrink-0 overflow-hidden border bg-secondary transition-[border-color,opacity] sm:size-[76px] " + (activeImage === index ? "border-primary" : "border-border-subtle opacity-75 hover:opacity-100")}
                  >
                    <img src={image.image_url} alt="" className="size-full object-cover" width="76" height="101" />
                  </button>
                ))}
              </div>
            ) : null}
            <div className={"relative aspect-[3/4] overflow-hidden bg-secondary " + (gallery.length > 1 ? "order-1 sm:order-2" : "")}>
              {selectedImage ? (
                <img
                  src={selectedImage.image_url}
                  alt={productData.name + (selectedVariant ? ", màu " + selectedVariant.color.name : "")}
                  className="size-full object-cover"
                  width="900"
                  height="1200"
                  fetchPriority="high"
                />
              ) : (
                <div className="grid size-full place-items-center px-6 text-center text-muted-foreground">Hình ảnh đang được cập nhật</div>
              )}
            </div>
          </section>

          <section className="lg:sticky lg:top-24">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">THREADLINE · CHỌN LỌC</p>
            <h1 className="mt-3 font-display text-4xl leading-[1.04] tracking-tight sm:text-5xl">{productData.name}</h1>

            <div className="mt-7 border-y border-border-subtle py-5 sm:mt-8">
              <p aria-live="polite" className="font-sans text-2xl font-medium tabular-nums sm:text-3xl">{selectedVariant ? formatVnd(Number(selectedVariant.price)) : "Liên hệ cửa hàng"}</p>
              <p className="mt-2 text-sm text-muted-foreground">{selectedVariant ? "Màu " + selectedVariant.color.name + " · Kích cỡ " + selectedVariant.size.name : "Chưa có biến thể khả dụng"}</p>
            </div>

            <fieldset className="mt-6">
              <legend className="flex w-full items-center justify-between gap-3 text-sm font-semibold">
                <span>Màu sắc</span><span className="font-normal text-muted-foreground">{selectedVariant?.color.name}</span>
              </legend>
              <div className="mt-3 flex flex-wrap gap-2">
                {colors.map((color) => {
                  const selected = String(color.id) === String(selectedColorId);
                  return (
                    <button
                      key={color.id}
                      type="button"
                      aria-label={"Chọn màu " + color.name}
                      aria-pressed={selected}
                      onClick={() => chooseColor(color.id)}
                      className={"inline-flex min-h-11 items-center gap-2 border px-3 text-sm transition-colors hover:bg-secondary " + (selected ? "border-primary" : "border-border-subtle")}
                    >
                      <span className="size-5 rounded-full border border-foreground/20" style={{ backgroundColor: color.hex_code }} aria-hidden="true" />
                      <span>{color.name}</span>
                      {selected ? <Check aria-hidden="true" className="size-4 text-primary" /> : null}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="mt-6">
              <legend className="flex w-full items-center justify-between gap-3 text-sm font-semibold">
                <span>Kích cỡ</span><span className="font-normal text-muted-foreground">{selectedVariant ? selectedVariant.size.name : ""}</span>
              </legend>
              <div className="mt-3 flex flex-wrap gap-2">
                {sizes.map((variant) => {
                  const selected = String(variant.id) === String(selectedVariant?.id);
                  const available = canPurchase(variant);
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      aria-label={variant.size.name}
                      aria-pressed={selected}
                      aria-describedby={!available ? "size-status-" + variant.id : undefined}
                      disabled={!variant.is_active}
                      onClick={() => { setSelectedVariantId(String(variant.id)); setActiveImage(0); }}
                      className={"relative inline-flex min-h-11 min-w-[58px] flex-col items-center justify-center gap-0.5 border px-2 py-1 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 " + (selected ? "border-primary bg-primary text-primary-foreground" : "border-input hover:bg-secondary")}
                    >
                      <span className={!available ? "line-through decoration-1" : ""}>{variant.size.name}</span>
                      {!available ? (
                        <>
                          <span className="text-xs text-center font-normal leading-none">{variant.is_active ? "Hết hàng" : "Không khả dụng"}</span>
                          <span id={"size-status-" + variant.id} className="sr-only">{variant.is_active ? "Tạm hết hàng" : "Không khả dụng"}</span>
                        </>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <dl aria-live="polite" className="mt-7 grid grid-cols-2 gap-4 border-y border-border-subtle py-5 text-sm sm:mt-8">
              <div>
                <dt className="text-muted-foreground">SKU</dt>
                <dd className="mt-1 font-medium tabular-nums">{selectedVariant?.sku || "—"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Tồn kho</dt>
                <dd className="mt-1 font-medium">
                  {!selectedVariant ? "Chưa có biến thể" : !selectedVariant.is_active ? "Không khả dụng" : selectedVariant.stock_quantity > 0 ? "Đang còn hàng · " + selectedVariant.stock_quantity + " sản phẩm" : "Tạm hết hàng · " + selectedVariant.stock_quantity + " sản phẩm"}
                </dd>
              </div>
            </dl>

            <button type="button" aria-describedby={staffAccount ? "admin-cart-unavailable" : undefined} disabled={!selectedCanPurchase || adding || staffAccount} onClick={() => void addSelectedVariant()} className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-3 bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-[var(--color-ink-600)] disabled:cursor-not-allowed disabled:bg-secondary disabled:text-foreground">
              {adding ? "Đang thêm…" : !selectedVariant?.is_active ? "Không khả dụng" : selectedVariant.stock_quantity === 0 ? "Tạm hết hàng" : "Thêm vào giỏ hàng"}
              {selectedCanPurchase && !staffAccount ? <ArrowRight aria-hidden="true" className="size-4" /> : null}
            </button>
            {staffAccount ? <p id="admin-cart-unavailable" role="status" className="mt-3 text-center text-sm text-muted-foreground">Tài khoản quản trị không dùng giỏ hàng khách hàng</p> : null}
            {addMessage ? <p role="status" className="mt-3 text-center text-sm">{addMessage} <a href="/cart" className="font-medium underline underline-offset-4">Xem giỏ hàng</a></p> : null}
            {addError ? <p role="alert" className="mt-3 text-center text-sm text-destructive">{addError}</p> : null}
            {!selectedCanPurchase && !addError ? <p className="mt-3 text-center text-sm leading-relaxed text-muted-foreground">Biến thể này hiện chưa thể đặt mua.</p> : null}

            <div className="mt-8 space-y-6 border-t border-border-subtle pt-6 text-sm leading-relaxed">
              <section aria-labelledby="product-material-heading">
                <h2 id="product-material-heading" className="text-sm font-semibold">Chất liệu &amp; phom dáng</h2>
                <p className="mt-2 text-muted-foreground">{productData.description || "Thông tin chất liệu và phom dáng đang được cập nhật."}</p>
              </section>
              <section aria-labelledby="product-return-heading">
                <h2 id="product-return-heading" className="text-sm font-semibold">Đổi trả trong 7 ngày</h2>
                <p className="mt-2 text-muted-foreground">{settingsQuery.data?.return_policy || "Chi tiết đổi trả theo chính sách cửa hàng."}</p>
              </section>
              <a href="/products" className="inline-flex min-h-11 items-center gap-2 font-semibold text-foreground underline underline-offset-4 hover:text-primary">
                <ArrowLeft aria-hidden="true" className="size-4" /> Tiếp tục xem sản phẩm
              </a>
            </div>
          </section>
        </div>
      </div>
    </StorefrontLayout>
  );
}
