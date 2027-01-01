import { ApiError } from '../src/api/client';
import { customerApi } from '../src/api/mobile-client';
import { ActionButton } from '../src/components/ActionButton';
import { FormField } from '../src/components/FormField';
import { useAuth } from '../src/features/auth/auth-context';
import { colors, space } from '../src/theme/tokens';
import type { CheckoutPreview } from '../src/types/api';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, router } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

function vnd(value: string) { return `${Math.round(Number(value)).toLocaleString('vi-VN')} ₫`; }

function signature(quote: CheckoutPreview) {
  return JSON.stringify({ items: quote.items, subtotal: quote.subtotal_amount, discount: quote.discount_amount, shipping: quote.shipping_fee, total: quote.total_amount });
}

export default function CheckoutScreen() {
  const { user, ready } = useAuth();
  const queryClient = useQueryClient();
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'payos'>('cod');
  const [note, setNote] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const checkoutLock = useRef(false);
  const checkoutPhase = useRef<'idle' | 'alert' | 'preview' | 'mutation'>('idle');
  const addresses = useQuery({ queryKey: ['addresses', user?.id], queryFn: () => customerApi.addresses.list(1, 100).then((value) => value.data), enabled: ready && Boolean(user) });
  const addressId = selectedAddressId ?? (addresses.data?.find((item) => item.is_default)?.id ?? addresses.data?.[0]?.id ?? null);
  const quote = useQuery({ queryKey: ['checkout-quote', user?.id, addressId], queryFn: () => customerApi.checkout.preview(addressId!), enabled: Boolean(user && addressId), retry: false });
  const orderMutation = useMutation({
    mutationFn: (input: { quote: CheckoutPreview; addressId: string; method: 'cod' | 'payos'; note: string }) => customerApi.checkout.createOrder({ address_id: input.addressId, quote_token: input.quote.quote_token, payment_method: input.method, customer_note: input.note.trim() || undefined }),
    onSuccess: async (order) => {
      await queryClient.invalidateQueries({ queryKey: ['cart', user?.id] });
      await queryClient.invalidateQueries({ queryKey: ['orders', user?.id] });
      router.replace(order.payment_method === 'payos'
        ? { pathname: '/account/orders/[id]/payment', params: { id: order.id } }
        : { pathname: '/account/orders/[id]', params: { id: order.id } });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'CHECKOUT_CHANGED') {
        setNotice('Giỏ hàng hoặc giá đã thay đổi. Hãy xem lại báo giá mới rồi xác nhận lần nữa.');
        void quote.refetch();
      } else if (!(error instanceof ApiError)) {
        setNotice('Máy chủ chưa xác nhận kết quả tạo đơn. Hãy kiểm tra danh sách đơn hàng trước khi thử lại.');
      } else {
        setNotice(error.message);
      }
    },
    onSettled: () => {
      checkoutPhase.current = 'idle';
      checkoutLock.current = false;
    },
  });

  function confirmOrder() {
    if (checkoutLock.current || !addressId || !quote.data || orderMutation.isPending) return;
    checkoutLock.current = true;
    checkoutPhase.current = 'alert';
    const submittedMethod = paymentMethod;
    const submittedNote = note;
    Alert.alert('Xác nhận đơn hàng', `Tổng thanh toán ${vnd(quote.data.total_amount)}. Bạn có muốn tạo đơn?`, [
      { text: 'Xem lại', style: 'cancel', onPress: releaseCheckoutLock },
      { text: 'Tạo đơn hàng', onPress: () => {
        if (checkoutPhase.current !== 'alert') return;
        checkoutPhase.current = 'preview';
        void submitFreshQuote(quote.data!, addressId, submittedMethod, submittedNote);
      } },
    ], { onDismiss: () => { if (checkoutPhase.current === 'alert') releaseCheckoutLock(); } });
  }

  async function submitFreshQuote(reviewed: CheckoutPreview, selectedAddressId: string, submittedMethod: 'cod' | 'payos', submittedNote: string) {
    setNotice(null);
    try {
      const fresh = await customerApi.checkout.preview(selectedAddressId);
      if (signature(fresh) !== signature(reviewed)) {
        setNotice('Báo giá vừa thay đổi. Hãy kiểm tra số tiền mới và xác nhận lại.');
        await queryClient.setQueryData(['checkout-quote', user?.id, selectedAddressId], fresh);
        return;
      }
      checkoutPhase.current = 'mutation';
      orderMutation.mutate({ quote: fresh, addressId: selectedAddressId, method: submittedMethod, note: submittedNote });
    } catch (error) {
      setNotice(error instanceof ApiError ? error.message : 'Không thể làm mới báo giá. Chưa tạo đơn hàng.');
    } finally {
      if (checkoutPhase.current === 'preview') releaseCheckoutLock();
    }
  }

  function releaseCheckoutLock() {
    if (checkoutPhase.current === 'mutation') return;
    checkoutPhase.current = 'idle';
    checkoutLock.current = false;
  }

  if (!user && ready) return <View style={styles.center}><Text style={styles.title}>Đăng nhập để thanh toán</Text><Link href="/auth/login" style={styles.link}>Đăng nhập</Link></View>;
  if (!ready || addresses.isLoading) return <View style={styles.center}><Text style={styles.muted}>Đang chuẩn bị thanh toán…</Text></View>;

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.kicker}>THANH TOÁN</Text>
      <Text style={styles.title}>Thông tin giao hàng</Text>
      {notice ? <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text> : null}
      {addresses.isError ? <Text accessibilityRole="alert" style={styles.error}>Không thể tải địa chỉ giao hàng.</Text> : null}
      {!addresses.data?.length ? (
        <View style={styles.emptyAddress}><Text style={styles.muted}>Bạn cần thêm địa chỉ giao hàng trước khi thanh toán.</Text><Link href="/account/addresses/new" style={styles.link}>Thêm địa chỉ</Link></View>
      ) : (
        <>
          <View style={styles.addresses}>
            {addresses.data.map((address) => <Pressable key={address.id} accessibilityRole="radio" accessibilityState={{ checked: String(addressId) === String(address.id) }} onPress={() => setSelectedAddressId(String(address.id))} style={[styles.address, String(addressId) === String(address.id) && styles.selected]}>
              <Text style={styles.addressName}>{address.recipient_name} · {address.recipient_phone}</Text>
              <Text style={styles.muted}>{address.street_address}, {address.ward}, {address.district ? `${address.district}, ` : ''}{address.province}</Text>
              {address.is_default ? <Text style={styles.badge}>MẶC ĐỊNH</Text> : null}
            </Pressable>)}
          </View>
          <Link href="/account/addresses" style={styles.link}>Quản lý địa chỉ</Link>
          <Text style={styles.sectionTitle}>Phương thức thanh toán</Text>
          <View style={styles.methods}>
            <Pressable accessibilityRole="radio" accessibilityState={{ checked: paymentMethod === 'cod' }} onPress={() => setPaymentMethod('cod')} style={[styles.method, paymentMethod === 'cod' && styles.selected]}><Text style={styles.methodTitle}>Thanh toán khi nhận hàng</Text><Text style={styles.muted}>COD</Text></Pressable>
            <Pressable accessibilityRole="radio" accessibilityState={{ checked: paymentMethod === 'payos' }} onPress={() => setPaymentMethod('payos')} style={[styles.method, paymentMethod === 'payos' && styles.selected]}><Text style={styles.methodTitle}>Thanh toán trực tuyến</Text><Text style={styles.muted}>PayOS</Text></Pressable>
          </View>
          <FormField label="Ghi chú đơn hàng (không bắt buộc)" value={note} onChangeText={setNote} autoCapitalize="sentences" />
          {quote.isLoading ? <Text accessibilityLiveRegion="polite" style={styles.muted}>Đang xác nhận giỏ hàng và giá…</Text> : null}
          {quote.isError ? <Text accessibilityRole="alert" style={styles.error}>{quote.error instanceof ApiError ? quote.error.message : 'Không thể tạo báo giá. Hãy kiểm tra giỏ hàng rồi thử lại.'}</Text> : null}
          {quote.data ? <View style={styles.summary}>
            <Text style={styles.sectionTitle}>Tóm tắt đơn hàng</Text>
            <View style={styles.row}><Text style={styles.muted}>Tạm tính</Text><Text style={styles.amount}>{vnd(quote.data.subtotal_amount)}</Text></View>
            <View style={styles.row}><Text style={styles.muted}>Giảm giá</Text><Text style={styles.amount}>{vnd(quote.data.discount_amount)}</Text></View>
            <View style={styles.row}><Text style={styles.muted}>Giao hàng</Text><Text style={styles.amount}>{vnd(quote.data.shipping_fee)}</Text></View>
            <View style={styles.row}><Text style={styles.totalLabel}>Tổng thanh toán</Text><Text style={styles.total}>{vnd(quote.data.total_amount)}</Text></View>
            <Text style={styles.note}>Giá và tồn kho sẽ được máy chủ kiểm tra lại khi tạo đơn.</Text>
          </View> : null}
          {orderMutation.error && !(orderMutation.error instanceof ApiError && orderMutation.error.code === 'CHECKOUT_CHANGED') ? <Link href="/account/orders" style={styles.link}>Kiểm tra đơn hàng của tôi</Link> : null}
          <ActionButton title={orderMutation.isPending ? 'Đang tạo đơn…' : `Xác nhận · ${quote.data ? vnd(quote.data.total_amount) : '…'}`} onPress={() => void confirmOrder()} loading={orderMutation.isPending} disabled={!quote.data || quote.isFetching || Boolean(orderMutation.error && !(orderMutation.error instanceof ApiError && orderMutation.error.code === 'CHECKOUT_CHANGED'))} />
          <Text style={styles.note}>Báo giá thay đổi sẽ cần bạn xem lại trước khi gửi đơn.</Text>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.md, padding: space.lg, paddingBottom: space.xl },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: space.md, padding: space.lg },
  kicker: { color: colors.muted, fontSize: 12, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: colors.ink, fontFamily: 'ThreadlineLora', fontSize: 27, lineHeight: 35 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  notice: { color: colors.warning, padding: space.md, backgroundColor: colors.card, lineHeight: 20 },
  error: { color: colors.danger, fontSize: 14 },
  emptyAddress: { gap: space.md, padding: space.md, backgroundColor: colors.card },
  link: { minHeight: 48, textAlignVertical: 'center', color: colors.ink, textDecorationLine: 'underline', fontWeight: '600' },
  addresses: { gap: space.sm },
  address: { gap: space.xs, padding: space.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card },
  selected: { borderColor: colors.ink, borderWidth: 2 },
  addressName: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  badge: { color: colors.success, fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '700', marginTop: space.sm },
  methods: { gap: space.sm },
  method: { minHeight: 56, justifyContent: 'center', gap: 3, paddingHorizontal: space.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card },
  methodTitle: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  summary: { gap: space.sm, paddingVertical: space.md, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  row: { minHeight: 30, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm },
  amount: { color: colors.ink, fontSize: 14 },
  totalLabel: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  total: { color: colors.ink, fontSize: 19, fontWeight: '700' },
  note: { color: colors.muted, fontSize: 13, lineHeight: 19 },
});
