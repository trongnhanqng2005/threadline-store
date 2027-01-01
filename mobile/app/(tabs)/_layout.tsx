import { Tabs } from 'expo-router';
import { House, ShoppingBag, UserRound } from 'lucide-react-native';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../../src/theme/tokens';

export default function StoreTabs() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: colors.ink,
      tabBarInactiveTintColor: colors.muted,
      tabBarStyle: [styles.tabBar, { height: 62 + insets.bottom, paddingBottom: Math.max(5, insets.bottom) }],
      tabBarLabelStyle: styles.label,
      tabBarItemStyle: styles.item,
    }}>
      <Tabs.Screen name="index" options={{ title: 'Khám phá', tabBarIcon: ({ color, size }) => <House color={color} size={size} accessibilityElementsHidden /> }} />
      <Tabs.Screen name="catalog" options={{ title: 'Sản phẩm', tabBarIcon: ({ color, size }) => <ShoppingBag color={color} size={size} accessibilityElementsHidden /> }} />
      <Tabs.Screen name="cart" options={{ title: 'Giỏ hàng', tabBarIcon: ({ color, size }) => <ShoppingBag color={color} size={size} accessibilityElementsHidden /> }} />
      <Tabs.Screen name="account" options={{ title: 'Tài khoản', tabBarIcon: ({ color, size }) => <UserRound color={color} size={size} accessibilityElementsHidden /> }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: { height: 68, paddingTop: 7, paddingBottom: 5, backgroundColor: colors.paper, borderTopColor: colors.line },
  label: { fontSize: 12, fontWeight: '500' },
  item: { minHeight: 48 },
});
