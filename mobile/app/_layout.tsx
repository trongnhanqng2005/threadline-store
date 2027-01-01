import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { AuthProvider } from '../src/features/auth/auth-context';
import { CartSyncProvider } from '../src/features/cart/cart-sync';
import { colors } from '../src/theme/tokens';

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ ThreadlineLora: require('../assets/fonts/lora-variable.ttf') });
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, retry: 1, refetchOnReconnect: true },
      mutations: { retry: 0 },
    },
  }));

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <CartSyncProvider>
            <StatusBar style="dark" />
            <Stack screenOptions={{
              headerStyle: { backgroundColor: colors.paper },
              headerTintColor: colors.ink,
              headerTitleStyle: { fontWeight: '600', fontFamily: fontsLoaded ? 'ThreadlineLora' : undefined },
              contentStyle: { backgroundColor: colors.paper },
            }}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="products/[slug]" options={{ headerShown: false }} />
              <Stack.Screen name="auth/login" options={{ title: 'Đăng nhập', presentation: 'modal' }} />
              <Stack.Screen name="auth/register" options={{ title: 'Tạo tài khoản', presentation: 'modal' }} />
              <Stack.Screen name="checkout" options={{ title: 'Thanh toán' }} />
              <Stack.Screen name="account/profile" options={{ title: 'Hồ sơ' }} />
              <Stack.Screen name="account/addresses/index" options={{ title: 'Địa chỉ' }} />
              <Stack.Screen name="account/addresses/new" options={{ title: 'Địa chỉ mới' }} />
              <Stack.Screen name="account/addresses/[id]" options={{ title: 'Sửa địa chỉ' }} />
              <Stack.Screen name="account/orders/index" options={{ title: 'Đơn hàng' }} />
              <Stack.Screen name="account/orders/[id]/index" options={{ title: 'Đơn hàng' }} />
              <Stack.Screen name="account/orders/[id]/payment" options={{ title: 'Thanh toán PayOS' }} />
            </Stack>
          </CartSyncProvider>
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
