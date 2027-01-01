import { ActionButton } from '../../src/components/ActionButton';
import { useAuth } from '../../src/features/auth/auth-context';
import { colors, space } from '../../src/theme/tokens';
import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

export default function AccountScreen() {
  const { user, ready, restoreError, retryRestore, signOut } = useAuth();
  const [pending, setPending] = useState(false);
  const [logoutError, setLogoutError] = useState(false);

  async function logout() {
    setPending(true);
    setLogoutError(false);
    try { await signOut(); } catch { setLogoutError(true); } finally { setPending(false); }
  }

  if (!ready) return <View style={styles.center}><Text style={styles.muted}>Đang kiểm tra phiên đăng nhập…</Text></View>;
  if (restoreError) {
    return <View style={styles.content}>
      <Text style={styles.title}>Chưa thể xác minh phiên</Text>
      <Text style={styles.muted}>Hãy kiểm tra kết nối rồi thử lại. Phiên đăng nhập được giữ an toàn trên thiết bị.</Text>
      <ActionButton title="Thử lại" onPress={() => void retryRestore()} />
    </View>;
  }
  if (!user) {
    return (
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.kicker}>TÀI KHOẢN</Text>
        <Text style={styles.title}>Mua sắm theo cách của bạn</Text>
        <Text style={styles.muted}>Đăng nhập để lưu địa chỉ, xem đơn hàng và tiếp tục thanh toán.</Text>
        {logoutError ? <Text accessibilityRole="alert">Không thể xóa phiên đã lưu. Hãy thử đăng xuất lại.</Text> : null}
        {logoutError ? <ActionButton title="Xóa phiên đã lưu" secondary onPress={() => void logout()} loading={pending} /> : null}
        <Link href="/auth/login" asChild><Pressable accessibilityRole="button" style={styles.linkButton}><Text style={styles.linkButtonText}>Đăng nhập</Text></Pressable></Link>
        <Link href="/auth/register" style={styles.inlineLink}>Tạo tài khoản mới</Link>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>TÀI KHOẢN CỦA BẠN</Text>
      <Text style={styles.title}>{user.full_name}</Text>
      <View style={styles.info}><Text style={styles.infoLabel}>Email</Text><Text style={styles.infoValue}>{user.email}</Text></View>
      {user.phone ? <View style={styles.info}><Text style={styles.infoLabel}>Điện thoại</Text><Text style={styles.infoValue}>{user.phone}</Text></View> : null}
      <Link href="/account/profile" asChild><Pressable accessibilityRole="button" style={styles.row}><Text style={styles.rowText}>Hồ sơ cá nhân</Text><Text style={styles.arrow}>›</Text></Pressable></Link>
      <Link href="/account/addresses" asChild><Pressable accessibilityRole="button" style={styles.row}><Text style={styles.rowText}>Sổ địa chỉ</Text><Text style={styles.arrow}>›</Text></Pressable></Link>
      <Link href="/account/orders" asChild><Pressable accessibilityRole="button" style={styles.row}><Text style={styles.rowText}>Đơn hàng của tôi</Text><Text style={styles.arrow}>›</Text></Pressable></Link>
      <ActionButton title="Đăng xuất" secondary onPress={() => void logout()} loading={pending} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, gap: space.md, padding: space.lg, paddingTop: space.xl },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg },
  kicker: { color: colors.muted, fontSize: 12, fontWeight: '600', letterSpacing: 1.4 },
  title: { color: colors.ink, fontFamily: 'ThreadlineLora', fontSize: 29, lineHeight: 38 },
  muted: { color: colors.muted, fontSize: 16, lineHeight: 24 },
  linkButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink, paddingHorizontal: space.lg },
  linkButtonText: { color: colors.card, fontSize: 16, fontWeight: '600' },
  inlineLink: { minHeight: 48, textAlign: 'center', textAlignVertical: 'center', color: colors.ink, textDecorationLine: 'underline', fontSize: 15 },
  info: { gap: space.xs, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, paddingVertical: space.sm },
  infoLabel: { color: colors.muted, fontSize: 13 },
  infoValue: { color: colors.ink, fontSize: 16 },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  rowText: { color: colors.ink, fontSize: 16 },
  arrow: { color: colors.muted, fontSize: 24 },
});
