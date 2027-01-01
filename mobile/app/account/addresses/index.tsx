import { customerApi } from '../../../src/api/mobile-client';
import { ActionButton } from '../../../src/components/ActionButton';
import { useAuth } from '../../../src/features/auth/auth-context';
import { colors, radii, space } from '../../../src/theme/tokens';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, router } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

export default function AddressesScreen() {
  const queryClient = useQueryClient();
  const { ready, user } = useAuth();
  const addresses = useInfiniteQuery({
    queryKey: ['addresses', user?.id, 'pages'],
    queryFn: ({ pageParam }) => customerApi.addresses.list(pageParam, 20),
    initialPageParam: 1,
    getNextPageParam: ({ pagination }) => pagination.page < pagination.total_pages ? pagination.page + 1 : undefined,
    enabled: ready && !!user,
  });
  const rows = addresses.data?.pages.flatMap((page) => page.data) ?? [];
  const defaultMutation = useMutation({
    mutationFn: (id: string) => customerApi.addresses.setDefault(id),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['addresses'] }); },
  });
  const deleteMutation = useMutation({
    mutationFn: (id: string) => customerApi.addresses.remove(id),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['addresses'] }); },
  });

  function confirmDelete(id: string) {
    Alert.alert('Xóa địa chỉ?', 'Địa chỉ sẽ bị xóa khỏi sổ địa chỉ của bạn.', [
      { text: 'Giữ lại', style: 'cancel' },
      { text: 'Xóa', style: 'destructive', onPress: () => deleteMutation.mutate(id) },
    ]);
  }

  if (!ready) return <Text style={styles.muted}>Đang kiểm tra tài khoản…</Text>;
  if (!user) return <Link href="/auth/login" style={styles.actionText}>Đăng nhập để xem địa chỉ</Link>;
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.title}>Sổ địa chỉ</Text>
      {addresses.isLoading ? <Text accessibilityLiveRegion="polite" style={styles.muted}>Đang tải địa chỉ…</Text> : null}
      {addresses.isError ? <Text accessibilityRole="alert" style={styles.error}>Không thể tải địa chỉ. Hãy thử lại.</Text> : null}
      {addresses.isSuccess && !rows.length ? <Text style={styles.muted}>Bạn chưa lưu địa chỉ giao hàng nào.</Text> : null}
      {rows.map((address) => (
        <View key={address.id} style={styles.card}>
          <View style={styles.cardHead}>
            <Text style={styles.name}>{address.recipient_name}</Text>
            {address.is_default ? <Text style={styles.badge}>MẶC ĐỊNH</Text> : null}
          </View>
          <Text style={styles.address}>{address.street_address}, {address.ward}{address.district ? `, ${address.district}` : ''}, {address.province}</Text>
          <Text style={styles.muted}>{address.recipient_phone}</Text>
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Sửa địa chỉ của ${address.recipient_name}`} onPress={() => router.push(`/account/addresses/${address.id}`)} style={styles.action}><Text style={styles.actionText}>Sửa</Text></Pressable>
            {!address.is_default ? <Pressable accessibilityRole="button" onPress={() => defaultMutation.mutate(address.id)} disabled={defaultMutation.isPending} style={styles.action}><Text style={styles.actionText}>Đặt mặc định</Text></Pressable> : null}
            <Pressable accessibilityRole="button" onPress={() => confirmDelete(address.id)} style={styles.action}><Text style={styles.deleteText}>Xóa</Text></Pressable>
          </View>
        </View>
      ))}
      {addresses.hasNextPage ? <ActionButton title="Xem thêm địa chỉ" secondary loading={addresses.isFetchingNextPage} onPress={() => void addresses.fetchNextPage()} /> : null}
      {defaultMutation.isError || deleteMutation.isError ? <Text accessibilityRole="alert" style={styles.error}>Không thể cập nhật sổ địa chỉ. Hãy thử lại.</Text> : null}
      <ActionButton title="Thêm địa chỉ" onPress={() => router.push('/account/addresses/new')} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.md, padding: space.lg },
  title: { color: colors.ink, fontFamily: 'ThreadlineLora', fontSize: 27 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  error: { color: colors.danger, fontSize: 14 },
  card: { padding: space.md, gap: space.sm, borderWidth: 1, borderColor: colors.line, borderRadius: radii.sm, backgroundColor: colors.card },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  name: { flex: 1, color: colors.ink, fontSize: 16, fontWeight: '600' },
  badge: { color: colors.success, fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  address: { color: colors.ink, fontSize: 15, lineHeight: 22 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.xs },
  action: { minHeight: 48, minWidth: 48, justifyContent: 'center', paddingHorizontal: space.sm },
  actionText: { color: colors.ink, textDecorationLine: 'underline', fontSize: 14, fontWeight: '600' },
  deleteText: { color: colors.danger, textDecorationLine: 'underline', fontSize: 14, fontWeight: '600' },
});
