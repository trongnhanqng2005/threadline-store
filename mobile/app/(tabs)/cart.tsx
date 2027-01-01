import { ApiError } from '../../src/api/client';
import { customerApi } from '../../src/api/mobile-client';
import { ActionButton } from '../../src/components/ActionButton';
import { colors, space } from '../../src/theme/tokens';
import { useAuth } from '../../src/features/auth/auth-context';
import { useCartSync } from '../../src/features/cart/cart-sync';
import { GuestCartLine, PendingCartSyncUnresolvedError, readGuestCart, removeGuestLine, updateGuestLine } from '../../src/features/cart/guest-cart';
import { useQuery, useQueries, useQueryClient } from '@tanstack/react-query';
import { Link, router, useFocusEffect } from 'expo-router';
import { Minus, Plus, Trash2 } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ProductImage } from '../../src/components/ProductImage';

function vnd(amount: string | number) {
  return `${Math.round(Number(amount)).toLocaleString('vi-VN')} ₫`;
}

function cartError(error: unknown, fallback: string) {
  if (error instanceof PendingCartSyncUnresolvedError) return 'Hãy thử lại lần đồng bộ giỏ hàng trước khi chỉnh sửa sản phẩm.';
  return error instanceof ApiError ? error.message : fallback;
}

export default function CartScreen() {
  const { user, ready } = useAuth();
  const userId = user?.id;
  const sync = useCartSync();
  const queryClient = useQueryClient();
  const [guestLines, setGuestLines] = useState<GuestCartLine[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);
  useFocusEffect(useCallback(() => {
    let active = true;
    void readGuestCart().then((lines) => { if (active) setGuestLines(lines); }).catch(() => { if (active) setLocalError('Không thể đọc giỏ hàng trên thiết bị.'); });
    return () => { active = false; };
  }, []));
  useEffect(() => {
    if (userId) void readGuestCart().then(setGuestLines).catch(() => setLocalError('Không thể đọc giỏ hàng trên thiết bị.'));
  }, [userId, sync.state]);

  const serverCart = useQuery({ queryKey: ['cart', user?.id], queryFn: () => customerApi.cart.get(), enabled: ready && Boolean(user) });
  const productQueries = useQueries({ queries: guestLines.map((line) => ({
    queryKey: ['guest-cart-product', line.product_slug],
    queryFn: () => customerApi.catalog.productBySlug(line.product_slug),
    enabled: !user || sync.state !== 'idle',
  })) });

  const serverItems = user ? (serverCart.data?.items ?? []).map((item) => ({
    kind: 'server' as const,
    key: `server:${item.id}`,
    itemId: item.id,
    variantId: item.variant_id,
    name: item.product.name,
    image: item.product.image_url,
    color: item.variant.color_name,
    size: item.variant.size_name,
    price: item.variant.price,
    stock: item.variant.stock_quantity,
    quantity: item.quantity,
    active: item.variant.is_active,
  })) : [];
  const localItems = guestLines.map((line, index) => {
    const product = productQueries[index]?.data;
    const variant = product?.variants.find((item) => item.id === line.variant_id);
    return {
      kind: 'guest' as const,
      key: `guest:${line.variant_id}`,
      itemId: line.variant_id,
      variantId: line.variant_id,
      name: product?.name ?? line.product_slug,
      image: product?.images.find((image) => image.is_primary)?.image_url ?? null,
      color: variant?.color.name,
      size: variant?.size.name,
      price: variant?.price,
      stock: variant?.stock_quantity ?? 0,
      quantity: line.quantity,
      active: variant?.is_active ?? false,
    };
  });
  const showLocalItems = !user || sync.state !== 'idle';
  const cartItems = [...serverItems, ...(showLocalItems ? localItems : [])];
  const guestProductLoading = showLocalItems && guestLines.length > 0 && productQueries.some((query) => query.isLoading);
  const guestProductError = showLocalItems && productQueries.some((query) => query.isError);

  const total = cartItems.reduce((sum, item) => sum + Number(item.price ?? 0) * item.quantity, 0);
  const busy = sync.state === 'syncing';

  async function changeQuantity(kind: 'server' | 'guest', itemId: string, quantity: number) {
    try {
      if (kind === 'server' && user) {
        await customerApi.cart.update(itemId, quantity);
        await queryClient.invalidateQueries({ queryKey: ['cart', user.id] });
      } else if (kind === 'guest') {
        const updated = await updateGuestLine(itemId, quantity);
        setGuestLines(updated);
      }
    } catch (error) {
      setLocalError(cartError(error, 'Không thể cập nhật số lượng.'));
    }
  }

  async function removeItem(kind: 'server' | 'guest', itemId: string) {
    try {
      if (kind === 'server' && user) {
        await customerApi.cart.remove(itemId);
        await queryClient.invalidateQueries({ queryKey: ['cart', user.id] });
      } else if (kind === 'guest') {
        setGuestLines(await removeGuestLine(itemId));
      }
    } catch (error) {
      setLocalError(cartError(error, 'Không thể xóa sản phẩm.'));
    }
  }

  if (!ready || serverCart.isLoading && user) return <View style={styles.center}><Text style={styles.muted}>Đang tải giỏ hàng…</Text></View>;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.title}>Giỏ hàng</Text>
      {serverCart.isError && user ? <Text accessibilityRole="alert" style={styles.error}>Không thể tải giỏ hàng. Vui lòng thử lại.</Text> : null}
      {sync.message ? <View style={styles.notice}><Text accessibilityRole="alert" style={styles.error}>{sync.message}</Text>{sync.state !== 'syncing' ? <Pressable accessibilityRole="button" onPress={() => void sync.retry()} style={styles.retry}><Text style={styles.link}>Thử đồng bộ lại</Text></Pressable> : null}</View> : null}
      {Object.entries(sync.conflicts).map(([variantId, message]) => <Text key={variantId} style={styles.conflict}>{message}</Text>)}
      {localError ? <Text accessibilityRole="alert" style={styles.error}>{localError}</Text> : null}
      {guestProductLoading ? <Text accessibilityLiveRegion="polite" style={styles.muted}>Đang tải sản phẩm đã lưu…</Text> : null}
      {guestProductError ? <View style={styles.notice}><Text accessibilityRole="alert" style={styles.error}>Không thể tải thông tin một số sản phẩm trong giỏ.</Text><Pressable accessibilityRole="button" onPress={() => void Promise.all(productQueries.map((query) => query.refetch()))} style={styles.retry}><Text style={styles.link}>Thử tải lại</Text></Pressable></View> : null}
      {!cartItems.length && !guestLines.length ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Giỏ hàng đang trống</Text>
          <Text style={styles.muted}>Khám phá sản phẩm mới nhất từ Threadline Store.</Text>
          <ActionButton title="Xem sản phẩm" onPress={() => router.push({ pathname: '/(tabs)/catalog' })} />
        </View>
      ) : (
        <>
          {cartItems.map((item) => (
            <View key={item.key} style={styles.item}>
              <ProductImage path={item.image} name={item.name} style={styles.image} />
              <View style={styles.itemInfo}>
                <Text style={styles.name}>{item.name}</Text>
                {item.color && item.size ? <Text style={styles.variant}>{item.color} · {item.size}</Text> : null}
                {item.price ? <Text style={styles.price}>{vnd(item.price)}</Text> : null}
                {!item.active || item.stock <= 0 ? <Text accessibilityRole="alert" style={styles.error}>Biến thể này hiện không còn hàng.</Text> : item.quantity > item.stock ? <Text accessibilityRole="alert" style={styles.error}>Chỉ còn {item.stock} sản phẩm.</Text> : null}
                <View style={styles.controls}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Giảm số lượng ${item.name}`} disabled={!item.active || item.quantity <= 1 || busy} onPress={() => void changeQuantity(item.kind, item.itemId, item.quantity - 1)} style={styles.quantityButton}><Minus size={16} color={colors.ink} accessibilityElementsHidden /></Pressable>
                  <Text accessibilityLabel={`Số lượng ${item.quantity}`} style={styles.quantity}>{item.quantity}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Tăng số lượng ${item.name}`} disabled={!item.active || busy || item.quantity >= Math.min(1000, item.stock)} onPress={() => void changeQuantity(item.kind, item.itemId, item.quantity + 1)} style={styles.quantityButton}><Plus size={16} color={colors.ink} accessibilityElementsHidden /></Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Xóa ${item.name} khỏi giỏ`} disabled={busy} onPress={() => void removeItem(item.kind, item.itemId)} style={styles.deleteButton}><Trash2 size={18} color={colors.danger} accessibilityElementsHidden /></Pressable>
                </View>
              </View>
            </View>
          ))}
          <View style={styles.summary}>
            <View style={styles.summaryRow}><Text style={styles.summaryLabel}>Tạm tính</Text><Text style={styles.summaryTotal}>{vnd(total)}</Text></View>
            <Text style={styles.note}>Phí giao hàng và giá cuối cùng được máy chủ xác nhận ở bước thanh toán.</Text>
          </View>
          {user ? <ActionButton title="Tiến hành thanh toán" onPress={() => router.push({ pathname: '/checkout' })} disabled={busy || sync.state !== 'idle' || !serverItems.length || serverItems.some((item) => !item.active || item.stock < item.quantity)} /> : <Link href="/auth/login" asChild><Pressable accessibilityRole="button" style={styles.checkoutButton}><Text style={styles.checkoutText}>Đăng nhập để thanh toán</Text></Pressable></Link>}
          {!user ? <Text style={styles.note}>Giỏ hàng khách được lưu an toàn trên thiết bị này.</Text> : null}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, gap: space.md, padding: space.lg, paddingBottom: space.xl },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: space.lg },
  title: { fontFamily: 'ThreadlineLora', fontSize: 28, color: colors.ink },
  muted: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20 },
  notice: { gap: space.sm, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, padding: space.md },
  retry: { minHeight: 48, justifyContent: 'center' },
  conflict: { color: colors.warning, fontSize: 14 },
  empty: { gap: space.md, paddingTop: space.xl },
  emptyTitle: { color: colors.ink, fontFamily: 'ThreadlineLora', fontSize: 22 },
  item: { flexDirection: 'row', gap: space.md, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line, paddingVertical: space.md },
  image: { width: 76, height: 100, backgroundColor: colors.line },
  itemInfo: { flex: 1, gap: space.xs },
  name: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  variant: { color: colors.muted, fontSize: 14 },
  price: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  controls: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.xs },
  quantityButton: { width: 48, height: 48, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  quantity: { minWidth: 24, textAlign: 'center', color: colors.ink, fontSize: 15 },
  deleteButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', marginLeft: 'auto' },
  summary: { gap: space.sm, borderTopWidth: 1, borderColor: colors.line, paddingTop: space.md },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryLabel: { color: colors.muted, fontSize: 15 },
  summaryTotal: { color: colors.ink, fontSize: 18, fontWeight: '700' },
  note: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  checkoutButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink },
  checkoutText: { color: colors.card, fontSize: 16, fontWeight: '600' },
  link: { color: colors.ink, textDecorationLine: 'underline', fontWeight: '600' },
});
