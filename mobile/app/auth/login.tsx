import { ApiError } from '../../src/api/client';
import { ActionButton } from '../../src/components/ActionButton';
import { FormField } from '../../src/components/FormField';
import { useAuth } from '../../src/features/auth/auth-context';
import { colors, space } from '../../src/theme/tokens';
import { Link, router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setPending(true);
    setError(null);
    try {
      await signIn({ email: email.trim(), password, remember_me: remember });
      if (router.canGoBack()) router.back();
      else router.replace('/(tabs)/account');
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : cause instanceof Error ? cause.message : 'Không thể đăng nhập. Vui lòng thử lại.');
    } finally {
      setPending(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.kicker}>THREADLINE STORE</Text>
      <Text style={styles.title}>Chào mừng trở lại</Text>
      <Text style={styles.description}>Đăng nhập để tiếp tục mua sắm và theo dõi đơn hàng.</Text>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <FormField label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" />
      <FormField label="Mật khẩu" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" />
      <View style={styles.rememberRow}>
        <Text style={styles.rememberLabel}>Giữ đăng nhập lâu hơn</Text>
        <Switch accessibilityLabel="Giữ đăng nhập lâu hơn" value={remember} onValueChange={setRemember} trackColor={{ false: colors.line, true: colors.ink }} />
      </View>
      <ActionButton title="Đăng nhập" onPress={() => void submit()} loading={pending} disabled={!email.trim() || !password} />
      <Text style={styles.footer}>Chưa có tài khoản? <Link href="/auth/register" style={styles.link}>Tạo tài khoản</Link></Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, gap: space.md, padding: space.lg, paddingTop: space.xl },
  kicker: { color: colors.muted, fontSize: 12, fontWeight: '600', letterSpacing: 1.6 },
  title: { color: colors.ink, fontFamily: 'ThreadlineLora', fontSize: 30, lineHeight: 38 },
  description: { color: colors.muted, fontSize: 16, lineHeight: 24, marginBottom: space.sm },
  error: { color: colors.danger, borderLeftWidth: 2, borderLeftColor: colors.danger, padding: space.md, backgroundColor: colors.card, fontSize: 14 },
  rememberRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rememberLabel: { color: colors.ink, fontSize: 15 },
  footer: { marginTop: space.md, color: colors.muted, textAlign: 'center', fontSize: 15 },
  link: { color: colors.ink, textDecorationLine: 'underline', fontWeight: '600' },
});
