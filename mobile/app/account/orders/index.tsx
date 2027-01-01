import { customerApi } from '../../../src/api/mobile-client';
import { colors, space } from '../../../src/theme/tokens';
import { useAuth } from '../../../src/features/auth/auth-context';
import type { CustomerOrderSummary } from '../../../src/types/api';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Link } from 'expo-router';
import { useCallback } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

const statuses: Record<string, string> = { pending: 'Chờ xác nhận', preparing: 'Đang chuẩn bị', cancel_requested: 'Đang xem yêu cầu hủy', shipping: 'Đang giao', delivered: 'Đã giao', cancelled: 'Đã hủy' };
function vnd(value: string) { return `${Math.round(Number(value)).toLocaleString('vi-VN')} ₫`; }

export default function OrdersScreen() {
  const { user, ready } = useAuth();
  const orders = useInfiniteQuery({
    queryKey: ['orders', user?.id],
    queryFn: ({ pageParam }) => customerApi.orders.list({ page: pageParam, limit: 20 }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => lastPage.pagination.page < lastPage.pagination.total_pages ? lastPage.pagination.page + 1 : undefined,
    enabled: ready && Boolean(user),
  });
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = orders;
  const loadMore = useCallback(() => { if (hasNextPage && !isFetchingNextPage) void fetchNextPage(); }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  const values = orders.data?.pages.flatMap((page) => page.data) ?? [];

  if (!ready) return <View style={styles.center}><ActivityIndicator color={colors.ink} /><Text style={styles.muted}>Đang tải tài khoản…</Text></View>;
  if (!user) return <View style={styles.center}><Text style={styles.title}>Đăng nhập để xem đơn hàng</Text><Link href="/auth/login" style={styles.link}>Đăng nhập</Link></View>;

  return (
    <ScrollView contentContainerStyle={styles.content} scrollEventThrottle={250} onScroll={(event) => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      if (contentOffset.y + layoutMeasurement.height >= contentSize.height - 120) loadMore();
    }}>
      <Text style={styles.title}>Đơn hàng của tôi</Text>
      {orders.isLoading ? <ActivityIndicator color={colors.ink} /> : null}
      {orders.isError ? <Text accessibilityRole="alert" style={styles.error}>Không thể tải đơn hàng. Hãy thử lại.</Text> : null}
      {!orders.isLoading && !values.length ? <Text style={styles.muted}>Bạn chưa có đơn hàng nào.</Text> : null}
      {values.map((order: CustomerOrderSummary) => (
        <Link key={order.id} href={{ pathname: '/account/orders/[id]', params: { id: order.id } }} asChild>
          <Pressable accessibilityRole="button" style={styles.card}>
            <View style={styles.row}><Text style={styles.orderCode}>{order.order_code}</Text><Text style={styles.status}>{statuses[order.order_status] ?? 'Đang cập nhật'}</Text></View>
            <Text style={styles.muted}>{new Date(order.created_at).toLocaleDateString('vi-VN')} · {order.payment_method === 'payos' ? 'PayOS' : 'Thanh toán khi nhận hàng'}</Text>
            <View style={styles.row}><Text style={styles.muted}>Tổng thanh toán</Text><Text style={styles.total}>{vnd(order.total_amount)}</Text></View>
          </Pressable>
        </Link>
      ))}
      {isFetchingNextPage ? <ActivityIndicator color={colors.ink} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, gap: space.md, padding: space.lg },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: space.md, padding: space.lg },
  title: { color: colors.ink, fontFamily: 'ThreadlineLora', fontSize: 27 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  error: { color: colors.danger, fontSize: 14 },
  link: { minHeight: 48, textAlignVertical: 'center', color: colors.ink, textDecorationLine: 'underline', fontWeight: '600' },
  card: { gap: space.sm, padding: space.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm },
  orderCode: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  status: { color: colors.success, fontSize: 13, fontWeight: '600', textAlign: 'right' },
  total: { color: colors.ink, fontSize: 15, fontWeight: '700' },
});
