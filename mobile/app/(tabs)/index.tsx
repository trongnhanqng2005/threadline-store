import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ArrowRight, Search } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getCategories, getProducts, getStorefrontSettings } from '../../src/api/customer-api';
import { InlineStatus, ProductCard, SectionTitle } from '../../src/features/catalog/catalog-ui';
import { ProductImage } from '../../src/components/ProductImage';
import { colors, radii, space } from '../../src/theme/tokens';
import type { Category, ProductSummary } from '../../src/types/api';

function categoryItems(categories: Category[]): Category[] {
  return categories.flatMap((category) => category.children?.length ? category.children : [category]);
}

function ProductRail({ title, products, loading, error, onRetry, onPress, itemWidth }: {
  title: string;
  products?: ProductSummary[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onPress: (slug: string) => void;
  itemWidth: number;
}) {
  if (loading) return <InlineStatus title="Đang tải sản phẩm…" loading />;
  if (error) return <InlineStatus title="Chưa tải được sản phẩm" body="Kiểm tra kết nối rồi thử lại." onRetry={onRetry} />;
  if (!products?.length) return <InlineStatus title="Chưa có sản phẩm phù hợp" body="Danh mục mới sẽ xuất hiện tại đây." />;

  return (
    <View style={styles.productSection}>
      <SectionTitle title={title} />
      <View style={styles.grid}>
        {products.slice(0, 4).map((product) => (
          <View key={product.id} style={[styles.gridItem, { width: itemWidth }]}>
            <ProductCard product={product} onPress={() => onPress(product.slug)} />
          </View>
        ))}
      </View>
    </View>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const settingsQuery = useQuery({ queryKey: ['storefront-settings'], queryFn: getStorefrontSettings });
  const categoriesQuery = useQuery({ queryKey: ['catalog-categories'], queryFn: getCategories });
  const productsQuery = useQuery({
    queryKey: ['catalog-products', 'home-latest'],
    queryFn: () => getProducts({ sort_by: 'created_at', sort_order: 'desc', page: 1, limit: 8 }),
  });
  const products = productsQuery.data?.data ?? [];
  const hero = products[0];
  const categories = categoriesQuery.data ? categoryItems(categoriesQuery.data).slice(0, 6) : [];
  const imageHeight = Math.max(280, Math.min(width - space.lg * 2, 540) * 1.15);
  const gridItemWidth = (width - space.md * 3) / 2;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text testID="storefront-brand" accessibilityRole="header" style={styles.wordmark}>{settingsQuery.data?.store_name ?? 'Threadline'}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Tìm sản phẩm" onPress={() => router.push('/(tabs)/catalog')} style={styles.searchButton}>
            <Search size={22} color={colors.ink} />
          </Pressable>
        </View>

        <View style={styles.hero}>
          <ProductImage path={hero?.primary_image_url} name={hero?.name ?? 'Threadline'} style={[styles.heroImage, { height: imageHeight }]} />
          <Text style={styles.kicker}>BỘ SƯU TẬP MỚI</Text>
          <Text accessibilityRole="header" style={styles.heroTitle}>Mặc theo cách{ '\n' }của bạn.</Text>
          <Text style={styles.heroBody}>Thiết kế tối giản, chọn lựa có chủ đích.</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/(tabs)/catalog')} style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>Khám phá sản phẩm</Text><ArrowRight size={18} color={colors.card} />
          </Pressable>
        </View>

        <View style={styles.categorySection}>
          <SectionTitle eyebrow="Tìm theo danh mục" title="Bắt đầu từ đây" />
          {categoriesQuery.isPending ? <Text style={styles.supportingText}>Đang tải danh mục…</Text> : null}
          {categoriesQuery.isError ? <InlineStatus title="Chưa tải được danh mục" onRetry={() => void categoriesQuery.refetch()} /> : null}
          {!categoriesQuery.isPending && !categoriesQuery.isError && categories.length === 0 ? <Text style={styles.supportingText}>Danh mục đang được cập nhật.</Text> : null}
          <View style={styles.categoryList}>
            {categories.map((category) => (
              <Pressable key={category.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/(tabs)/catalog', params: { category_id: String(category.id) } })} style={styles.categoryButton}>
                <Text style={styles.categoryName}>{category.name}</Text><ArrowRight size={17} color={colors.ink} />
              </Pressable>
            ))}
          </View>
        </View>

        <ProductRail title="Mới về Threadline" products={products} loading={productsQuery.isPending} error={productsQuery.isError} onRetry={() => void productsQuery.refetch()} onPress={(slug) => router.push({ pathname: '/products/[slug]', params: { slug } })} itemWidth={gridItemWidth} />

        {settingsQuery.data?.return_policy ? (
          <View style={styles.policy}>
            <Text style={styles.kicker}>THÔNG TIN CỬA HÀNG</Text>
            <Text style={styles.policyText}>{settingsQuery.data.return_policy}</Text>
            {settingsQuery.data.store_phone ? <Text style={styles.supportingText}>Hỗ trợ: {settingsQuery.data.store_phone}</Text> : null}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.paper, flex: 1 },
  content: { paddingBottom: space.xl },
  header: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.md, paddingVertical: space.sm },
  wordmark: { color: colors.ink, fontFamily: 'ThreadlineLora', fontSize: 26, letterSpacing: 0.6 },
  searchButton: { alignItems: 'center', justifyContent: 'center', minHeight: 48, minWidth: 48 },
  hero: { paddingHorizontal: space.md, paddingTop: space.xs },
  heroImage: { backgroundColor: colors.card, borderRadius: radii.sm, width: '100%' },
  kicker: { color: colors.muted, fontSize: 12, fontWeight: '600', letterSpacing: 1.4, marginTop: space.md },
  heroTitle: { color: colors.ink, fontFamily: 'ThreadlineLora', fontSize: 36, lineHeight: 42, marginTop: space.xs },
  heroBody: { color: colors.muted, fontSize: 16, lineHeight: 24, marginTop: space.sm },
  primaryButton: { alignItems: 'center', backgroundColor: colors.ink, borderRadius: radii.sm, flexDirection: 'row', gap: space.sm, justifyContent: 'center', marginTop: space.md, minHeight: 52, paddingHorizontal: space.lg },
  primaryButtonText: { color: colors.card, fontSize: 15, fontWeight: '600' },
  categorySection: { paddingHorizontal: space.md, paddingTop: space.xl },
  categoryList: { borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth, marginTop: space.sm },
  categoryButton: { alignItems: 'center', borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', justifyContent: 'space-between', minHeight: 52, paddingVertical: space.sm },
  categoryName: { color: colors.ink, fontSize: 16 },
  productSection: { paddingHorizontal: space.md, paddingTop: space.xl },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  gridItem: {},
  policy: { borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth, marginHorizontal: space.md, marginTop: space.lg, paddingTop: space.md },
  policyText: { color: colors.ink, fontFamily: 'ThreadlineLora', fontSize: 19, lineHeight: 27, marginTop: space.sm },
  supportingText: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: space.sm },
});
