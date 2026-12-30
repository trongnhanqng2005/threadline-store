import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { StorefrontLayout } from "@/components/layout/storefront-layout";
import { AccountLayout } from "@/features/account/components/account-layout";
import { listOrders } from "@/features/cart/api";
import { formatVnd } from "@/lib/formatters";

const statusLabels: Record<string, string> = {
  pending: "Chờ xác nhận",
  preparing: "Đang chuẩn bị",
  cancel_requested: "Đang chờ xác nhận hủy",
  shipping: "Đang giao hàng",
  delivered: "Đã giao",
  cancelled: "Đã hủy",
};

export function OrdersPage() {
  const [page, setPage] = useState(1);
  const ordersQuery = useQuery({
    queryKey: ["customer-orders", page],
    queryFn: ({ signal }) => listOrders(page, signal),
    retry: false,
  });
  const orders = ordersQuery.data?.orders ?? [];
  const pagination = ordersQuery.data?.pagination;

  return (
    <StorefrontLayout>
      <AccountLayout active="orders">
        <header className="mb-7">
          <h2 className="font-display text-2xl leading-tight tracking-tight sm:text-3xl">Đơn hàng của tôi</h2>
          <p className="mt-2 text-sm text-muted-foreground">Theo dõi trạng thái và thông tin các đơn đã đặt.</p>
        </header>
        {ordersQuery.isPending ? <p role="status" className="py-8 text-sm text-muted-foreground">Đang tải đơn hàng…</p> : null}
        {ordersQuery.isError ? (
          <div role="alert" className="border-y border-border-subtle py-8">
            <p className="text-sm">Chưa tải được đơn hàng. Hãy thử lại.</p>
            <button type="button" onClick={() => void ordersQuery.refetch()} className="mt-4 min-h-11 border border-input px-4 text-sm hover:bg-secondary">Tải lại</button>
          </div>
        ) : null}
        {!ordersQuery.isPending && !ordersQuery.isError && orders.length === 0 ? (
          <div role="status" className="border-y border-border-subtle py-10">
            <h3 className="font-display text-xl">Bạn chưa có đơn hàng</h3>
            <p className="mt-2 text-sm text-muted-foreground">Các đơn hàng đã đặt sẽ xuất hiện tại đây.</p>
            <a href="/products" className="mt-4 inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4">Khám phá sản phẩm</a>
          </div>
        ) : null}
        {orders.length > 0 ? (
          <>
            <ul className="divide-y divide-border-subtle border-y border-border-subtle">
              {orders.map((order) => (
                <li key={String(order.id)} className="py-5">
                  <a href={`/account/orders/${encodeURIComponent(String(order.id))}`} className="block focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="font-medium underline-offset-4 hover:underline">{order.order_code}</h3>
                        <p className="mt-1 text-sm text-muted-foreground">{new Date(order.created_at).toLocaleString("vi-VN")}</p>
                      </div>
                      <span className="text-sm font-medium">{statusLabels[order.order_status] ?? "Đang cập nhật"}</span>
                    </div>
                    <p className="mt-3 text-sm">Tổng cộng <span className="font-medium tabular-nums">{formatVnd(Number(order.total_amount))}</span></p>
                    <p className="mt-1 text-sm text-muted-foreground">{order.payment_method === "payos" ? "PayOS" : "COD"} · {order.payment_status === "paid" ? "Đã thanh toán" : "Chưa thanh toán"}</p>
                  </a>
                </li>
              ))}
            </ul>
            {pagination && pagination.total_pages > 1 ? (
              <nav aria-label="Phân trang đơn hàng" className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">Trang {pagination.page} / {pagination.total_pages}</p>
                <div className="flex gap-2">
                  <button type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)} className="min-h-11 border border-input px-4 text-sm disabled:opacity-50">Trước</button>
                  <button type="button" disabled={page >= pagination.total_pages} onClick={() => setPage((current) => current + 1)} className="min-h-11 border border-input px-4 text-sm disabled:opacity-50">Tiếp</button>
                </div>
              </nav>
            ) : null}
          </>
        ) : null}
      </AccountLayout>
    </StorefrontLayout>
  );
}
