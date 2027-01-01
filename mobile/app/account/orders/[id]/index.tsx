import { ApiError } from '../../../../src/api/client';
import { customerApi } from '../../../../src/api/mobile-client';
import { ActionButton } from '../../../../src/components/ActionButton';
import { colors, space } from '../../../../src/theme/tokens';
import { useAuth } from '../../../../src/features/auth/auth-context';
import type { CustomerOrder } from '../../../../src/types/api';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

const statuses: Record<string, string> = { pending: 'Chờ xác nhận', preparing: 'Đang chuẩn bị', cancel_requested: 'Đang xem yêu cầu hủy', shipping: 'Đang giao', delivered: 'Đã giao', cancelled: 'Đã hủy' };
function vnd(value: string) { return `${Math.round(Number(value)).toLocaleString('vi-VN')} ₫`; }

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, ready } = useAuth();
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const orderKey = ['order', user?.id, id];
  const order = useQuery({ queryKey: orderKey, queryFn: () => customerApi.orders.get(id), enabled: ready && Boolean(user && id) });
  const cancelRequest = useMutation({
    mutationFn: (reason: string) => customerApi.orders.requestCancellation(id, reason),
    onSuccess: () => { setNotice('Yêu cầu hủy đã được gửi. Nhân viên sẽ cập nhật trạng thái đơn.'); void queryClient.invalidateQueries({ queryKey: orderKey }); void queryClient.invalidateQueries({ queryKey: ['orders', user?.id] }); },
    onError: (error) => setNotice(error instanceof ApiError ? error.message : 'Không thể gửi yêu cầu hủy.'),
  });

  if (!ready || order.isLoading) return <View style={styles.center}><Text style={styles.muted}>Đang tải đơn hàng…</Text></View>;
  if (!user) return <View style={styles.center}><Link href="/auth/login" style={styles.link}>Đăng nhập để xem đơn hàng</Link></View>;
  if (order.isError || !order.data) return <View style={styles.center}><Text accessibilityRole="alert" style={styles.error}>{order.error instanceof ApiError && order.error.status === 404 ? 'Không tìm thấy đơn hàng.' : 'Không thể tải đơn hàng.'}</Text></View>;
  const value: CustomerOrder = order.data;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>{value.order_code}</Text>
      <Text style={styles.title}>{statuses[value.order_status] ?? 'Đang cập nhật'}</Text>
      <Text style={styles.muted}>{value.payment_method === 'payos' ? `PayOS · ${value.payment_status === 'paid' ? 'Đã thanh toán' : 'Chưa thanh toán'}` : 'Thanh toán khi nhận hàng'}</Text>
      {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
      <View style={styles.section}><Text style={styles.sectionTitle}>Sản phẩm</Text>{value.items.map((item) => <View key={item.id} style={styles.row}><View style={styles.product}><Text style={styles.productName}>{item.product_name}</Text><Text style={styles.muted}>{item.color_name} · {item.size_name} · SL {item.quantity}</Text></View><Text style={styles.amount}>{vnd(item.unit_price)}</Text></View>)}</View>
      <View style={styles.section}><Text style={styles.sectionTitle}>Giao đến</Text><Text style={styles.name}>{value.recipient_name} · {value.recipient_phone}</Text><Text style={styles.muted}>{value.shipping_address}</Text></View>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Tổng thanh toán</Text>
        <View style={styles.row}><Text style={styles.muted}>Tạm tính</Text><Text style={styles.amount}>{vnd(value.subtotal_amount)}</Text></View>
        <View style={styles.row}><Text style={styles.muted}>Giảm giá</Text><Text style={styles.amount}>{vnd(value.discount_amount)}</Text></View>
        <View style={styles.row}><Text style={styles.muted}>Giao hàng</Text><Text style={styles.amount}>{vnd(value.shipping_fee)}</Text></View>
        <View style={styles.row}><Text style={styles.name}>Tổng cộng</Text><Text style={styles.total}>{vnd(value.total_amount)}</Text></View>
      </View>
      {value.payment_method === 'payos' && value.payment_status !== 'paid' && value.order_status === 'pending' ? <Link href={{ pathname: '/account/orders/[id]/payment', params: { id: value.id } }} asChild><Pressable accessibilityRole="button" style={styles.payButton}><Text style={styles.payButtonText}>Tiếp tục thanh toán</Text></Pressable></Link> : null}
      {value.payment_method === 'cod' && value.order_status === 'pending' ? <View style={styles.cancelSection}>
        <Text style={styles.sectionTitle}>Yêu cầu hủy đơn</Text>
        <Text style={styles.muted}>Đơn chỉ được hủy sau khi nhân viên xác nhận.</Text>
        <Text style={styles.cancelLabel}>Lý do hủy</Text>
        <TextInput
          accessibilityLabel="Lý do hủy"
          accessibilityHint="Tối đa 255 ký tự"
          value={cancelReason}
          onChangeText={setCancelReason}
          maxLength={255}
          multiline
          textAlignVertical="top"
          autoCapitalize="sentences"
          style={styles.cancelInput}
        />
        {!cancelReason.trim() && cancelReason.length > 0 ? <Text accessibilityLiveRegion="polite" style={styles.error}>Nhập lý do hủy.</Text> : null}
        <ActionButton title={cancelRequest.isPending ? 'Đang gửi yêu cầu…' : 'Gửi yêu cầu hủy'} secondary onPress={() => cancelRequest.mutate(cancelReason.trim())} loading={cancelRequest.isPending} disabled={!cancelReason.trim() || cancelReason.length > 255} />
      </View> : null}
      <View style={styles.section}><Text style={styles.sectionTitle}>Lịch sử trạng thái</Text>{value.status_history.map((entry) => <View key={entry.id} style={styles.history}><Text style={styles.historyStatus}>{statuses[entry.to_status] ?? entry.to_status}</Text><Text style={styles.muted}>{new Date(entry.created_at).toLocaleString('vi-VN')}</Text>{entry.note ? <Text style={styles.muted}>{entry.note}</Text> : null}</View>)}</View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.md, padding: space.lg, paddingBottom: space.xl },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: space.lg },
  kicker: { color: colors.muted, fontSize: 12, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.ink, fontFamily: 'ThreadlineLora', fontSize: 26, lineHeight: 34 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  error: { color: colors.danger, fontSize: 15 },
  notice: { color: colors.warning, backgroundColor: colors.card, padding: space.md, fontSize: 14 },
  cancelSection: { gap: space.sm, paddingTop: space.md, borderTopWidth: 1, borderColor: colors.line },
  cancelLabel: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  cancelInput: { minHeight: 96, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, color: colors.ink, padding: space.md, fontSize: 16 },
  link: { color: colors.ink, textDecorationLine: 'underline', minHeight: 48, textAlignVertical: 'center' },
  section: { gap: space.sm, paddingVertical: space.md, borderTopWidth: 1, borderColor: colors.line },
  sectionTitle: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: space.md },
  product: { flex: 1, gap: 3 },
  productName: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  amount: { color: colors.ink, fontSize: 14 },
  name: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  total: { color: colors.ink, fontSize: 17, fontWeight: '700' },
  payButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink },
  payButtonText: { color: colors.card, fontSize: 16, fontWeight: '600' },
  history: { gap: 2, paddingLeft: space.md, borderLeftWidth: 2, borderColor: colors.line, paddingVertical: space.xs },
  historyStatus: { color: colors.ink, fontSize: 14, fontWeight: '600' },
});
