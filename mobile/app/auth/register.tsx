import { ApiError } from '../../src/api/client';
import { ActionButton } from '../../src/components/ActionButton';
import { FormField } from '../../src/components/FormField';
import { useAuth } from '../../src/features/auth/auth-context';
import { colors, space } from '../../src/theme/tokens';
import { Link, router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

export default function RegisterScreen() {
  const { register } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setPending(true);
    setError(null);
    try {
      await register({ full_name: fullName.trim(), email: email.trim(), phone: phone.trim() || undefined, password });
      router.replace('/(tabs)/account');
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : cause instanceof Error ? cause.message : 'Không thể tạo tài khoản. Vui lòng thử lại.');
    } finally {
      setPending(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.kicker}>THREADLINE STORE</Text>
      <Text style={styles.title}>Tạo tài khoản</Text>
      <Text style={styles.description}>Thông tin của bạn được lưu và quản lý bởi Threadline Store.</Text>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <FormField label="Họ và tên" value={fullName} onChangeText={setFullName} autoCapitalize="words" />
      <FormField label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" />
      <FormField label="Số điện thoại (không bắt buộc)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <FormField label="Mật khẩu" value={password} onChangeText={setPassword} secureTextEntry />
      <Text style={styles.hint}>Mật khẩu tối thiểu 8 ký tự.</Text>
      <ActionButton title="Tạo tài khoản" onPress={() => void submit()} loading={pending} disabled={!fullName.trim() || !email.trim() || password.length < 8} />
      <Text style={styles.footer}>Đã có tài khoản? <Link href="/auth/login" style={styles.link}>Đăng nhập</Link></Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, gap: space.md, padding: space.lg, paddingTop: space.xl },
  kicker: { color: colors.muted, fontSize: 12, fontWeight: '600', letterSpacing: 1.6 },
  title: { color: colors.ink, fontFamily: 'ThreadlineLora', fontSize: 30, lineHeight: 38 },
  description: { color: colors.muted, fontSize: 16, lineHeight: 24, marginBottom: space.sm },
  error: { color: colors.danger, borderLeftWidth: 2, borderLeftColor: colors.danger, padding: space.md, backgroundColor: colors.card, fontSize: 14 },
  hint: { color: colors.muted, fontSize: 13 },
  footer: { marginTop: space.md, color: colors.muted, textAlign: 'center', fontSize: 15 },
  link: { color: colors.ink, textDecorationLine: 'underline', fontWeight: '600' },
});
