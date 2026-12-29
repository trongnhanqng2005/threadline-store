import { useState } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { StorefrontLayout } from "@/components/layout/storefront-layout";
import { useAuth } from "@/features/auth/auth-context";
import { useCartSync } from "@/features/cart/cart-context";
import { getCart, removeCartItem, updateCartItem } from "@/features/cart/api";
import {
  addGuestCartLine,
  forgetCartPrice,
  readCartPriceObservations,
  readGuestCart,
  removeGuestCartLine,
  updateGuestCartLine,
} from "@/features/cart/guest-cart";
import { getProductBySlug } from "@/features/catalog/api";
import { CatalogMessage } from "@/features/catalog/components/catalog-ui";
import { ApiError } from "@/lib/api-client";
import { formatVnd } from "@/lib/formatters";
import type { CartItem, ProductDetail } from "@/types/api";

function errorText(error: unknown) {
  if (error instanceof ApiError && error.code === "OUT_OF_STOCK") {
    return "Số lượng yêu cầu vượt quá tồn kho hiện tại.";
  }
  if (error instanceof ApiError && error.status >= 500) {
    return "Cửa hàng đang gặp sự cố. Vui lòng thử lại sau.";
  }
  return "Không thể cập nhật giỏ hàng. Hãy thử lại.";
}

function itemFromProduct(product: ProductDetail, variantId: string, quantity: number): CartItem | null {
  const variant = product.variants.find((item) => String(item.id) === variantId);
  if (!variant) return null;
  const image = product.images.find((item) => item.is_primary) ?? product.images[0];
  return {
    variant_id: variant.id,
    quantity,
    product: { id: product.id, name: product.name, slug: product.slug, image_url: image?.image_url ?? null },
    variant: {
      sku: variant.sku,
      color_name: variant.color.name,
      size_name: variant.size.name,
      price: variant.price,
      stock_quantity: variant.stock_quantity,
      is_active: variant.is_active,
    },
  };
}

export function CartPage() {
  const auth = useAuth();
  const sync = useCartSync();
  const queryClient = useQueryClient();
  const [guestLines, setGuestLines] = useState(readGuestCart);
  const priceObservations = readCartPriceObservations();
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [busyVariant, setBusyVariant] = useState<string | null>(null);
  const authenticated = auth.status === "authenticated";
  const cartQuery = useQuery({
    queryKey: ["customer-cart"],
    queryFn: ({ signal }) => getCart(signal),
    enabled: authenticated,
    retry: false,
  });
  const productQueries = useQueries({
    queries: guestLines.map((line) => ({
      queryKey: ["product", line.product_slug],
      queryFn: ({ signal }: { signal: AbortSignal }) => getProductBySlug(line.product_slug, signal),
      retry: false,
    })),
  });

  const guestItems = guestLines.map((line, index) => {
    const product = productQueries[index]?.data;
    if (product) return itemFromProduct(product, line.variant_id, line.quantity);
    if (!productQueries[index]?.isError) return null;
    return {
      variant_id: line.variant_id,
      quantity: line.quantity,
      product: { id: line.variant_id, name: "Sản phẩm không còn khả dụng", slug: line.product_slug, image_url: null },
      variant: { sku: "—", color_name: "Không rõ màu", size_name: "Không rõ cỡ", price: "0.00", stock_quantity: 0, is_active: false },
    } satisfies CartItem;
  });
  const items = authenticated ? (cartQuery.data?.items ?? []) : guestItems.filter((item): item is CartItem => item !== null);
  const loading = authenticated
    ? cartQuery.isPending || (sync.syncState === "syncing" && guestLines.length > 0)
    : productQueries.some((query) => query.isPending);
  const total = items.reduce((sum, item) => sum + Number(item.variant.price) * item.quantity, 0);
  const hasUnavailable = items.some((item) =>
    item.variant.is_active === false || item.variant.stock_quantity < item.quantity,
  );
  const guestSyncItems = sync.syncState === "conflict"
    ? guestItems.filter((item): item is CartItem => item !== null)
    : [];

  function refreshGuest() {
    setGuestLines(readGuestCart());
  }

  async function changeQuantity(item: CartItem, quantity: number) {
    const variantId = String(item.variant_id);
    setBusyVariant(variantId);
    setMutationError(null);
    try {
      if (authenticated) {
        if (!item.id) return;
        await updateCartItem(String(item.id), quantity);
        await queryClient.invalidateQueries({ queryKey: ["customer-cart"] });
      } else if (!updateGuestCartLine(variantId, quantity)) {
        setMutationError("Không thể lưu thay đổi trên thiết bị này. Giỏ hàng hiện tại vẫn được giữ.");
        return;
      } else {
        refreshGuest();
      }
    } catch (error) {
      setMutationError(errorText(error));
    } finally {
      setBusyVariant(null);
    }
  }

  async function removeItem(item: CartItem) {
    const variantId = String(item.variant_id);
    setBusyVariant(variantId);
    setMutationError(null);
    try {
      if (authenticated) {
        if (item.id) await removeCartItem(String(item.id));
        await queryClient.invalidateQueries({ queryKey: ["customer-cart"] });
      } else {
        removeGuestCartLine(variantId);
        refreshGuest();
      }
      forgetCartPrice(variantId);
    } catch (error) {
      setMutationError(errorText(error));
    } finally {
      setBusyVariant(null);
    }
  }

  function editGuestLine(item: CartItem, quantity?: number) {
    const variantId = String(item.variant_id);
    const stored = quantity === undefined
      ? removeGuestCartLine(variantId)
      : updateGuestCartLine(variantId, quantity);
    if (!stored) {
      setMutationError("Không thể lưu thay đổi trên thiết bị này. Giỏ khách vẫn được giữ.");
      return;
    }
    if (quantity === undefined) forgetCartPrice(variantId);
    setMutationError(null);
    refreshGuest();
  }

  return (
    <StorefrontLayout>
      <div className="py-9 sm:py-12">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">THREADLINE</p>
            <h1 className="mt-2 font-display text-3xl leading-tight sm:text-4xl">Giỏ hàng</h1>
          </div>
          <a href="/products" className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">Tiếp tục xem sản phẩm</a>
        </header>

        {sync.syncMessage ? (
          <div role="alert" className="mb-6 border border-destructive px-4 py-4">
            <p className="text-sm">{sync.syncMessage}</p>
            {sync.syncState !== "syncing" ? (
              <button type="button" onClick={() => void sync.retrySync()} className="mt-3 inline-flex min-h-11 items-center border border-input px-4 text-sm font-medium hover:bg-secondary">
                Thử đồng bộ lại
              </button>
            ) : null}
          </div>
        ) : null}
        {sync.syncState === "conflict" && guestSyncItems.length > 0 ? (
          <section aria-labelledby="guest-sync-heading" className="mb-8 border-y border-border-subtle py-5">
            <h2 id="guest-sync-heading" className="font-display text-xl">Sản phẩm cần xử lý trong giỏ khách</h2>
            <p className="mt-2 text-sm text-muted-foreground">Giỏ đã lưu trên tài khoản không bị thay đổi. Điều chỉnh hoặc xóa các dòng này, sau đó chọn đồng bộ lại.</p>
            <ul className="mt-4 divide-y divide-border-subtle">
              {guestSyncItems.map((item) => {
                const id = String(item.variant_id);
                return (
                  <li key={id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                    <div className="min-w-0">
                      <p className="font-medium">{item.product.name} · {item.variant.color_name} · {item.variant.size_name}</p>
                      <p className="mt-1 text-sm text-destructive">{sync.conflicts[id] ?? "Hãy giảm số lượng hoặc xóa dòng này."}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label htmlFor={`guest-sync-quantity-${id}`} className="text-sm">Số lượng</label>
                      <input
                        id={`guest-sync-quantity-${id}`}
                        type="number"
                        min="1"
                        max={Math.max(1, item.variant.stock_quantity)}
                        defaultValue={item.quantity}
                        onBlur={(event) => {
                          const quantity = Number(event.currentTarget.value);
                          if (Number.isSafeInteger(quantity) && quantity > 0 && quantity !== item.quantity) editGuestLine(item, quantity);
                        }}
                        className="min-h-11 w-20 border border-input bg-background px-2 text-center"
                      />
                      <button type="button" onClick={() => editGuestLine(item)} className="min-h-11 px-2 text-sm underline underline-offset-4">Xóa</button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <button type="button" onClick={() => void sync.retrySync()} className="mt-4 inline-flex min-h-11 items-center bg-primary px-5 text-sm font-medium text-primary-foreground">
              Đồng bộ lại giỏ khách
            </button>
          </section>
        ) : null}
        {mutationError ? <p role="alert" className="mb-5 border border-destructive px-4 py-3 text-sm">{mutationError}</p> : null}
        {loading ? <p role="status" className="py-10 text-sm text-muted-foreground">Đang tải giỏ hàng…</p> : null}
        {authenticated && cartQuery.isError ? (
          <CatalogMessage title="Chưa tải được giỏ hàng" message="Giỏ hàng vẫn được giữ trên cửa hàng. Hãy thử tải lại." onRetry={() => void cartQuery.refetch()} role="alert" />
        ) : null}
        {!loading && !cartQuery.isError && items.length === 0 ? (
          <div role="status" className="border-y border-border-subtle py-12 text-center">
            <h2 className="font-display text-2xl">Giỏ hàng đang trống</h2>
            <p className="mt-3 text-sm text-muted-foreground">Chọn sản phẩm và kích cỡ để bắt đầu.</p>
            <a href="/products" className="mt-5 inline-flex min-h-11 items-center bg-primary px-5 text-sm font-medium text-primary-foreground">Khám phá sản phẩm</a>
          </div>
        ) : null}

        {!loading && items.length > 0 ? (
          <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] xl:gap-16">
            <ul className="divide-y divide-border-subtle border-y border-border-subtle">
              {items.map((item) => {
                  const id = String(item.variant_id);
                  const unavailable = item.variant.is_active === false || item.variant.stock_quantity < item.quantity;
                  const observedPrice = priceObservations[id];
                  const priceChanged = observedPrice !== undefined
                    && Number(observedPrice) !== Number(item.variant.price);
                  return (
                  <li key={id} className="grid grid-cols-[5rem_minmax(0,1fr)] gap-4 py-5 sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-6">
                    <div className="aspect-[3/4] bg-secondary">
                      {item.product.image_url ? <img src={item.product.image_url} alt="" className="size-full object-cover" width="112" height="149" /> : null}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <a href={item.product.slug ? `/products/${encodeURIComponent(item.product.slug)}` : "/products"} className="font-medium underline-offset-4 hover:underline">{item.product.name}</a>
                          <p className="mt-1 text-sm text-muted-foreground">{item.variant.color_name} · {item.variant.size_name}</p>
                          <p className="mt-1 text-xs text-muted-foreground">SKU {item.variant.sku}</p>
                        </div>
                         <div className="text-right">
                           <p className="font-medium tabular-nums">{formatVnd(Number(item.variant.price))}</p>
                           {priceChanged ? <p className="mt-1 text-xs text-muted-foreground">Giá đã thay đổi · Giá hiện tại được áp dụng</p> : null}
                         </div>
                      </div>
                      {unavailable ? <p role="alert" className="mt-3 text-sm text-destructive">{item.variant.is_active === false ? "Biến thể không còn khả dụng." : `Chỉ còn ${item.variant.stock_quantity} sản phẩm.`}</p> : null}
                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <label htmlFor={`quantity-${id}`} className="text-sm">Số lượng</label>
                        <input
                          key={`${id}-${item.quantity}`}
                          id={`quantity-${id}`}
                          aria-label={`Số lượng ${item.product.name} ${item.variant.size_name}`}
                          type="number"
                          min="1"
                          max={Math.max(item.variant.stock_quantity, item.quantity)}
                          defaultValue={item.quantity}
                          disabled={busyVariant === id}
                          onBlur={(event) => {
                            const value = Number(event.target.value);
                            if (Number.isSafeInteger(value) && value > 0 && value !== item.quantity) {
                              void changeQuantity(item, value);
                            } else {
                              event.currentTarget.value = String(item.quantity);
                            }
                          }}
                          className="min-h-11 w-20 border border-input bg-background px-2 text-center tabular-nums"
                        />
                        <button type="button" disabled={busyVariant === id} onClick={() => void removeItem(item)} className="ml-auto inline-flex min-h-11 items-center px-2 text-sm underline underline-offset-4 disabled:opacity-60">
                          {busyVariant === id ? "Đang cập nhật…" : "Xóa"}
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
            <aside className="border-y border-border-subtle py-5 lg:sticky lg:top-24">
              <h2 className="text-lg font-semibold">Tóm tắt đơn hàng</h2>
              <div className="mt-5 flex justify-between gap-4 text-sm">
                <span>Tạm tính</span><span className="font-medium tabular-nums">{formatVnd(total)}</span>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">Phí vận chuyển được xác nhận ở bước thanh toán.</p>
              <a
                href="/checkout"
                aria-disabled={hasUnavailable || (authenticated && sync.syncState !== "idle")}
                onClick={(event) => {
                  if (hasUnavailable || (authenticated && sync.syncState !== "idle")) event.preventDefault();
                }}
                className={`mt-6 inline-flex min-h-12 w-full items-center justify-center px-5 text-sm font-semibold ${hasUnavailable || (authenticated && sync.syncState !== "idle") ? "cursor-not-allowed bg-secondary text-muted-foreground" : "bg-primary text-primary-foreground hover:bg-[var(--color-ink-600)]"}`}
              >
                Tiến hành thanh toán
              </a>
              {hasUnavailable ? <p className="mt-3 text-sm text-destructive">Điều chỉnh hoặc xóa sản phẩm chưa đủ hàng để tiếp tục.</p> : null}
            </aside>
          </div>
        ) : null}
      </div>
    </StorefrontLayout>
  );
}
