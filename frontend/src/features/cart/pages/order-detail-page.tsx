import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { StorefrontLayout } from "@/components/layout/storefront-layout";
import { AccountLayout } from "@/features/account/components/account-layout";
import { getOrder, getOrderPayment, getOrderStatusHistory, requestOrderCancellation } from "@/features/cart/api";
import { ApiError } from "@/lib/api-client";
import { formatVnd } from "@/lib/formatters";

const statusLabels: Record<string, string> = {
  pending: "Chờ xác nhận",
  preparing: "Đang chuẩn bị",
  cancel_requested: "Đang chờ xác nhận hủy",
  shipping: "Đang giao hàng",
  delivered: "Đã giao",
  cancelled: "Đã hủy",
};

function cancellationError(error: unknown) {
  if (error instanceof ApiError && error.status === 409) return "Đơn hàng không còn ở trạng thái có thể yêu cầu hủy.";
  if (error instanceof ApiError && error.status === 404) return "Không tìm thấy đơn hàng.";
  if (error instanceof ApiError && error.status >= 500) return "Cửa hàng đang gặp sự cố. Yêu cầu hủy chưa được gửi.";
  return "Không thể gửi yêu cầu hủy. Vui lòng thử lại.";
}

export function OrderDetailPage({ orderId }: { orderId: string }) {
  const queryClient = useQueryClient();
  const orderQuery = useQuery({
    queryKey: ["customer-order", orderId],
    queryFn: ({ signal }) => getOrder(orderId, signal),
    retry: false,
  });
  const order = orderQuery.data;
  const historyQuery = useQuery({
    queryKey: ["customer-order-history", orderId],
    queryFn: ({ signal }) => getOrderStatusHistory(orderId, signal),
    enabled: Boolean(orderQuery.data),
    retry: false,
  });
  const paymentQuery = useQuery({
    queryKey: ["order-payment", orderId],
    queryFn: ({ signal }) => getOrderPayment(orderId, signal),
    enabled: order?.payment_method === "payos",
    retry: false,
  });
  const lateSuccess = paymentQuery.data?.order_status === "cancelled" && paymentQuery.data.events.some((event) => event.event_status === "late_success");
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function cancelOrder() {
    if (!order || !reason.trim() || pending) return;
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      await requestOrderCancellation(orderId, reason.trim());
      setMessage("Đã gửi yêu cầu hủy đơn. Cửa hàng sẽ xác nhận yêu cầu của bạn.");
      setReason("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["customer-order", orderId] }),
        queryClient.invalidateQueries({ queryKey: ["customer-order-history", orderId] }),
        queryClient.invalidateQueries({ queryKey: ["customer-orders"] }),
      ]);
    } catch (requestError) {
      setError(cancellationError(requestError));
    } finally {
      setPending(false);
    }
  }

  return (
    <StorefrontLayout>
      <AccountLayout active="orders">
        <a href="/account/orders" className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">Quay lại đơn hàng</a>
        {orderQuery.isPending ? <p role="status" className="py-8 text-sm text-muted-foreground">Đang tải chi tiết đơn hàng…</p> : null}
        {orderQuery.isError ? (
          <div role="alert" className="mt-5 border-y border-border-subtle py-8">
            <h2 className="font-display text-2xl">{orderQuery.error instanceof ApiError && orderQuery.error.status === 404 ? "Không tìm thấy đơn hàng" : "Chưa tải được đơn hàng"}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{orderQuery.error instanceof ApiError && orderQuery.error.status === 404 ? "Đơn hàng không tồn tại hoặc bạn không có quyền xem." : "Hãy thử tải lại trang."}</p>
            {!(orderQuery.error instanceof ApiError && orderQuery.error.status === 404) ? <button type="button" onClick={() => void orderQuery.refetch()} className="mt-4 min-h-11 border border-input px-4 text-sm">Tải lại</button> : null}
          </div>
        ) : null}
        {order ? (
          <article className="mt-5 min-w-0">
            <header className="border-y border-border-subtle py-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl leading-tight">{order.order_code}</h2>
                  <p className="mt-2 text-sm text-muted-foreground">{new Date(order.created_at).toLocaleString("vi-VN")}</p>
                </div>
                <div className="text-right text-sm"><p className="font-medium">{statusLabels[order.order_status] ?? "Đang cập nhật"}</p><p className="mt-1 text-muted-foreground">{order.payment_method === "payos" ? "PayOS" : "COD"} · {order.payment_status === "paid" ? "Đã thanh toán" : "Chưa thanh toán"}</p></div>
              </div>
            </header>

            {message ? <p role="status" className="mt-5 border-y border-border-subtle py-3 text-sm">{message}</p> : null}
            {error ? <p role="alert" className="mt-5 border border-destructive px-4 py-3 text-sm">{error}</p> : null}
            {lateSuccess ? <p role="status" className="mt-5 border-y border-border-subtle py-3 text-sm">PayOS đã xác nhận nhận tiền sau khi đơn bị hủy. Đơn vẫn giữ trạng thái đã hủy và chưa được mở lại; nhân viên sẽ đối soát giao dịch thủ công.</p> : null}

            <section className="mt-7">
              <h3 className="text-lg font-semibold">Tiến trình đơn hàng</h3>
              {historyQuery.isPending ? <p role="status" className="mt-3 text-sm text-muted-foreground">Đang tải lịch sử…</p> : null}
              {historyQuery.isError ? <p role="alert" className="mt-3 text-sm text-destructive">Chưa tải được lịch sử trạng thái.</p> : null}
              {historyQuery.data ? (
                <ol className="mt-4 border-l border-border-subtle pl-5">
                  {historyQuery.data.map((entry) => (
                    <li key={String(entry.id)} className="relative pb-5 last:pb-0">
                      <span aria-hidden="true" className="absolute -left-[1.6rem] top-1 size-2 rounded-full bg-primary" />
                      <p className="text-sm font-medium">{statusLabels[entry.to_status] ?? "Đang cập nhật"}</p>
                      <time className="mt-1 block text-xs text-muted-foreground">{new Date(entry.created_at).toLocaleString("vi-VN")}</time>
                      {entry.note ? <p className="mt-1 break-words text-sm text-muted-foreground">{entry.note}</p> : null}
                    </li>
                  ))}
                </ol>
              ) : null}
            </section>

            <section className="mt-8">
              <h3 className="text-lg font-semibold">Sản phẩm</h3>
              <ul className="mt-3 divide-y divide-border-subtle border-y border-border-subtle">
                {order.items.map((item) => (
                  <li key={String(item.id)} className="flex flex-wrap justify-between gap-3 py-4 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium">{item.product_name}</p>
                      <p className="mt-1 break-words text-muted-foreground">{item.color_name} · {item.size_name} · SKU {item.variant_sku}</p>
                      <p className="mt-1 text-muted-foreground">{item.quantity} × {formatVnd(Number(item.unit_price))}</p>
                    </div>
                    <p className="font-medium tabular-nums">{formatVnd(Number(item.unit_price) * item.quantity)}</p>
                  </li>
                ))}
              </ul>
            </section>

            <section className="mt-8 grid gap-8 sm:grid-cols-2">
              <div>
                <h3 className="text-lg font-semibold">Địa chỉ nhận hàng</h3>
                <p className="mt-3 text-sm font-medium">{order.recipient_name}</p>
                <p className="mt-1 text-sm text-muted-foreground">{order.recipient_phone}</p>
                <p className="mt-2 break-words text-sm leading-relaxed">{order.shipping_address}</p>
              </div>
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between gap-4"><dt>Tạm tính</dt><dd className="tabular-nums">{formatVnd(Number(order.subtotal_amount))}</dd></div>
                <div className="flex justify-between gap-4"><dt>Phí vận chuyển</dt><dd className="tabular-nums">{formatVnd(Number(order.shipping_fee))}</dd></div>
                <div className="flex justify-between gap-4 border-t border-border-subtle pt-3 text-base font-semibold"><dt>Tổng cộng</dt><dd className="tabular-nums">{formatVnd(Number(order.total_amount))}</dd></div>
                <p className="text-muted-foreground">{order.payment_method === "payos" ? "Thanh toán qua PayOS" : "Thanh toán khi nhận hàng (COD)"}</p>
              </dl>
            </section>

            {order.payment_method === "payos" ? (
              <section className="mt-8 border-t border-border-subtle pt-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-lg font-semibold">Lịch sử thanh toán</h3>
                  {order.payment_status !== "paid" && order.order_status === "pending" ? <a href={`/account/orders/${encodeURIComponent(String(order.id))}/payment`} className="inline-flex min-h-11 items-center justify-center border border-input px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2">Mở phiên thanh toán</a> : null}
                </div>
                {paymentQuery.isPending ? <p role="status" className="mt-3 text-sm text-muted-foreground">Đang tải lịch sử thanh toán…</p> : null}
                {paymentQuery.isError ? <div role="alert" className="mt-3 text-sm"><p>Chưa tải được lịch sử thanh toán.</p><button type="button" onClick={() => void paymentQuery.refetch()} className="mt-2 min-h-11 underline">Thử lại</button></div> : null}
                {paymentQuery.data?.attempts.length ? <ol className="mt-3 divide-y divide-border-subtle border-y border-border-subtle">{paymentQuery.data.attempts.map((attempt) => <li key={String(attempt.id)} className="grid min-w-0 gap-1 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto]"><p className="min-w-0">{attempt.reference} · {attempt.status} · <span className="tabular-nums">{formatVnd(Number(attempt.amount))}</span></p><time className="text-muted-foreground" dateTime={attempt.created_at}>{new Date(attempt.created_at).toLocaleString("vi-VN")}</time></li>)}</ol> : null}
              </section>
            ) : null}

            {order.order_status === "pending" && order.payment_method === "cod" ? (
              <section className="mt-8 border-t border-border-subtle pt-6">
                <h3 className="text-lg font-semibold">Yêu cầu hủy đơn</h3>
                <label htmlFor="cancel-reason" className="mt-3 block text-sm">Lý do hủy</label>
                <textarea id="cancel-reason" rows={3} maxLength={255} value={reason} onChange={(event) => setReason(event.target.value)} aria-invalid={reason.length > 0 && !reason.trim()} className="mt-2 w-full border border-input bg-background px-3 py-3 text-base" />
                {reason.length > 0 && !reason.trim() ? <p className="mt-2 text-sm text-destructive">Nhập lý do hủy.</p> : null}
                <button type="button" disabled={pending || !reason.trim()} onClick={() => void cancelOrder()} className="mt-4 inline-flex min-h-11 items-center bg-primary px-5 text-sm font-medium text-primary-foreground disabled:cursor-not-allowed disabled:bg-secondary disabled:text-muted-foreground">
                  {pending ? "Đang gửi yêu cầu…" : "Gửi yêu cầu hủy"}
                </button>
              </section>
            ) : null}
          </article>
        ) : null}
      </AccountLayout>
    </StorefrontLayout>
  );
}
