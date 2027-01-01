import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ProductImage } from '../../components/ProductImage';
import { colors, radii, space } from '../../theme/tokens';
import type { ProductSummary } from '../../types/api';

export function formatPrice(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return value;
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(amount);
}

export function ProductCard({ product, onPress }: { product: ProductSummary; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Xem ${product.name}, ${formatPrice(product.price_min)}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <ProductImage path={product.primary_image_url} name={product.name} style={styles.image} />
      <Text numberOfLines={2} style={styles.name}>{product.name}</Text>
      <Text style={styles.price}>{formatPrice(product.price_min)}{product.price_max !== product.price_min ? ` – ${formatPrice(product.price_max)}` : ''}</Text>
    </Pressable>
  );
}

export function SectionTitle({ eyebrow, title, action }: { eyebrow?: string; title: string; action?: React.ReactNode }) {
  return (
    <View style={styles.sectionHeader}>
      <View>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {action}
    </View>
  );
}

export function InlineStatus({ title, body, onRetry, loading = false }: { title: string; body?: string; onRetry?: () => void; loading?: boolean }) {
  return (
    <View style={styles.status} accessibilityLiveRegion="polite">
      <Text style={styles.statusTitle}>{title}</Text>
      {body ? <Text style={styles.statusBody}>{body}</Text> : null}
      {onRetry ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Tải lại" disabled={loading} onPress={onRetry} style={styles.retry}>
          <Text style={styles.retryText}>{loading ? 'Đang tải…' : 'Thử lại'}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, minWidth: 0, paddingBottom: space.md },
  pressed: { opacity: 0.76 },
  image: { width: '100%', aspectRatio: 3 / 4, backgroundColor: colors.card, borderRadius: radii.sm },
  name: { color: colors.ink, fontSize: 15, fontWeight: '500', lineHeight: 21, marginTop: space.sm },
  price: { color: colors.ink, fontSize: 14, fontVariant: ['tabular-nums'], marginTop: space.xs },
  sectionHeader: { alignItems: 'flex-end', flexDirection: 'row', justifyContent: 'space-between', marginBottom: space.md },
  eyebrow: { color: colors.muted, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase' },
  sectionTitle: { color: colors.ink, fontFamily: 'ThreadlineLora', fontSize: 26, lineHeight: 32, marginTop: space.xs },
  status: { alignItems: 'center', justifyContent: 'center', minHeight: 180, padding: space.lg },
  statusTitle: { color: colors.ink, fontSize: 16, fontWeight: '600', textAlign: 'center' },
  statusBody: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: space.sm, textAlign: 'center' },
  retry: { alignItems: 'center', borderColor: colors.ink, borderRadius: radii.sm, borderWidth: 1, justifyContent: 'center', marginTop: space.md, minHeight: 48, minWidth: 112, paddingHorizontal: space.md },
  retryText: { color: colors.ink, fontSize: 15, fontWeight: '600' },
});
