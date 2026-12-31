import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, CircleCheck, Clock3, RefreshCw, X } from "lucide-react";
import { StorefrontLayout } from "@/components/layout/storefront-layout";
import { cancelOrderPayment, checkOrderPayment, getOrderPayment, retryOrderPayment } from "@/features/cart/api";
import { ApiError } from "@/lib/api-client";
import { formatVnd } from "@/lib/formatters";
import type { OrderPayment } from "@/types/api";

const paymentLabels: Record<string, string> = {
  unpaid: "Chưa thanh toán",
  paid: "Đã thanh toán",
  pending: "Đang chờ thanh toán",
  failed: "Thanh toán chưa hoàn tất",
  cancelled: "Đã hủy thanh toán",
  expired: "Phiên thanh toán đã hết hạn",
};

const orderStatusLabels: Record<string, string> = {
  pending: "Chờ xác nhận",
  preparing: "Đang chuẩn bị",
  cancel_requested: "Đang chờ xác nhận hủy",
  shipping: "Đang giao hàng",
  delivered: "Đã giao",
  cancelled: "Đã hủy",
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
  if (seconds === 0) return "Đang xác minh";
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function canRefreshPayment(payment: OrderPayment | undefined) {
  if (!payment) return true;
  return payment.order_status !== "cancelled"
    && payment.payment_status === "unpaid"
    && payment.attempts[0]?.status === "pending";
}

const stateClasses = {
  success: "text-[var(--editorial-state-success)] bg-[var(--editorial-state-success-surface)]",
  pending: "text-[var(--editorial-state-pending)] bg-[var(--editorial-state-pending-surface)]",
  danger: "text-[var(--editorial-state-danger)] bg-[var(--editorial-state-danger-surface)]",
};

function PaymentPageContent({ orderId }: { orderId: string }) {
  const queryClient = useQueryClient();
  const [now, setNow] = useState(Date.now());
  const [actionPending, setActionPending] = useState<"check" | "retry" | "cancel" | null>(null);
  const [actionError, setActionError] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const [qrImage, setQrImage] = useState("");
  const actionPendingRef = useRef(false);
  const isReturn = new URLSearchParams(window.location.search).get("source") === "payos";
  const returnCheckStarted = useRef<string | null>(null);
  const paymentQuery = useQuery({
    queryKey: ["order-payment", orderId],
    queryFn: ({ signal }) => getOrderPayment(orderId, signal),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: (query) => {
      const payment = query.state.data;
      const current = payment?.attempts[0];
      return document.visibilityState === "visible" && !actionPendingRef.current && canRefreshPayment(payment) && current?.status === "pending" ? 8000 : false;
    },
  });
  const payment = paymentQuery.data;
  const attempt = payment?.attempts[0];
  const lateSuccess = payment?.order_status === "cancelled" && payment.payment_status !== "paid" && payment.events.some((event) => event.event_status === "late_success");
  const terminal = payment?.payment_status === "paid" || payment?.order_status === "cancelled" || ["cancelled", "expired", "failed"].includes(attempt?.status ?? "");
  const timer = attempt?.status === "pending" && payment?.order_status !== "cancelled" && payment?.payment_status === "unpaid"
    ? countdown(attempt.expires_at, now)
    : null;
  const stateTone = payment?.payment_status === "paid"
    ? "success"
    : payment?.reconciliation?.status === "open" || (attempt?.status === "pending" && payment?.order_status === "pending")
      ? "pending"
      : "danger";
  const hasQr = !terminal && Boolean(attempt?.qr_code);

  useEffect(() => {
    if (!isReturn || !payment || returnCheckStarted.current === orderId) return;
    returnCheckStarted.current = orderId;
    void runAction("check");
  }, [isReturn, orderId, payment]);

  useEffect(() => {
    function onVisibilityChange() {
      if (document.visibilityState === "hidden") {
        void queryClient.cancelQueries({ queryKey: ["order-payment", orderId], exact: true });
      } else if (!actionPendingRef.current && canRefreshPayment(queryClient.getQueryData<OrderPayment>(["order-payment", orderId]))) {
        void paymentQuery.refetch({ cancelRefetch: false });
      }
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [orderId, paymentQuery.refetch, queryClient]);

  useEffect(() => {
    if (!attempt || terminal || attempt.status !== "pending" || payment?.payment_status !== "unpaid") return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [attempt, payment?.payment_status, terminal]);

  useEffect(() => {
    let current = true;
    if (!attempt?.qr_code || terminal) {
      setQrImage("");
      return () => { current = false; };
    }
    void import("qrcode").then(({ default: QRCode }) => QRCode.toDataURL(attempt.qr_code!, { errorCorrectionLevel: "M", margin: 1, width: 240 }))
      .then((dataUrl) => { if (current) setQrImage(dataUrl); })
      .catch(() => { if (current) setQrImage(""); });
    return () => { current = false; };
  }, [attempt?.qr_code, terminal]);

  async function runAction(kind: "check" | "retry" | "cancel") {
    if (actionPendingRef.current) return;
    if (kind === "cancel" && !window.confirm("Hủy đơn hàng và phiên thanh toán này?")) return;
    actionPendingRef.current = true;
    setActionPending(kind);
    setActionError("");
    setActionNotice("");
    await queryClient.cancelQueries({ queryKey: ["order-payment", orderId], exact: true });
    try {
      let next: OrderPayment;
      if (kind === "check") next = await checkOrderPayment(orderId);
      else if (kind === "retry") next = await retryOrderPayment(orderId);
      else next = await cancelOrderPayment(orderId);
      queryClient.setQueryData(["order-payment", orderId], next);
      setActionNotice(kind === "cancel"
        ? next.order_status === "cancelled" ? "Đã hủy đơn hàng và phiên thanh toán." : next.payment_status === "paid" ? "Thanh toán đã được xác nhận. Đơn hàng chưa bị hủy." : "Máy chủ chưa xác nhận hủy đơn hàng. Hãy kiểm tra trạng thái mới."
        : kind === "retry" ? "Đã cập nhật phiên thanh toán." : "Đã cập nhật trạng thái từ máy chủ.");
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
      actionPendingRef.current = false;
      setActionPending(null);
    }
  }

  return (
    <StorefrontLayout editorial>
      <div className="transaction-editorial bg-background text-foreground py-8 sm:py-12">
        <a href={`/account/orders/${encodeURIComponent(orderId)}`} className="inline-flex min-h-11 items-center gap-2 text-sm underline underline-offset-4">← Chi tiết đơn hàng</a>
        {paymentQuery.isPending ? <p role="status" className="py-8 text-sm text-muted-foreground">Đang kiểm tra trạng thái thanh toán…</p> : null}
        {paymentQuery.isError ? <div role="alert" className="mt-5 border-y border-border-subtle py-6"><p>{paymentError(paymentQuery.error)}</p><button type="button" onClick={() => void paymentQuery.refetch()} className="mt-3 inline-flex min-h-11 items-center gap-2 border border-input px-4 text-sm"><RefreshCw size={16} strokeWidth={1.5} aria-hidden="true" />Thử lại</button></div> : null}
        {payment ? (
          <article className="mt-4 min-w-0">
            <header className="border-b border-border-subtle pb-5 sm:pb-6">
              <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">THANH TOÁN PAYOS</p>
              <h1 className="mt-2 break-words font-display text-3xl leading-tight sm:text-4xl">Thanh toán đơn hàng {payment.order_id}</h1>
              <p className={`mt-4 inline-flex min-h-9 items-center gap-2 border px-3 text-sm font-medium ${stateClasses[stateTone]}`} aria-live="polite">
                {payment.payment_status === "paid" ? <CircleCheck size={18} strokeWidth={1.5} aria-hidden="true" /> : <Clock3 size={18} strokeWidth={1.5} aria-hidden="true" />}
                {paymentLabels[payment.payment_status] ?? "Trạng thái đang được cập nhật"}
              </p>
            </header>

            <div className="mt-6 grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(17rem,.7fr)] lg:gap-8">
              <section className="min-w-0 border border-border-subtle bg-card p-5 sm:p-7">
                {actionError ? <p role="alert" className="mb-5 border border-destructive px-4 py-3 text-sm">{actionError}</p> : null}
                {actionNotice ? <p role="status" className="mb-5 border-y border-border-subtle py-3 text-sm">{actionNotice}</p> : null}
                {attempt ? (
                  <>
                    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle pb-5">
                      <div>
                        <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">SỐ TIỀN THANH TOÁN</p>
                        <p className="mt-1 font-display text-3xl font-medium tabular-nums sm:text-4xl">{formatVnd(Number(attempt.amount))}</p>
                      </div>
                      {timer !== null ? <p className="text-right text-sm"><span className="block text-muted-foreground">Thời gian còn lại</span><span className="mt-1 block font-semibold tabular-nums">{timer}</span></p> : null}
                    </div>
                    {timer === "Đang xác minh" && attempt.status === "pending" ? <p className="mt-4 border-l-2 border-border px-3 py-2 text-sm text-muted-foreground">Đang chờ máy chủ xác nhận trạng thái hết hạn. Đơn hàng chưa được tự đổi trạng thái trên thiết bị này.</p> : null}
                    {hasQr ? (
                      <div className="mt-6 grid min-w-0 gap-6 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:items-center">
                        <div className="flex flex-col items-center">
                          <h2 className="text-sm font-semibold">Quét mã QR để thanh toán</h2>
                          {qrImage ? <img src={qrImage} alt="Mã QR thanh toán PayOS" width={240} height={240} className="mt-3 aspect-square w-full max-w-60 bg-white object-contain" /> : <p role="status" className="mt-3 grid aspect-square w-full max-w-60 place-items-center border border-border-subtle text-sm text-muted-foreground">Đang tạo mã QR…</p>}
                          <p className="mt-2 max-w-60 text-center text-xs text-muted-foreground">Mã QR được tạo ngay trên thiết bị từ dữ liệu phiên thanh toán.</p>
                        </div>
                        <div className="min-w-0">
                          <dl className="grid gap-3 border-y border-border-subtle py-4 text-sm">
                            <div><dt className="text-muted-foreground">Mã tham chiếu</dt><dd className="mt-1 break-all font-medium tabular-nums">{attempt.reference}</dd></div>
                            <div><dt className="text-muted-foreground">Phiên thanh toán</dt><dd className="mt-1">{paymentLabels[attempt.status] ?? "Đang cập nhật"}</dd></div>
                          </dl>
                          {!terminal && attempt.checkout_url ? <a href={attempt.checkout_url} target="_blank" rel="noreferrer" className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 bg-primary px-4 text-sm font-medium text-primary-foreground transition-[transform,background-color,opacity] duration-200 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--color-ink-600)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2">Mở trang PayOS<ArrowUpRight size={16} strokeWidth={1.5} aria-hidden="true" /></a> : null}
                          <div className="mt-4 flex flex-wrap gap-2">
                            {!terminal ? <button type="button" disabled={actionPending !== null} onClick={() => void runAction("check")} className="inline-flex min-h-11 items-center justify-center gap-2 border border-input px-4 text-sm font-medium transition-[transform,background-color,opacity] duration-200 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] hover:bg-secondary active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 disabled:cursor-wait disabled:opacity-60"><RefreshCw size={16} strokeWidth={1.5} aria-hidden="true" />{actionPending === "check" ? "Đang kiểm tra…" : "Kiểm tra trạng thái"}</button> : null}
                            {attempt.status === "failed" && payment.order_status === "pending" ? <button type="button" disabled={actionPending !== null} onClick={() => void runAction("retry")} className="inline-flex min-h-11 items-center justify-center border border-input px-4 text-sm font-medium hover:bg-secondary active:scale-[0.98] disabled:cursor-wait disabled:opacity-60">Tạo lại liên kết</button> : null}
                            {payment.order_status === "pending" && attempt.status === "pending" && payment.payment_status !== "paid" ? <button type="button" disabled={actionPending !== null} onClick={() => void runAction("cancel")} className="inline-flex min-h-11 items-center justify-center gap-2 border border-input px-4 text-sm font-medium hover:bg-secondary active:scale-[0.98] disabled:cursor-wait disabled:opacity-60"><X size={16} strokeWidth={1.5} aria-hidden="true" />{actionPending === "cancel" ? "Đang hủy…" : "Hủy đơn hàng"}</button> : null}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-5">
                        <dl className="grid gap-3 border-y border-border-subtle py-4 text-sm sm:grid-cols-2">
                          <div><dt className="text-muted-foreground">Mã tham chiếu</dt><dd className="mt-1 break-all font-medium tabular-nums">{attempt.reference}</dd></div>
                          <div><dt className="text-muted-foreground">Phiên thanh toán</dt><dd className="mt-1">{paymentLabels[attempt.status] ?? "Đang cập nhật"}</dd></div>
                        </dl>
                        {attempt.status === "failed" && payment.order_status === "pending" ? <button type="button" disabled={actionPending !== null} onClick={() => void runAction("retry")} className="mt-5 inline-flex min-h-11 items-center justify-center border border-input px-4 text-sm font-medium hover:bg-secondary active:scale-[0.98] disabled:cursor-wait disabled:opacity-60">Tạo lại liên kết</button> : null}
                      </div>
                    )}
                  </>
                ) : <p className="py-4 text-sm">Đơn hàng chưa có phiên thanh toán. Hãy xem trạng thái đơn hoặc thử tải lại.</p>}
                {lateSuccess ? <p role="status" className="mt-5 border-y border-border-subtle py-3 text-sm">PayOS đã xác nhận nhận tiền sau khi đơn bị hủy. Đơn vẫn giữ trạng thái đã hủy và chưa được mở lại; nhân viên sẽ đối soát giao dịch thủ công. Thanh toán chưa được ghi nhận vào trạng thái đơn.</p> : null}
                {payment.payment_status === "paid" ? <p className="mt-5 border-t border-border-subtle pt-4 text-sm">Thanh toán đã được xác nhận. Trạng thái giao hàng của đơn được cập nhật riêng.</p> : null}
              </section>

              <aside className="min-w-0 space-y-5">
                <section className="border border-border-subtle bg-card p-5">
                  <h2 className="font-display text-xl">Tóm tắt đơn hàng</h2>
                  <dl className="mt-4 grid gap-3 border-y border-border-subtle py-4 text-sm">
                    <div><dt className="text-muted-foreground">Mã đơn hàng</dt><dd className="mt-1 break-all font-medium tabular-nums">{payment.order_id}</dd></div>
                    <div><dt className="text-muted-foreground">Phương thức</dt><dd className="mt-1">{payment.payment_method === "payos" ? "PayOS" : "Thanh toán khi nhận hàng (COD)"}</dd></div>
                    <div><dt className="text-muted-foreground">Trạng thái đơn hàng</dt><dd className="mt-1">{orderStatusLabels[payment.order_status] ?? "Đang cập nhật"}</dd></div>
                    <div><dt className="text-muted-foreground">Trạng thái thanh toán</dt><dd className="mt-1">{paymentLabels[payment.payment_status] ?? "Đang cập nhật"}</dd></div>
                    {attempt ? <>
                      <div><dt className="text-muted-foreground">Số tiền phiên</dt><dd className="mt-1 font-medium tabular-nums">{formatVnd(Number(attempt.amount))}</dd></div>
                      <div><dt className="text-muted-foreground">Mã tham chiếu</dt><dd className="mt-1 break-all font-medium tabular-nums">{attempt.reference}</dd></div>
                    </> : null}
                  </dl>
                </section>
                {payment.reconciliation?.status === "open" ? <p role="status" className="border border-border-subtle bg-card p-4 text-sm">Khoản thanh toán đang chờ nhân viên đối soát. Trang này sẽ hiển thị trạng thái do máy chủ xác nhận; thông tin quay lại từ PayOS không tự xác nhận thanh toán.</p> : null}
                {payment.reconciliation?.status === "closed_unpaid" && payment.payment_status !== "paid" ? <p role="status" className="border border-border-subtle bg-card p-4 text-sm">Đối soát đã hoàn tất và máy chủ chưa ghi nhận khoản thanh toán này là đã thanh toán.</p> : null}
                {payment.reconciliation?.status === "late_paid" ? <p role="status" className="border border-border-subtle bg-card p-4 text-sm">PayOS báo đã nhận tiền sau khi mục đối soát được đóng. Đơn hàng vẫn giữ trạng thái đã hủy và sẽ không được mở lại; nhân viên sẽ theo dõi giao dịch theo quy trình. Trạng thái thanh toán hiển thị bên trên do máy chủ xác nhận.</p> : null}
                <section className="border border-border-subtle bg-card p-5">
                  <h2 className="font-display text-xl">Lịch sử thanh toán</h2>
                  {payment.events.length ? <ol className="mt-3 divide-y divide-border-subtle border-y border-border-subtle">{payment.events.map((event) => <li key={String(event.id)} className="grid min-w-0 gap-1 py-3 text-sm"><div className="min-w-0"><p className="font-medium">{event.event_type || event.event_status}</p>{event.provider_transaction_id ? <p className="mt-1 break-all text-muted-foreground">Mã giao dịch: {event.provider_transaction_id}</p> : null}</div><time className="text-muted-foreground" dateTime={event.created_at}>{new Date(event.created_at).toLocaleString("vi-VN")}</time></li>)}</ol> : <p className="mt-3 border-t border-border-subtle pt-3 text-sm text-muted-foreground">Chưa có sự kiện thanh toán.</p>}
                </section>
              </aside>
            </div>
          </article>
        ) : null}
      </div>
    </StorefrontLayout>
  );
}

export function PaymentPage({ orderId }: { orderId: string }) {
  return <PaymentPageContent orderId={orderId} />;
}
