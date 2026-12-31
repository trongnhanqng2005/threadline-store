import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { StorefrontLayout } from "@/components/layout/storefront-layout";
import { listCheckoutAddresses, previewCheckout, createOrder, getCart } from "@/features/cart/api";
import { ApiError } from "@/lib/api-client";
import { formatVnd } from "@/lib/formatters";
import type { CheckoutPreview } from "@/types/api";

function checkoutError(error: unknown) {
  if (error instanceof ApiError && error.code === "OUT_OF_STOCK") return "Một sản phẩm đã hết hoặc không còn đủ số lượng. Hãy cập nhật giỏ hàng.";
  if (error instanceof ApiError && error.code === "ADDRESS_NOT_FOUND") return "Địa chỉ nhận hàng không còn khả dụng. Hãy chọn địa chỉ khác.";
  if (error instanceof ApiError && error.status === 503) return "Cổng thanh toán tạm thời chưa sẵn sàng. Vui lòng thử lại.";
  if (error instanceof ApiError && error.status >= 500) return "Cửa hàng đang gặp sự cố. Vui lòng thử lại.";
  return "Không thể hoàn tất thanh toán. Vui lòng kiểm tra giỏ hàng và thử lại.";
}

export function CheckoutPage() {
  const queryClient = useQueryClient();
  const addressesQuery = useQuery({
    queryKey: ["checkout-addresses"],
    queryFn: ({ signal }) => listCheckoutAddresses(signal),
    retry: false,
  });
  const cartQuery = useQuery({
    queryKey: ["customer-cart"],
    queryFn: ({ signal }) => getCart(signal),
    retry: false,
  });
  const addresses = addressesQuery.data?.data ?? [];
  const [addressId, setAddressId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"cod" | "payos">("cod");
  const [preview, setPreview] = useState<CheckoutPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [customerNote, setCustomerNote] = useState("");
  const quoteNoticeRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (!addressId && addresses.length) {
      const defaultAddress = addresses.find((address) => address.is_default) ?? addresses[0];
      setAddressId(String(defaultAddress.id));
    }
  }, [addresses, addressId]);

  useEffect(() => {
    if (!addressId) {
      setPreview(null);
      return;
    }
    const controller = new AbortController();
    setPreviewLoading(true);
    setPreviewError(null);
    setNotice(null);
    previewCheckout(addressId, controller.signal)
      .then(setPreview)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setPreview(null);
          setPreviewError(checkoutError(error));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setPreviewLoading(false);
      });
    return () => controller.abort();
  }, [addressId]);

  useEffect(() => {
    if (notice) quoteNoticeRef.current?.focus();
  }, [notice]);

  async function submitOrder() {
    if (!preview || !addressId || pending) return;
    setPending(true);
    setSubmitError(null);
    setNotice(null);
    try {
      const order = await createOrder({
        address_id: addressId,
        quote_token: preview.quote_token,
        payment_method: paymentMethod,
        ...(customerNote.trim() ? { customer_note: customerNote.trim() } : {}),
      });
      await queryClient.invalidateQueries({ queryKey: ["customer-cart"] });
      const destination = paymentMethod === "payos" && order.payment
        ? `/account/orders/${encodeURIComponent(String(order.id))}/payment`
        : `/account/orders/${encodeURIComponent(String(order.id))}`;
      window.location.assign(destination);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && error.code === "CHECKOUT_CHANGED") {
        setNotice("Giỏ hàng hoặc phí vận chuyển đã thay đổi. Hãy kiểm tra tổng tiền mới rồi xác nhận lại.");
        setPreview(null);
        setPreviewLoading(true);
        try {
          setPreview(await previewCheckout(addressId));
        } catch (refreshError) {
          setPreviewError(checkoutError(refreshError));
        } finally {
          setPreviewLoading(false);
        }
      } else {
        setSubmitError(checkoutError(error));
        if (error instanceof ApiError && error.code === "OUT_OF_STOCK") {
          await queryClient.invalidateQueries({ queryKey: ["customer-cart"] });
        }
      }
    } finally {
      setPending(false);
    }
  }

  const isBusy = previewLoading || pending;
  return (
    <StorefrontLayout editorial>
      <div className="transaction-editorial bg-background text-foreground py-9 sm:py-12">
        <header className="mb-8">
          <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">THANH TOÁN · BƯỚC CUỐI</p>
          <h1 className="mt-2 font-display text-3xl leading-tight sm:text-4xl">Xác nhận đơn hàng</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Kiểm tra địa chỉ, phương thức thanh toán và tổng tiền trước khi đặt hàng.</p>
          <a href="/cart" className="mt-3 inline-flex min-h-11 items-center text-sm underline underline-offset-4">← Quay lại giỏ hàng</a>
        </header>

        {addressesQuery.isPending || cartQuery.isPending ? <p role="status" className="py-8 text-sm text-muted-foreground">Đang tải thông tin thanh toán…</p> : null}
        {addressesQuery.isError || cartQuery.isError ? (
          <div role="alert" className="border border-destructive px-4 py-4 text-sm">
            <p>Chưa tải được thông tin thanh toán. Vui lòng thử lại.</p>
            <button type="button" onClick={() => { void addressesQuery.refetch(); void cartQuery.refetch(); }} className="mt-3 min-h-11 border border-input px-4">Tải lại</button>
          </div>
        ) : null}
        {!addressesQuery.isPending && !addressesQuery.isError && addresses.length === 0 ? (
          <section className="border-y border-border-subtle py-10">
            <h2 className="font-display text-2xl">Bạn chưa có địa chỉ nhận hàng</h2>
            <p className="mt-2 text-sm text-muted-foreground">Thêm địa chỉ để tiếp tục thanh toán.</p>
            <a href="/account/addresses" className="mt-5 inline-flex min-h-11 items-center bg-primary px-5 text-sm font-medium text-primary-foreground">Quản lý địa chỉ</a>
          </section>
        ) : null}
        {!addressesQuery.isPending && addresses.length > 0 ? (
          <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_21rem] xl:gap-16">
            <section className="min-w-0">
              <fieldset disabled={pending}>
                <legend className="font-display text-xl">Địa chỉ nhận hàng</legend>
                <div className="mt-4 grid gap-3">
                  {addresses.map((address) => {
                    const id = String(address.id);
                    return (
                      <label key={id} className={`flex min-h-16 cursor-pointer items-start gap-3 border p-4 transition-colors duration-150 ${addressId === id ? "border-foreground bg-card" : "border-border-subtle bg-transparent hover:border-foreground"}`}>
                        <input type="radio" name="checkout-address" value={id} checked={addressId === id} onChange={() => setAddressId(id)} className="mt-1 size-5 [accent-color:var(--editorial-ink)]" />
                        <span className="min-w-0 text-sm">
                          <span className="flex flex-wrap items-center gap-2 font-medium">{address.recipient_name} · {address.recipient_phone}{address.is_default ? <span className="font-normal text-muted-foreground">(Mặc định)</span> : null}</span>
                          <span className="mt-1 block break-words text-muted-foreground">{[address.street_address, address.ward, address.district, address.province].filter(Boolean).join(", ")}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              <a href="/account/addresses" className="mt-3 inline-flex min-h-11 items-center text-sm underline underline-offset-4">Quản lý địa chỉ</a>

              <fieldset disabled={pending} className="mt-8">
                <legend className="font-display text-xl">Phương thức thanh toán</legend>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className={`flex min-h-16 cursor-pointer items-center gap-3 border p-4 text-sm transition-colors duration-150 ${paymentMethod === "cod" ? "border-foreground bg-card" : "border-border-subtle hover:border-foreground"}`}>
                  <input type="radio" name="payment-method" value="cod" aria-label="Thanh toán khi nhận hàng (COD)" checked={paymentMethod === "cod"} onChange={() => setPaymentMethod("cod")} className="size-5 [accent-color:var(--editorial-ink)]" />
                  <span><span className="block font-medium">Thanh toán khi nhận hàng</span><span className="mt-1 block text-xs text-muted-foreground">COD · trả khi nhận</span></span>
                </label>
                <label className={`flex min-h-16 cursor-pointer items-center gap-3 border p-4 text-sm transition-colors duration-150 ${paymentMethod === "payos" ? "border-foreground bg-card" : "border-border-subtle hover:border-foreground"}`}>
                  <input type="radio" name="payment-method" value="payos" aria-label="Thanh toán trực tuyến qua PayOS" checked={paymentMethod === "payos"} onChange={() => setPaymentMethod("payos")} className="size-5 [accent-color:var(--editorial-ink)]" />
                  <span><span className="block font-medium">Thanh toán trực tuyến</span><span className="mt-1 block text-xs text-muted-foreground">Qua PayOS</span></span>
                </label>
                </div>
              </fieldset>

              <div className="mt-7">
                <label htmlFor="customer-note" className="text-sm font-medium">Ghi chú cho cửa hàng <span className="font-normal text-muted-foreground">(không bắt buộc)</span></label>
                <textarea id="customer-note" disabled={pending} rows={3} maxLength={500} value={customerNote} onChange={(event) => setCustomerNote(event.target.value)} className="mt-2 w-full border border-input bg-background px-3 py-3 text-base focus-visible:ring-2 focus-visible:ring-ring" />
              </div>
            </section>

            <aside className="border border-border-subtle bg-card p-5 sm:p-6 lg:sticky lg:top-24">
              <h2 className="font-display text-2xl">Đơn hàng của bạn</h2>
              {previewLoading ? <p role="status" className="mt-5 text-sm text-muted-foreground">Đang cập nhật tổng tiền…</p> : null}
              {previewError ? <p role="alert" className="mt-5 text-sm text-destructive">{previewError}</p> : null}
              {preview ? (
                <>
                  <ul className="mt-5 divide-y divide-border-subtle border-y border-border-subtle">
                    {preview.items.map((item) => {
                      const cartItem = cartQuery.data?.items.find((candidate) => String(candidate.variant_id) === String(item.variant_id));
                      return (
                        <li key={String(item.variant_id)} className="flex gap-3 py-3 text-sm">
                          {cartItem?.product.image_url ? <img src={cartItem.product.image_url} alt="" width={56} height={72} className="size-14 shrink-0 object-cover" /> : <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center border border-border-subtle text-xs text-muted-foreground">Ảnh</span>}
                          <div className="min-w-0 flex-1">
                            <p className="font-medium">{cartItem?.product.name ?? "Sản phẩm"}</p>
                            <p className="mt-1 text-xs text-muted-foreground">{cartItem ? `${cartItem.variant.color_name} · ${cartItem.variant.size_name} · SL ${item.quantity}` : `SL ${item.quantity}`}</p>
                          </div>
                          <p className="shrink-0 tabular-nums">{formatVnd(Number(item.line_total))}</p>
                        </li>
                      );
                    })}
                  </ul>
                  <dl className="mt-4 space-y-3 text-sm">
                    <div className="flex justify-between gap-4"><dt>Tạm tính</dt><dd className="tabular-nums">{formatVnd(Number(preview.subtotal_amount))}</dd></div>
                    <div className="flex justify-between gap-4"><dt>Phí vận chuyển</dt><dd className="tabular-nums">{formatVnd(Number(preview.shipping_fee))}</dd></div>
                    <div className="flex justify-between gap-4 border-t border-border-subtle pt-4 text-base font-semibold"><dt>Tổng cộng</dt><dd className="tabular-nums">{formatVnd(Number(preview.total_amount))}</dd></div>
                  </dl>
                </>
              ) : null}
              {notice ? <p ref={quoteNoticeRef} role="status" tabIndex={-1} className="mt-4 border border-input px-3 py-3 text-sm focus-visible:outline-2 focus-visible:outline-ring">{notice}</p> : null}
              {submitError ? <p role="alert" className="mt-4 text-sm text-destructive">{submitError}</p> : null}
              <button type="button" disabled={!preview || isBusy || !cartQuery.data?.items.length} onClick={() => void submitOrder()} className="mt-6 inline-flex min-h-12 w-full items-center justify-center bg-primary px-5 text-sm font-semibold text-primary-foreground transition-[transform,background-color,opacity] duration-200 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--color-ink-600)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:bg-secondary disabled:text-muted-foreground">
                {pending ? "Đang tạo đơn…" : paymentMethod === "payos" ? "Tiếp tục thanh toán" : "Đặt hàng"}
              </button>
              <p className="mt-3 text-center text-xs text-muted-foreground">Giá và tồn kho được xác nhận lại khi đặt hàng.</p>
            </aside>
          </div>
        ) : null}
      </div>
    </StorefrontLayout>
  );
}
