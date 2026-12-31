import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Banknote, QrCode, ShieldCheck } from "lucide-react";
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
  const cartItems = cartQuery.data?.items ?? [];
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
  const totalQuantity = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <StorefrontLayout editorial>
      <div className="py-8 sm:py-12">
        <header className="mb-8 border-b border-border-subtle pb-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <a href="/cart" className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline underline-offset-4 transition-colors duration-150 hover:text-foreground">
              ← Quay lại giỏ hàng
            </a>
            <ol aria-label="Các bước đặt hàng" className="flex items-center gap-3 text-xs text-muted-foreground">
              <li>1. Giỏ hàng</li>
              <li aria-hidden="true">/</li>
              <li className="font-semibold text-foreground" aria-current="step">2. Xác nhận &amp; thanh toán</li>
            </ol>
          </div>
          <p className="mt-4 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Thanh toán</p>
          <h1 className="mt-1.5 font-display text-3xl font-normal leading-tight sm:text-4xl">Xác nhận đơn hàng</h1>
        </header>

        {addressesQuery.isPending || cartQuery.isPending ? (
          <p role="status" className="border border-border-subtle bg-card px-6 py-10 text-sm text-muted-foreground">
            Đang tải thông tin thanh toán…
          </p>
        ) : null}

        {addressesQuery.isError || cartQuery.isError ? (
          <div role="alert" className="border border-destructive bg-card px-6 py-5 text-sm">
            <p className="text-destructive">Chưa tải được thông tin thanh toán. Vui lòng thử lại.</p>
            <button
              type="button"
              onClick={() => { void addressesQuery.refetch(); void cartQuery.refetch(); }}
              className="mt-4 inline-flex min-h-11 items-center border border-input bg-background px-4 font-medium transition-colors duration-150 hover:bg-secondary"
            >
              Tải lại
            </button>
          </div>
        ) : null}

        {!addressesQuery.isPending && !addressesQuery.isError && addresses.length === 0 ? (
          <section className="border border-border-subtle bg-card px-6 py-12 text-center sm:px-10">
            <h2 className="font-display text-2xl font-normal">Bạn chưa có địa chỉ nhận hàng</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">Thêm một địa chỉ nhận hàng để tính phí vận chuyển và hoàn tất đơn.</p>
            <a href="/account/addresses" className="mt-6 inline-flex min-h-11 items-center bg-primary px-6 text-sm font-medium text-primary-foreground transition-colors duration-150 hover:bg-[var(--button-primary-hover-bg)]">
              Quản lý địa chỉ
            </a>
          </section>
        ) : null}

        {!addressesQuery.isPending && addresses.length > 0 ? (
          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_23rem] xl:gap-12">
            <section className="min-w-0 space-y-6">
              {/* Step 1: Shipping address */}
              <fieldset className="border border-border-subtle bg-card p-5 sm:p-6">
                <legend className="sr-only">1. Địa chỉ nhận hàng</legend>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 aria-hidden="true" className="text-base font-semibold">1. Địa chỉ nhận hàng</h2>
                  <a href="/account/addresses" className="inline-flex min-h-11 items-center text-xs font-medium text-muted-foreground underline underline-offset-4 transition-colors duration-150 hover:text-foreground">
                    Quản lý địa chỉ
                  </a>
                </div>
                <div className="mt-3 grid gap-2.5">
                  {addresses.map((address) => {
                    const id = String(address.id);
                    const selected = addressId === id;
                    return (
                      <label
                        key={id}
                        className={`flex min-h-16 cursor-pointer items-start gap-3 border p-4 transition-colors duration-150 ${
                          selected
                            ? "border-primary border-l-[3px] border-l-primary bg-background"
                            : "border-border-subtle bg-card hover:border-input hover:bg-secondary/40"
                        }`}
                      >
                        <input
                          type="radio"
                          name="checkout-address"
                          value={id}
                          checked={selected}
                          onChange={() => setAddressId(id)}
                          className="mt-0.5 size-5 shrink-0 accent-[var(--primary)]"
                        />
                        <span className="min-w-0 flex-1 text-sm">
                          <span className="flex flex-wrap items-center gap-2 font-medium text-foreground">
                            <span>{address.recipient_name}</span>
                            <span aria-hidden="true" className="text-muted-foreground">·</span>
                            <span className="tabular-nums">{address.recipient_phone}</span>
                            {address.is_default ? (
                              <span className="border border-border-subtle bg-secondary px-2 py-0.5 text-[11px] font-medium text-foreground">
                                Mặc định
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-1 block break-words leading-relaxed text-muted-foreground">
                            {[address.street_address, address.ward, address.district, address.province].filter(Boolean).join(", ")}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              {/* Step 2: Payment method — calm, unmistakable choice */}
              <fieldset className="border border-border-subtle bg-card p-5 sm:p-6">
                <legend className="sr-only">2. Phương thức thanh toán</legend>
                <h2 aria-hidden="true" className="text-base font-semibold">2. Phương thức thanh toán</h2>
                <p className="mt-1.5 text-xs text-muted-foreground">Chọn một phương thức. Bạn chỉ bị trừ tiền sau khi tự xác nhận giao dịch trên cổng PayOS.</p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label
                    className={`flex min-h-24 cursor-pointer items-start gap-3 border p-4 transition-colors duration-150 ${
                      paymentMethod === "cod"
                        ? "border-primary border-l-[3px] border-l-primary bg-background"
                        : "border-border-subtle bg-card hover:border-input hover:bg-secondary/40"
                    }`}
                  >
                    <input
                      type="radio"
                      name="payment-method"
                      value="cod"
                      checked={paymentMethod === "cod"}
                      onChange={() => setPaymentMethod("cod")}
                      className="mt-0.5 size-5 shrink-0 accent-[var(--primary)]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                        <Banknote size={16} strokeWidth={1.5} aria-hidden="true" className="shrink-0 text-muted-foreground" />
                        <span>Thanh toán khi nhận hàng (COD)</span>
                      </span>
                      <span className="mt-1.5 block text-xs leading-relaxed text-muted-foreground">
                        Trả tiền mặt trực tiếp khi nhận và kiểm tra kiện hàng.
                      </span>
                    </span>
                  </label>

                  <label
                    className={`flex min-h-24 cursor-pointer items-start gap-3 border p-4 transition-colors duration-150 ${
                      paymentMethod === "payos"
                        ? "border-primary border-l-[3px] border-l-primary bg-background"
                        : "border-border-subtle bg-card hover:border-input hover:bg-secondary/40"
                    }`}
                  >
                    <input
                      type="radio"
                      name="payment-method"
                      value="payos"
                      checked={paymentMethod === "payos"}
                      onChange={() => setPaymentMethod("payos")}
                      className="mt-0.5 size-5 shrink-0 accent-[var(--primary)]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                        <QrCode size={16} strokeWidth={1.5} aria-hidden="true" className="shrink-0 text-muted-foreground" />
                        <span>Thanh toán trực tuyến qua PayOS</span>
                      </span>
                      <span className="mt-1.5 block text-xs leading-relaxed text-muted-foreground">
                        Quét mã QR hoặc mở trang PayOS. Trạng thái tự động cập nhật sau khi chuyển khoản.
                      </span>
                    </span>
                  </label>
                </div>
              </fieldset>

              {/* Step 3: Optional note */}
              <div className="border border-border-subtle bg-card p-5 sm:p-6">
                <div className="flex items-baseline justify-between gap-2">
                  <label htmlFor="customer-note" className="text-base font-semibold">
                    3. Ghi chú cho cửa hàng <span className="text-xs font-normal text-muted-foreground">(không bắt buộc)</span>
                  </label>
                  <span className="text-xs text-muted-foreground tabular-nums">{customerNote.length}/500</span>
                </div>
                <textarea
                  id="customer-note"
                  rows={3}
                  maxLength={500}
                  placeholder="Ví dụ: Giao trong giờ hành chính, gọi trước khi giao…"
                  value={customerNote}
                  onChange={(event) => setCustomerNote(event.target.value)}
                  className="mt-3 w-full border border-input bg-background px-3.5 py-3 text-base placeholder:text-muted-foreground/70 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
                />
              </div>
            </section>

            <aside className="border border-border-subtle bg-card p-5 sm:p-6 lg:sticky lg:top-24">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-base font-semibold">Tóm tắt đơn hàng</h2>
                {totalQuantity > 0 ? (
                  <span className="text-xs text-muted-foreground tabular-nums">{totalQuantity} sản phẩm</span>
                ) : null}
              </div>

              {cartItems.length > 0 ? (
                <ul className="mt-4 divide-y divide-border-subtle border-y border-border-subtle text-sm">
                  {cartItems.map((item) => (
                    <li key={String(item.variant_id)} className="flex items-start justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{item.product.name}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {item.variant.color_name} · {item.variant.size_name} × {item.quantity}
                        </p>
                      </div>
                      <span className="shrink-0 font-medium tabular-nums">
                        {formatVnd(Number(item.variant.price) * item.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}

              {previewLoading ? <p role="status" className="mt-5 text-sm text-muted-foreground">Đang cập nhật tổng tiền…</p> : null}
              {previewError ? <p role="alert" className="mt-5 text-sm text-destructive">{previewError}</p> : null}
              {preview ? (
                <dl className="mt-5 space-y-2.5 text-sm">
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Tạm tính</dt>
                    <dd className="tabular-nums">{formatVnd(Number(preview.subtotal_amount))}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Phí vận chuyển</dt>
                    <dd className="tabular-nums">{formatVnd(Number(preview.shipping_fee))}</dd>
                  </div>
                  {Number(preview.discount_amount) > 0 ? (
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">Giảm giá</dt>
                      <dd className="tabular-nums">-{formatVnd(Number(preview.discount_amount))}</dd>
                    </div>
                  ) : null}
                  <div className="flex justify-between gap-4 border-t border-border-subtle pt-4 text-base font-semibold">
                    <dt>Tổng cộng</dt>
                    <dd className="tabular-nums">{formatVnd(Number(preview.total_amount))}</dd>
                  </div>
                </dl>
              ) : null}

              <div className="mt-4 border-t border-border-subtle pt-3 text-xs text-muted-foreground">
                Hình thức đã chọn:{" "}
                <strong className="font-semibold text-foreground">
                  {paymentMethod === "payos" ? "PayOS (trực tuyến)" : "COD (khi nhận hàng)"}
                </strong>
              </div>

              {notice ? (
                <p
                  ref={quoteNoticeRef}
                  role="status"
                  tabIndex={-1}
                  className="mt-4 border border-input bg-secondary/70 px-3.5 py-3 text-sm leading-relaxed focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {notice}
                </p>
              ) : null}
              {submitError ? (
                <p role="alert" className="mt-4 border border-destructive bg-[color-mix(in_srgb,var(--destructive)_5%,var(--card))] px-3.5 py-3 text-sm text-destructive">
                  {submitError}
                </p>
              ) : null}

              <button
                type="button"
                disabled={!preview || isBusy || !cartItems.length}
                onClick={() => void submitOrder()}
                className="mt-5 inline-flex min-h-12 w-full items-center justify-center bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors duration-150 hover:bg-[var(--button-primary-hover-bg)] focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:bg-secondary disabled:text-muted-foreground"
              >
                {pending ? "Đang tạo đơn…" : paymentMethod === "payos" ? "Tiếp tục thanh toán" : "Đặt hàng"}
              </button>

              <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
                <ShieldCheck size={14} strokeWidth={1.5} aria-hidden="true" className="shrink-0" />
                Giá và tồn kho được xác nhận lại khi đặt hàng.
              </p>
            </aside>
          </div>
        ) : null}
      </div>
    </StorefrontLayout>
  );
}
