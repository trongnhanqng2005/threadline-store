import { ApiError } from '../../../../src/api/client';
import { customerApi } from '../../../../src/api/mobile-client';
import { ActionButton } from '../../../../src/components/ActionButton';
import { colors, space } from '../../../../src/theme/tokens';
import { useAuth } from '../../../../src/features/auth/auth-context';
import type { OrderPayment } from '../../../../src/types/api';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Alert, AppState, AppStateStatus, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useCallback, useEffect, useRef, useState } from 'react';

const paymentLabels: Record<string, string> = { unpaid: 'Chưa thanh toán', paid: 'Đã thanh toán', pending: 'Đang chờ thanh toán', failed: 'Thanh toán chưa hoàn tất', cancelled: 'Đã hủy', expired: 'Liên kết đã hết hạn' };
const attemptLabels: Record<string, string> = { pending: 'Đang chờ thanh toán', paid: 'Đã thanh toán', failed: 'Không thành công', cancelled: 'Đã hủy', expired: 'Đã hết hạn' };
function vnd(value: string) { return `${Math.round(Number(value)).toLocaleString('vi-VN')} ₫`; }

export default function PaymentScreen() {
  const { id, source } = useLocalSearchParams<{ id: string; source?: string }>();
  const { user, ready } = useAuth();
  const queryClient = useQueryClient();
  const [focused, setFocused] = useState(false);
  const [appState, setAppState] = useState<AppStateStatus>('active');
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [browserError, setBrowserError] = useState<string | null>(null);
  const returnCheck = useRef(false);
  const queryKey = ['order-payment', user?.id, id];
  const refreshRelatedOrders = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['order', user?.id, id] });
    void queryClient.invalidateQueries({ queryKey: ['orders', user?.id] });
  }, [id, queryClient, user?.id]);
  function acceptPayment(value: OrderPayment) {
    queryClient.setQueryData(queryKey, value);
    refreshRelatedOrders();
  }
  const paymentQuery = useQuery({
    queryKey,
    queryFn: () => customerApi.payments.get(id),
    enabled: ready && Boolean(user && id),
    retry: false,
    refetchInterval: (query) => {
      const payment = query.state.data;
      const attempt = payment?.attempts[0];
      return focused && appState === 'active' && payment?.order_status === 'pending' && payment.payment_status === 'unpaid' && attempt?.status === 'pending' ? 8_000 : false;
    },
  });
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  const checkMutation = useMutation({ mutationFn: () => customerApi.payments.check(id), onSuccess: acceptPayment, onError: (error) => setActionNotice(error instanceof ApiError ? error.message : 'Chưa xác minh được trạng thái. Hãy thử lại sau.') });
  const retryMutation = useMutation({ mutationFn: () => customerApi.payments.retry(id), onSuccess: (value) => { acceptPayment(value); setActionNotice('Đã yêu cầu máy chủ kiểm tra liên kết thanh toán.'); }, onError: (error) => setActionNotice(error instanceof ApiError ? error.message : 'Chưa xác minh được liên kết. Không tạo yêu cầu mới tự động.') });
  const cancelMutation = useMutation({ mutationFn: () => customerApi.payments.cancel(id), onSuccess: (value) => { acceptPayment(value); setActionNotice('Trạng thái hủy đã được máy chủ xác nhận.'); }, onError: (error) => setActionNotice(error instanceof ApiError ? error.message : 'Chưa xác nhận được thao tác hủy.') });
  const refetchPayment = paymentQuery.refetch;
  const checkPayment = checkMutation.mutate;

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      const resumed = appState !== 'active' && nextState === 'active';
      setAppState(nextState);
      if (resumed && focused && user && id) void refetchPayment().then(refreshRelatedOrders);
    });
    return () => subscription.remove();
  }, [appState, focused, id, refetchPayment, refreshRelatedOrders, user]);

  useEffect(() => {
    if (source === 'payos' && !returnCheck.current && paymentQuery.data) {
      returnCheck.current = true;
      checkPayment();
    }
  }, [source, paymentQuery.data, checkPayment]);

  async function openCheckout(url: string | null) {
    setBrowserError(null);
    try {
      if (!url || new URL(url).protocol !== 'https:') throw new Error('Liên kết thanh toán không an toàn.');
      await WebBrowser.openBrowserAsync(url, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN });
      void paymentQuery.refetch().then(refreshRelatedOrders);
    } catch (error) {
      setBrowserError(error instanceof Error ? error.message : 'Không mở được trang PayOS.');
    }
  }

  function askCancel() {
    Alert.alert('Hủy đơn hàng?', 'Máy chủ sẽ kiểm tra trạng thái thanh toán trước khi hủy và hoàn tồn kho.', [
      { text: 'Quay lại', style: 'cancel' },
      { text: 'Hủy đơn hàng', style: 'destructive', onPress: () => cancelMutation.mutate() },
    ]);
  }

  if (!ready || paymentQuery.isLoading) return <View style={styles.center}><Text style={styles.muted}>Đang tải trạng thái thanh toán…</Text></View>;
  if (!user) return <View style={styles.center}><Link href="/auth/login" style={styles.link}>Đăng nhập để xem thanh toán</Link></View>;
  if (paymentQuery.isError || !paymentQuery.data) return <View style={styles.center}><Text accessibilityRole="alert" style={styles.error}>{paymentQuery.error instanceof ApiError && paymentQuery.error.status === 404 ? 'Không tìm thấy thông tin thanh toán.' : 'Không thể tải trạng thái thanh toán.'}</Text><ActionButton title="Thử tải lại" secondary onPress={() => void paymentQuery.refetch()} /></View>;
  const payment: OrderPayment = paymentQuery.data;
  const attempt = payment.attempts[0];
  const terminal = payment.payment_status === 'paid' || payment.order_status === 'cancelled' || ['failed', 'cancelled', 'expired'].includes(attempt?.status ?? '');
  const canRetry = payment.order_status === 'pending' && payment.payment_status === 'unpaid'
    && (!attempt || attempt.status === 'failed' || (attempt.status === 'pending' && !attempt.checkout_url));
  const lateSuccess = payment.order_status === 'cancelled' && payment.payment_status !== 'paid' && payment.events.some((event) => event.event_status === 'late_success');
  const busy = checkMutation.isPending || retryMutation.isPending || cancelMutation.isPending;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>THANH TOÁN PAYOS</Text>
      <Text style={styles.title}>Đơn hàng {payment.order_id}</Text>
      <Text accessibilityLiveRegion="polite" style={[styles.status, payment.payment_status === 'paid' ? styles.paid : styles.pending]}>
        {payment.order_status === 'cancelled' ? 'Đơn hàng đã hủy' : attempt?.status === 'failed' || attempt?.status === 'expired'
          ? attemptLabels[attempt.status] : paymentLabels[payment.payment_status] ?? 'Đang cập nhật'}
      </Text>
      {payment.order_status === 'cancelled' ? <Text style={styles.muted}>{paymentLabels[payment.payment_status] ?? 'Đang cập nhật thanh toán'}</Text> : null}
      {payment.reconciliation?.status === 'open' ? <Text style={styles.notice}>Thanh toán đang được nhân viên kiểm tra. Đơn hàng chưa được tự thay đổi trạng thái.</Text> : null}
      {lateSuccess ? <Text style={styles.notice}>Máy chủ ghi nhận thanh toán sau khi đơn đã hủy. Nhân viên sẽ liên hệ để hỗ trợ.</Text> : null}
      {actionNotice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{actionNotice}</Text> : null}
      {browserError ? <Text accessibilityRole="alert" style={styles.error}>{browserError}</Text> : null}
      {attempt ? <View style={styles.panel}>
        <Text style={styles.amount}>{vnd(attempt.amount)}</Text>
        <Text style={styles.muted}>Mã tham chiếu {attempt.reference}</Text>
        <Text style={styles.muted}>Liên kết {attemptLabels[attempt.status] ?? 'đang được cập nhật'}</Text>
        {!terminal && attempt.checkout_url ? <ActionButton title="Mở trang PayOS" onPress={() => void openCheckout(attempt.checkout_url)} disabled={busy} /> : null}
        {attempt.status === 'pending' && !attempt.checkout_url ? <Text style={styles.muted}>Liên kết thanh toán đang được máy chủ xác minh.</Text> : null}
      </View> : <Text style={styles.muted}>Máy chủ chưa ghi nhận phiên thanh toán.</Text>}
      {payment.events.map((event) => <View key={event.id} style={styles.event}><Text style={styles.eventTitle}>Sự kiện {event.event_status}</Text><Text style={styles.muted}>{new Date(event.created_at).toLocaleString('vi-VN')}</Text></View>)}
      {!terminal || canRetry ? <View style={styles.actions}>
        {!terminal ? <ActionButton title="Kiểm tra trạng thái" secondary onPress={() => { setActionNotice(null); checkMutation.mutate(); }} loading={checkMutation.isPending} disabled={busy} /> : null}
        {canRetry ? <ActionButton title="Tạo lại liên kết" onPress={() => { setActionNotice(null); retryMutation.mutate(); }} loading={retryMutation.isPending} disabled={busy} /> : null}
        {attempt?.status === 'pending' && payment.order_status === 'pending' && payment.payment_status !== 'paid' ? <Pressable accessibilityRole="button" disabled={busy} onPress={askCancel} style={styles.cancelButton}><Text style={styles.cancelText}>{cancelMutation.isPending ? 'Đang hủy…' : 'Hủy đơn hàng'}</Text></Pressable> : null}
      </View> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.md, padding: space.lg, paddingBottom: space.xl },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: space.md, padding: space.lg },
  kicker: { color: colors.muted, fontSize: 12, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.ink, fontFamily: 'ThreadlineLora', fontSize: 27, lineHeight: 36 },
  status: { alignSelf: 'flex-start', minHeight: 36, paddingHorizontal: space.md, paddingVertical: space.sm, fontSize: 14, fontWeight: '700' },
  paid: { color: colors.success, backgroundColor: '#E8F1EB' },
  pending: { color: colors.warning, backgroundColor: '#F4EDE1' },
  panel: { gap: space.sm, padding: space.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card },
  amount: { color: colors.ink, fontSize: 28, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  notice: { color: colors.warning, backgroundColor: colors.card, borderLeftWidth: 2, borderLeftColor: colors.warning, padding: space.md, fontSize: 14, lineHeight: 21 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20 },
  link: { color: colors.ink, textDecorationLine: 'underline', minHeight: 48, textAlignVertical: 'center' },
  event: { gap: 2, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  eventTitle: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  actions: { gap: space.sm },
  cancelButton: { minHeight: 48, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: colors.danger },
  cancelText: { color: colors.danger, fontSize: 15, fontWeight: '600' },
});
