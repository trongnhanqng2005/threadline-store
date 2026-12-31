import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowUpRight,
  CircleCheck,
  CircleDashed,
  Clock3,
  RefreshCw,
  X,
  XCircle,
} from "lucide-react";
import { StorefrontLayout } from "@/components/layout/storefront-layout";
import { AccountLayout } from "@/features/account/components/account-layout";
import { cancelOrderPayment, checkOrderPayment, getOrderPayment, retryOrderPayment } from "@/features/cart/api";
import { ApiError } from "@/lib/api-client";
import { formatVnd } from "@/lib/formatters";
import type { OrderPayment } from "@/types/api";

const POLL_BASE_INTERVAL_MS = 3500;
const POLL_BACKOFF_MAX_MS = 10000;

const paymentLabels: Record<string, string> = {
  unpaid: "Chưa thanh toán",
  paid: "Đã thanh toán",
  pending: "Đang chờ thanh toán",
  failed: "Thanh toán chưa hoàn tất",
  cancelled: "Đã hủy thanh toán",
  expired: "Phiên thanh toán đã hết hạn",
};

function paymentError(error: unknown) {
  if (error instanceof ApiError && error.status === 404) return "Không tìm thấy đơn hàng hoặc bạn không có quyền xem.";
  if (error instanceof ApiError && error.status === 409) return "Trạng thái thanh toán đã thay đổi. Hãy tải lại thông tin đơn hàng.";
  if (error instanceof ApiError && error.status === 503) return "Chưa thể xác minh với cổng thanh toán. Đơn hàng vẫn giữ nguyên trạng thái; hãy thử kiểm tra lại.";
  return "Chưa thể tải thông tin thanh toán. Vui lòng thử lại.";
}

function countdown(expiresAt: string | null, now: number) {
  if (!expiresAt) return null;
  const seconds = Math.max(0, Math.floor((new Date(expiresAt).getTime() - now) / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function isPaymentTerminal(payment: OrderPayment | undefined): boolean {
  if (!payment) return false;
  if (payment.payment_status === "paid") return true;
  if (payment.order_status === "cancelled") return true;
  const latestStatus = payment.attempts[0]?.status ?? "";
  return ["paid", "cancelled", "expired", "failed"].includes(latestStatus);
}

function shouldAutoPoll(payment: OrderPayment | undefined): boolean {
  if (!payment) return false;
  const latest = payment.attempts[0];
  return payment.payment_status === "unpaid" && payment.order_status === "pending" && latest?.status === "pending";
}

function PaymentPageContent({ orderId }: { orderId: string }) {
  const queryClient = useQueryClient();
  const [now, setNow] = useState(Date.now());
  const [actionPending, setActionPending] = useState<"check" | "retry" | "cancel" | null>(null);
  const [actionError, setActionError] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const [pollFailures, setPollFailures] = useState(0);
  const [qrImage, setQrImage] = useState("");
  const isReturn = new URLSearchParams(window.location.search).get("source") === "payos";
  const returnCheckStarted = useRef<string | null>(null);
  const syncSeqRef = useRef(0);

  const paymentQuery = useQuery({
    queryKey: ["order-payment", orderId],
    queryFn: ({ signal }) => getOrderPayment(orderId, signal),
    retry: false,
    refetchOnWindowFocus: false,
  });

  const payment = paymentQuery.data;
  const attempt = payment?.attempts[0];
  const attemptStatus = attempt?.status ?? "";
  const isPaid = payment?.payment_status === "paid";
  const isCancelled = !isPaid && (attemptStatus === "cancelled" || payment?.order_status === "cancelled");
  const isExpired = !isPaid && !isCancelled && attemptStatus === "expired";
  const isFailed = !isPaid && !isCancelled && !isExpired && attemptStatus === "failed";
  const terminal = isPaymentTerminal(payment);
  const pollingEligible = shouldAutoPoll(payment);
  const lateSuccess = payment?.order_status === "cancelled" && payment.events.some((event) => event.event_status === "late_success");
  const timer = !terminal && pollingEligible ? countdown(attempt?.expires_at ?? null, now) : null;

  useEffect(() => {
    setPollFailures(0);
    syncSeqRef.current = 0;
    returnCheckStarted.current = null;
  }, [orderId]);

  useEffect(() => {
    if (!isReturn || !payment || returnCheckStarted.current === orderId) return;
    returnCheckStarted.current = orderId;
    const seq = ++syncSeqRef.current;
    let cancelled = false;
    void checkOrderPayment(orderId)
      .then((next) => {
        if (!cancelled && seq === syncSeqRef.current) {
          queryClient.setQueryData(["order-payment", orderId], next);
          setPollFailures(0);
        }
      })
      .catch(() => {
        if (!cancelled && seq === syncSeqRef.current) {
          setActionError("Chưa thể xác minh với cổng thanh toán. Trạng thái hiện tại vẫn là dữ liệu đã nhận từ máy chủ; hãy thử kiểm tra lại.");
        }
      });
    return () => { cancelled = true; };
  }, [isReturn, orderId, payment, queryClient]);

  // Safe background auto-polling: runs only while pending + unpaid + tab visible.
  // Transient network errors never flip the page into an error alert or clear known data.
  useEffect(() => {
    if (!pollingEligible) {
      setPollFailures(0);
      return;
    }

    let disposed = false;
    let timerId: number | null = null;
    let inFlight: AbortController | null = null;
    let consecutiveFailures = 0;

    const clearTimer = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    const abortInFlight = () => {
      if (inFlight) {
        inFlight.abort();
        inFlight = null;
      }
    };

    const nextDelay = () => {
      if (consecutiveFailures <= 0) return POLL_BASE_INTERVAL_MS;
      return Math.min(POLL_BACKOFF_MAX_MS, POLL_BASE_INTERVAL_MS * Math.pow(1.5, consecutiveFailures));
    };

    const schedule = (delayMs: number) => {
      clearTimer();
      if (disposed || document.visibilityState !== "visible") return;
      timerId = window.setTimeout(() => {
        void pollOnce();
      }, delayMs);
    };

    const pollOnce = async () => {
      if (disposed || document.visibilityState !== "visible") return;
      abortInFlight();
      const controller = new AbortController();
      inFlight = controller;
      const seq = ++syncSeqRef.current;

      try {
        const next = await getOrderPayment(orderId, controller.signal);
        if (disposed || controller.signal.aborted || seq !== syncSeqRef.current) return;
        consecutiveFailures = 0;
        setPollFailures(0);
        queryClient.setQueryData(["order-payment", orderId], next);
        if (!shouldAutoPoll(next)) return;
      } catch {
        if (disposed || controller.signal.aborted) return;
        consecutiveFailures += 1;
        setPollFailures(consecutiveFailures);
      } finally {
        if (inFlight === controller) inFlight = null;
      }

      if (!disposed && document.visibilityState === "visible") {
        schedule(nextDelay());
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void pollOnce();
      } else {
        clearTimer();
        abortInFlight();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    schedule(POLL_BASE_INTERVAL_MS);

    return () => {
      disposed = true;
      clearTimer();
      abortInFlight();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [orderId, pollingEligible, queryClient]);

  // Countdown tick runs only while payment is actively pending.
  useEffect(() => {
    if (!pollingEligible || terminal) return;
    setNow(Date.now());
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [pollingEligible, terminal]);

  useEffect(() => {
    let current = true;
    if (!attempt?.qr_code || terminal) {
      setQrImage("");
      return () => { current = false; };
    }
    void import("qrcode")
      .then(({ default: QRCode }) => QRCode.toDataURL(attempt.qr_code!, { errorCorrectionLevel: "M", margin: 1, width: 240 }))
      .then((dataUrl) => { if (current) setQrImage(dataUrl); })
      .catch(() => { if (current) setQrImage(""); });
    return () => { current = false; };
  }, [attempt?.qr_code, terminal]);

  async function runAction(kind: "check" | "retry" | "cancel") {
    if (actionPending) return;
    if (kind === "cancel" && !window.confirm("Hủy đơn hàng và phiên thanh toán này?")) return;
    setActionPending(kind);
    setActionError("");
    setActionNotice("");
    const seq = ++syncSeqRef.current;
    try {
      let next: OrderPayment;
      if (kind === "check") next = await checkOrderPayment(orderId);
      else if (kind === "retry") next = await retryOrderPayment(orderId);
      else next = await cancelOrderPayment(orderId);
      if (seq === syncSeqRef.current) {
        queryClient.setQueryData(["order-payment", orderId], next);
        setPollFailures(0);
      }
      setActionNotice(
        kind === "cancel"
          ? next.order_status === "cancelled"
            ? "Đã hủy đơn hàng và phiên thanh toán."
            : next.payment_status === "paid"
              ? "Thanh toán đã được xác nhận. Đơn hàng chưa bị hủy."
              : "Máy chủ chưa xác nhận hủy đơn hàng. Hãy kiểm tra trạng thái mới."
          : kind === "retry"
            ? "Đã cập nhật phiên thanh toán."
            : "Đã cập nhật trạng thái từ máy chủ.",
      );
    } catch (error) {
      if (kind === "cancel") {
        try {
          const latest = await getOrderPayment(orderId);
          queryClient.setQueryData(["order-payment", orderId], latest);
          if (latest.payment_status === "paid") {
            setActionNotice("Thanh toán đã được xác nhận trước khi hủy. Đơn hàng chưa bị hủy.");
          } else {
            setActionError(paymentError(error));
          }
        } catch {
          setActionError(paymentError(error));
        }
      } else {
        setActionError(paymentError(error));
      }
    } finally {
      setActionPending(null);
    }
  }

  const orderDetailHref = `/account/orders/${encodeURIComponent(orderId)}`;

  return (
    <StorefrontLayout editorial>
      <AccountLayout active="orders">
        <a
          href={orderDetailHref}
          className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground underline underline-offset-4 transition-colors duration-150 hover:text-foreground"
        >
          ← Chi tiết đơn hàng
        </a>

        {paymentQuery.isPending ? (
          <div role="status" className="mt-5 border border-border-subtle bg-card px-6 py-10 text-sm text-muted-foreground">
            Đang kiểm tra trạng thái thanh toán…
          </div>
        ) : null}

        {paymentQuery.isError && !payment ? (
          <div role="alert" className="mt-5 border border-destructive bg-card px-6 py-6">
            <p className="text-sm">{paymentError(paymentQuery.error)}</p>
            <button
              type="button"
              onClick={() => void paymentQuery.refetch()}
              className="mt-4 inline-flex min-h-11 items-center gap-2 border border-input bg-background px-4 text-sm font-medium transition-colors duration-150 hover:bg-secondary"
            >
              <RefreshCw size={16} strokeWidth={1.5} aria-hidden="true" />
              Thử lại
            </button>
          </div>
        ) : null}

        {payment ? (
          <article className="mt-4 min-w-0 space-y-6">
            <header className="border border-border-subtle bg-card p-5 sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                    Thanh toán PayOS
                  </p>
                  <h2 className="mt-1.5 break-words font-display text-2xl font-normal leading-tight sm:text-3xl">
                    Đơn hàng {payment.order_id}
                  </h2>
                </div>
                <p
                  aria-live="polite"
                  className={
                    isPaid
                      ? "inline-flex min-h-9 items-center gap-2 border border-[var(--editorial-focus)] bg-[var(--editorial-focus)] px-3 text-sm font-medium text-[#fffefa]"
                      : isCancelled || isExpired || isFailed
                        ? "inline-flex min-h-9 items-center gap-2 border border-destructive bg-card px-3 text-sm font-medium text-destructive"
                        : "inline-flex min-h-9 items-center gap-2 border border-dashed border-input bg-background px-3 text-sm font-medium text-foreground"
                  }
                >
                  {isPaid ? (
                    <CircleCheck size={16} strokeWidth={1.5} aria-hidden="true" />
                  ) : isCancelled || isExpired || isFailed ? (
                    <XCircle size={16} strokeWidth={1.5} aria-hidden="true" />
                  ) : (
                    <CircleDashed size={16} strokeWidth={1.5} aria-hidden="true" />
                  )}
                  {paymentLabels[payment.payment_status] ?? "Trạng thái đang được cập nhật"}
                </p>
              </div>

              {pollingEligible ? (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-4 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-2">
                    <Clock3 size={14} strokeWidth={1.5} aria-hidden="true" />
                    Tự động cập nhật trạng thái khi trang này đang mở
                  </span>
                  {pollFailures >= 2 ? (
                    <span>
                      Tạm gián đoạn tự động kiểm tra — dùng nút “Kiểm tra trạng thái” nếu bạn vừa chuyển khoản.
                    </span>
                  ) : null}
                </div>
              ) : null}
            </header>

            {actionError ? (
              <p role="alert" className="border border-destructive bg-card px-4 py-3 text-sm text-destructive">
                {actionError}
              </p>
            ) : null}
            {actionNotice ? (
              <p role="status" className="border border-border-subtle bg-secondary/70 px-4 py-3 text-sm">
                {actionNotice}
              </p>
            ) : null}
            {lateSuccess ? (
              <p role="status" className="border border-destructive bg-[color-mix(in_srgb,var(--destructive)_6%,var(--card))] px-5 py-4 text-sm leading-relaxed">
                PayOS đã xác nhận nhận tiền sau khi đơn bị hủy. Đơn vẫn giữ trạng thái đã hủy và chưa được mở lại; nhân viên sẽ đối soát giao dịch thủ công. Thanh toán chưa được ghi nhận vào trạng thái đơn.
              </p>
            ) : null}
            {payment.reconciliation?.status === "open" ? (
              <p role="status" className="border border-border-subtle bg-secondary/60 px-5 py-4 text-sm leading-relaxed">
                Khoản thanh toán đang chờ nhân viên đối soát. Trang này sẽ hiển thị trạng thái do máy chủ xác nhận; thông tin quay lại từ PayOS không tự xác nhận thanh toán.
              </p>
            ) : null}
            {payment.reconciliation?.status === "closed_unpaid" && payment.payment_status !== "paid" ? (
              <p role="status" className="border border-border-subtle bg-card px-5 py-4 text-sm leading-relaxed">
                Đối soát đã hoàn tất và máy chủ chưa ghi nhận khoản thanh toán này là đã thanh toán.
              </p>
            ) : null}
            {payment.reconciliation?.status === "late_paid" ? (
              <p role="status" className="border border-destructive bg-[color-mix(in_srgb,var(--destructive)_6%,var(--card))] px-5 py-4 text-sm leading-relaxed">
                PayOS báo đã nhận tiền sau khi mục đối soát được đóng. Đơn hàng chưa được mở lại; nhân viên sẽ theo dõi giao dịch. Trạng thái đơn và thanh toán vẫn do máy chủ quản lý.
              </p>
            ) : null}

            {/* Clear terminal state confirmation block */}
            {isPaid ? (
              <section
                data-slot="payment-confirmation"
                className="border border-[var(--editorial-focus)] bg-[color-mix(in_srgb,var(--editorial-focus)_8%,var(--card))] p-5 sm:p-7"
              >
                <div className="flex items-start gap-3">
                  <CircleCheck size={22} strokeWidth={1.5} aria-hidden="true" className="mt-0.5 shrink-0 text-[var(--editorial-focus)]" />
                  <div className="min-w-0">
                    <h3 className="font-display text-xl font-normal sm:text-2xl">Thanh toán đã được xác nhận</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      Thanh toán đã được xác nhận. Trạng thái giao hàng của đơn được cập nhật riêng.
                    </p>
                    <div className="mt-5 flex flex-wrap gap-2">
                      <a
                        href={orderDetailHref}
                        className="inline-flex min-h-11 items-center justify-center bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors duration-150 hover:bg-[var(--button-primary-hover-bg)]"
                      >
                        Xem chi tiết đơn hàng
                      </a>
                      <a
                        href="/account/orders"
                        className="inline-flex min-h-11 items-center justify-center border border-input bg-card px-5 text-sm font-medium transition-colors duration-150 hover:bg-secondary"
                      >
                        Đơn hàng của tôi
                      </a>
                    </div>
                  </div>
                </div>
              </section>
            ) : null}

            {isCancelled ? (
              <section
                data-slot="payment-confirmation"
                className="border border-border-subtle bg-secondary/50 p-5 sm:p-7"
              >
                <div className="flex items-start gap-3">
                  <XCircle size={22} strokeWidth={1.5} aria-hidden="true" className="mt-0.5 shrink-0 text-destructive" />
                  <div className="min-w-0">
                    <h3 className="font-display text-xl font-normal sm:text-2xl">Phiên thanh toán đã hủy</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      Đơn hàng và liên kết PayOS này đã dừng hiệu lực. Bạn có thể kiểm tra lại chi tiết đơn hoặc đặt một đơn hàng mới.
                    </p>
                    <div className="mt-5 flex flex-wrap gap-2">
                      <a
                        href={orderDetailHref}
                        className="inline-flex min-h-11 items-center justify-center border border-input bg-card px-5 text-sm font-medium transition-colors duration-150 hover:bg-secondary"
                      >
                        Xem chi tiết đơn hàng
                      </a>
                      <a
                        href="/products"
                        className="inline-flex min-h-11 items-center justify-center bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors duration-150 hover:bg-[var(--button-primary-hover-bg)]"
                      >
                        Tiếp tục xem sản phẩm
                      </a>
                    </div>
                  </div>
                </div>
              </section>
            ) : null}

            {isExpired ? (
              <section
                data-slot="payment-confirmation"
                className="border border-border-subtle bg-secondary/50 p-5 sm:p-7"
              >
                <div className="flex items-start gap-3">
                  <Clock3 size={22} strokeWidth={1.5} aria-hidden="true" className="mt-0.5 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <h3 className="font-display text-xl font-normal sm:text-2xl">Phiên thanh toán đã hết hạn</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      Thời hạn thanh toán đã kết thúc nên không thể tiếp tục quét mã hoặc mở lại liên kết này. Vui lòng tạo đơn hàng mới nếu bạn vẫn muốn mua sản phẩm.
                    </p>
                    <div className="mt-5 flex flex-wrap gap-2">
                      <a
                        href={orderDetailHref}
                        className="inline-flex min-h-11 items-center justify-center border border-input bg-card px-5 text-sm font-medium transition-colors duration-150 hover:bg-secondary"
                      >
                        Xem chi tiết đơn hàng
                      </a>
                      <a
                        href="/products"
                        className="inline-flex min-h-11 items-center justify-center bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors duration-150 hover:bg-[var(--button-primary-hover-bg)]"
                      >
                        Khám phá sản phẩm
                      </a>
                    </div>
                  </div>
                </div>
              </section>
            ) : null}

            {isFailed ? (
              <section
                data-slot="payment-confirmation"
                className="border border-destructive bg-[color-mix(in_srgb,var(--destructive)_5%,var(--card))] p-5 sm:p-7"
              >
                <div className="flex items-start gap-3">
                  <AlertCircle size={22} strokeWidth={1.5} aria-hidden="true" className="mt-0.5 shrink-0 text-destructive" />
                  <div className="min-w-0">
                    <h3 className="font-display text-xl font-normal sm:text-2xl">Thanh toán chưa hoàn tất</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      Phiên thanh toán vừa rồi chưa thành công. Nếu đơn hàng vẫn đang chờ xử lý, bạn có thể tạo lại liên kết thanh toán bên dưới.
                    </p>
                  </div>
                </div>
              </section>
            ) : null}

            {attempt ? (
              <section
                className={
                  !terminal && attempt.qr_code
                    ? "grid min-w-0 gap-6 md:grid-cols-[minmax(0,1fr)_18rem] md:items-start"
                    : "min-w-0"
                }
              >
                <div className="min-w-0 border border-border-subtle bg-card p-5 sm:p-7">
                  <h3 className="text-base font-semibold">Thông tin thanh toán</h3>
                  <dl className={`mt-4 grid gap-4 border-y border-border-subtle py-5 text-sm ${!terminal && pollingEligible ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
                    <div>
                      <dt className="text-xs uppercase tracking-[0.08em] text-muted-foreground">Số tiền</dt>
                      <dd className="mt-1.5 text-xl font-semibold tabular-nums">{formatVnd(Number(attempt.amount))}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-xs uppercase tracking-[0.08em] text-muted-foreground">Mã tham chiếu</dt>
                      <dd className="mt-1.5 break-all font-medium tabular-nums">{attempt.reference}</dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-[0.08em] text-muted-foreground">Phiên thanh toán</dt>
                      <dd className="mt-1.5 font-medium">{paymentLabels[attempt.status] ?? "Đang cập nhật"}</dd>
                    </div>
                    {!terminal && pollingEligible ? (
                      <div>
                        <dt className="text-xs uppercase tracking-[0.08em] text-muted-foreground">Thời gian còn lại</dt>
                        <dd className="mt-1.5 text-lg font-semibold tabular-nums">{timer ?? "Không có thời hạn"}</dd>
                      </div>
                    ) : null}
                  </dl>

                  {!terminal && timer === "00:00" && attempt.status === "pending" ? (
                    <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                      Đang chờ máy chủ xác nhận trạng thái hết hạn. Đơn hàng chưa được tự đổi trạng thái trên thiết bị này.
                    </p>
                  ) : null}

                  {!terminal && attempt.checkout_url ? (
                    <a
                      href={attempt.checkout_url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors duration-150 hover:bg-[var(--button-primary-hover-bg)] sm:w-auto"
                    >
                      Mở trang PayOS
                      <ArrowUpRight size={16} strokeWidth={1.5} aria-hidden="true" />
                    </a>
                  ) : null}

                  {(!terminal || (attempt.status === "failed" && payment.order_status === "pending")) ? (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {!terminal ? (
                        <button
                          type="button"
                          disabled={actionPending !== null}
                          onClick={() => void runAction("check")}
                          className="inline-flex min-h-11 items-center justify-center gap-2 border border-input bg-background px-4 text-sm font-medium transition-colors duration-150 hover:bg-secondary disabled:cursor-wait disabled:opacity-60"
                        >
                          <RefreshCw size={15} strokeWidth={1.5} aria-hidden="true" />
                          {actionPending === "check" ? "Đang kiểm tra…" : "Kiểm tra trạng thái"}
                        </button>
                      ) : null}
                      {attempt.status === "failed" && payment.order_status === "pending" ? (
                        <button
                          type="button"
                          disabled={actionPending !== null}
                          onClick={() => void runAction("retry")}
                          className="inline-flex min-h-11 items-center justify-center bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors duration-150 hover:bg-[var(--button-primary-hover-bg)] disabled:cursor-wait disabled:opacity-60"
                        >
                          {actionPending === "retry" ? "Đang tạo liên kết…" : "Tạo lại liên kết"}
                        </button>
                      ) : null}
                      {payment.order_status === "pending" && attempt.status === "pending" && payment.payment_status !== "paid" ? (
                        <button
                          type="button"
                          disabled={actionPending !== null}
                          onClick={() => void runAction("cancel")}
                          className="inline-flex min-h-11 items-center justify-center gap-2 border border-border-subtle bg-transparent px-4 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:border-destructive hover:text-destructive disabled:cursor-wait disabled:opacity-60"
                        >
                          <X size={15} strokeWidth={1.5} aria-hidden="true" />
                          {actionPending === "cancel" ? "Đang hủy…" : "Hủy đơn hàng"}
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {!terminal && attempt.qr_code ? (
                  <aside className="flex flex-col items-center border border-border-subtle bg-card p-6 text-center">
                    <h3 className="text-sm font-semibold">Quét mã QR để thanh toán</h3>
                    <div className="mt-4 border border-border-subtle bg-white p-2">
                      {qrImage ? (
                        <img
                          src={qrImage}
                          alt="Mã QR thanh toán PayOS"
                          width={240}
                          height={240}
                          className="size-56 max-w-full bg-white"
                        />
                      ) : (
                        <p role="status" className="grid size-56 place-items-center text-sm text-muted-foreground">
                          Đang tạo mã QR…
                        </p>
                      )}
                    </div>
                    <p className="mt-3 max-w-60 text-xs leading-relaxed text-muted-foreground">
                      Mã QR được tạo ngay trên thiết bị từ dữ liệu phiên thanh toán. Trang sẽ tự cập nhật sau khi hoàn tất.
                    </p>
                  </aside>
                ) : null}
              </section>
            ) : (
              <p className="border border-border-subtle bg-card px-6 py-6 text-sm">
                Đơn hàng chưa có phiên thanh toán. Hãy xem trạng thái đơn hoặc thử tải lại.
              </p>
            )}

            {payment.events.length ? (
              <section className="border border-border-subtle bg-card p-5 sm:p-7">
                <h3 className="font-display text-xl font-normal">Lịch sử thanh toán</h3>
                <ol className="mt-4 divide-y divide-border-subtle border-t border-border-subtle">
                  {payment.events.map((event) => (
                    <li key={String(event.id)} className="grid min-w-0 gap-1 py-3.5 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline sm:gap-4">
                      <div className="min-w-0">
                        <p className="font-medium">{event.event_type || event.event_status}</p>
                        {event.provider_transaction_id ? (
                          <p className="mt-0.5 break-all text-xs text-muted-foreground tabular-nums">
                            Mã giao dịch: {event.provider_transaction_id}
                          </p>
                        ) : null}
                      </div>
                      <time className="text-xs text-muted-foreground tabular-nums" dateTime={event.created_at}>
                        {new Date(event.created_at).toLocaleString("vi-VN")}
                      </time>
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}
          </article>
        ) : null}
      </AccountLayout>
    </StorefrontLayout>
  );
}

export function PaymentPage({ orderId }: { orderId: string }) {
  return <PaymentPageContent orderId={orderId} />;
}
