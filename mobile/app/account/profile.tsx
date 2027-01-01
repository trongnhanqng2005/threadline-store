import { ApiError } from '../../src/api/client';
import { customerApi } from '../../src/api/mobile-client';
import { ActionButton } from '../../src/components/ActionButton';
import { FormField } from '../../src/components/FormField';
import { useAuth } from '../../src/features/auth/auth-context';
import { getAccessToken } from '../../src/features/auth/session-store';
import { colors, space } from '../../src/theme/tokens';
import type { CurrentUser } from '../../src/types/api';
import { useMutation } from '@tanstack/react-query';
import { Link } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

export default function ProfileScreen() {
  const { user, ready } = useAuth();
  if (!ready) return <Text style={styles.message}>Đang kiểm tra tài khoản…</Text>;
  if (!user) return <Link href="/auth/login" style={styles.message}>Đăng nhập để xem hồ sơ</Link>;
  return <ProfileForm key={user.id} profile={user} />;
}

function ProfileForm({ profile }: { profile: CurrentUser }) {
  const { updateUser } = useAuth();
  const [name, setName] = useState(profile.full_name);
  const [phone, setPhone] = useState(profile.phone ?? '');
  const mutation = useMutation({
    mutationFn: async () => {
      const token = getAccessToken();
      if (!token) throw new Error('Phiên đăng nhập đã hết hạn.');
      const updated = await customerApi.auth.updateMe({ full_name: name.trim(), phone: phone.trim() || null });
      return { token, updated };
    },
    onSuccess: ({ token, updated }) => updateUser(updated, token),
  });

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Hồ sơ cá nhân</Text>
      {mutation.error ? <Text accessibilityRole="alert" style={styles.error}>{mutation.error instanceof ApiError ? mutation.error.message : 'Không thể lưu thay đổi.'}</Text> : null}
      {mutation.isSuccess ? <Text accessibilityLiveRegion="polite" style={styles.success}>Đã cập nhật hồ sơ.</Text> : null}
      <FormField label="Họ và tên" value={name} onChangeText={setName} autoCapitalize="words" />
      <FormField label="Email" value={profile.email} onChangeText={() => undefined} editable={false} />
      <Text style={styles.hint}>Email không thể thay đổi trong ứng dụng.</Text>
      <FormField label="Số điện thoại" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <ActionButton title="Lưu thay đổi" onPress={() => mutation.mutate()} loading={mutation.isPending} disabled={!name.trim()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, gap: space.md, padding: space.lg },
  title: { color: colors.ink, fontFamily: 'ThreadlineLora', fontSize: 27, marginBottom: space.sm },
  hint: { marginTop: -space.sm, color: colors.muted, fontSize: 13 },
  message: { color: colors.muted, padding: space.lg, fontSize: 16 },
  error: { color: colors.danger, padding: space.md, backgroundColor: colors.card, fontSize: 14 },
  success: { color: colors.success, padding: space.md, backgroundColor: colors.card, fontSize: 14 },
});
