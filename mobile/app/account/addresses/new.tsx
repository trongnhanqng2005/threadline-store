import { ApiError } from '../../../src/api/client';
import { customerApi } from '../../../src/api/mobile-client';
import { ActionButton } from '../../../src/components/ActionButton';
import { FormField } from '../../../src/components/FormField';
import { useAuth } from '../../../src/features/auth/auth-context';
import { colors, space } from '../../../src/theme/tokens';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

export default function AddressFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { ready, user } = useAuth();
  if (!ready) return <Text style={styles.hint}>Đang kiểm tra tài khoản…</Text>;
  if (!user) return <Link href="/auth/login" style={styles.hint}>Đăng nhập để quản lý địa chỉ</Link>;
  return <AddressForm key={`${user.id}:${id ?? 'new'}`} id={id} userId={user.id} />;
}

function AddressForm({ id, userId }: { id?: string; userId: string }) {
  const editing = Boolean(id);
  const queryClient = useQueryClient();
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const [ward, setWard] = useState('');
  const [streetAddress, setStreetAddress] = useState('');
  const addressQuery = useQuery({ queryKey: ['address', userId, id], queryFn: () => customerApi.addresses.get(id!), enabled: editing, staleTime: Infinity });
  useEffect(() => {
    if (!addressQuery.data) return;
    const address = addressQuery.data;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setRecipientName(address.recipient_name);
      setRecipientPhone(address.recipient_phone);
      setProvince(address.province);
      setDistrict(address.district ?? '');
      setWard(address.ward);
      setStreetAddress(address.street_address);
    });
    return () => { active = false; };
  }, [addressQuery.data]);
  const mutation = useMutation({
    mutationFn: () => {
      const input = { recipient_name: recipientName.trim(), recipient_phone: recipientPhone.trim(), province: province.trim(), district: district.trim() || null, ward: ward.trim(), street_address: streetAddress.trim(), is_default: addressQuery.data?.is_default ?? false };
      return editing ? customerApi.addresses.update(id!, input) : customerApi.addresses.create(input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['addresses'] });
      void queryClient.invalidateQueries({ queryKey: ['address', userId, id] });
      if (router.canGoBack()) router.back();
      else router.replace('/account/addresses');
    },
  });

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>{editing ? 'Sửa địa chỉ' : 'Thêm địa chỉ'}</Text>
      {addressQuery.isLoading ? <Text accessibilityLiveRegion="polite" style={styles.hint}>Đang tải địa chỉ…</Text> : null}
      {addressQuery.isError ? <Text accessibilityRole="alert" style={styles.error}>Không thể tải địa chỉ.</Text> : null}
      {mutation.error ? <Text accessibilityRole="alert" style={styles.error}>{mutation.error instanceof ApiError ? mutation.error.message : 'Không thể lưu địa chỉ.'}</Text> : null}
      <FormField label="Người nhận" value={recipientName} onChangeText={setRecipientName} autoCapitalize="words" />
      <FormField label="Số điện thoại" value={recipientPhone} onChangeText={setRecipientPhone} keyboardType="phone-pad" />
      <FormField label="Tỉnh / thành phố" value={province} onChangeText={setProvince} autoCapitalize="words" />
      <FormField label="Quận / huyện (không bắt buộc)" value={district} onChangeText={setDistrict} autoCapitalize="words" />
      <FormField label="Phường / xã" value={ward} onChangeText={setWard} autoCapitalize="words" />
      <FormField label="Địa chỉ đường phố" value={streetAddress} onChangeText={setStreetAddress} autoCapitalize="words" />
      <ActionButton title="Lưu địa chỉ" onPress={() => mutation.mutate()} loading={mutation.isPending || addressQuery.isLoading} disabled={!recipientName.trim() || !recipientPhone.trim() || !province.trim() || !ward.trim() || !streetAddress.trim() || addressQuery.isError} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.md, padding: space.lg },
  title: { color: colors.ink, fontFamily: 'ThreadlineLora', fontSize: 27, marginBottom: space.sm },
  error: { color: colors.danger, fontSize: 14 },
  hint: { color: colors.muted, fontSize: 14 },
});
