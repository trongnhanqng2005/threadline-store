import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getProductBySlug } from '../../src/api/customer-api';
import { customerApi } from '../../src/api/mobile-client';
import { ActionButton } from '../../src/components/ActionButton';
import { ApiError } from '../../src/api/client';
import { useAuth } from '../../src/features/auth/auth-context';
import { PendingCartSyncUnresolvedError, addGuestCartLine } from '../../src/features/cart/guest-cart';
import { InlineStatus, formatPrice } from '../../src/features/catalog/catalog-ui';
import { ProductImage } from '../../src/components/ProductImage';
import { colors, radii, space } from '../../src/theme/tokens';
import type { ProductDetail } from '../../src/types/api';

function productImages(product: ProductDetail | undefined, colorId: number | undefined) {
  if (!product) return [];
  const matching = colorId === undefined ? product.images : product.images.filter((image) => image.color_id === colorId || image.color_id === null);
  return matching.length ? matching : product.images;
}

export default function ProductDetailScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { width } = useWindowDimensions();
  const [colorId, setColorId] = useState<number>();
  const [sizeId, setSizeId] = useState<number>();
  const [imageId, setImageId] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [cartMessage, setCartMessage] = useState<string | null>(null);
  const query = useQuery({ queryKey: ['catalog-product', slug], queryFn: () => getProductBySlug(slug), enabled: Boolean(slug) });
  const product = query.data;
  const selectedColorId = colorId ?? product?.variants[0]?.color.id;
  const colorVariants = product?.variants.filter((variant) => variant.color.id === selectedColorId) ?? [];
  const selectedVariant = colorVariants.find((variant) => variant.size.id === sizeId) ?? colorVariants[0] ?? product?.variants[0];
  const images = useMemo(() => productImages(product, selectedColorId), [product, selectedColorId]);
  const selectedImage = images.find((image) => image.id === imageId) ?? images.find((image) => image.is_primary) ?? images[0];
  const imageHeight = Math.max(360, Math.min(width - space.md * 2, 620) * 1.25);
  const notFound = query.error instanceof ApiError && query.error.status === 404;
  const goBack = () => router.canGoBack() ? router.back() : router.replace('/(tabs)/catalog');

  async function addToCart() {
    if (!product || !selectedVariant || selectedVariant.stock_quantity < 1 || !selectedVariant.is_active || adding) return;
    setAdding(true);
    setCartMessage(null);
    try {
      if (user) {
        await customerApi.cart.add(selectedVariant.id, 1);
        await queryClient.invalidateQueries({ queryKey: ['cart', user.id] });
      } else {
        await addGuestCartLine({ variant_id: selectedVariant.id, product_slug: product.slug, quantity: 1 });
        await queryClient.invalidateQueries({ queryKey: ['guest-cart-product'] });
      }
      setCartMessage('Đã thêm sản phẩm vào giỏ hàng.');
    } catch (error) {
      setCartMessage(error instanceof PendingCartSyncUnresolvedError
        ? 'Hãy thử lại lần đồng bộ giỏ hàng trước khi thêm sản phẩm.'
        : error instanceof ApiError ? error.message : 'Chưa thể thêm sản phẩm. Hãy thử lại.');
    } finally {
      setAdding(false);
    }
  }

  if (query.isPending) {
    return <SafeAreaView style={styles.safe}><InlineStatus title="Đang tải sản phẩm…" loading /></SafeAreaView>;
  }
  if (query.isError || !product) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.errorHeader}>
          <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={goBack} style={styles.backButton}><ArrowLeft size={21} color={colors.ink} /></Pressable>
        </View>
        <InlineStatus
          title={notFound ? 'Không tìm thấy sản phẩm' : 'Chưa tải được sản phẩm'}
          body={notFound ? 'Sản phẩm này không còn được hiển thị.' : 'Kiểm tra kết nối rồi thử lại.'}
          onRetry={notFound ? undefined : () => void query.refetch()}
        />
      </SafeAreaView>
    );
  }

  const uniqueColors = product.variants.filter((variant, index, all) => all.findIndex((item) => item.color.id === variant.color.id) === index);
  const uniqueSizes = colorVariants.filter((variant, index, all) => all.findIndex((item) => item.size.id === variant.size.id) === index);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.nav}>
          <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={goBack} style={styles.backButton}><ArrowLeft size={21} color={colors.ink} /></Pressable>
          <Text numberOfLines={1} style={styles.navTitle}>{product.name}</Text>
          <View style={styles.navSpacer} />
        </View>

        <ProductImage path={selectedImage?.image_url} name={product.name} style={[styles.heroImage, { height: imageHeight, width: width - space.md * 2 }]} />
        {images.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbnailList}>
            {images.map((image, index) => (
              <Pressable key={image.id} accessibilityRole="button" accessibilityLabel={`Ảnh ${index + 1} của ${product.name}`} accessibilityState={{ selected: selectedImage?.id === image.id }} onPress={() => setImageId(image.id)} style={[styles.thumbnailButton, selectedImage?.id === image.id && styles.thumbnailSelected]}>
                <ProductImage path={image.image_url} name={product.name} style={styles.thumbnail} />
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        <View style={styles.details}>
          <Text style={styles.category}>{product.status === 'active' ? 'THREADLINE / SẢN PHẨM' : 'SẢN PHẨM'}</Text>
          <Text testID="product-title" accessibilityRole="header" style={styles.name}>{product.name}</Text>
          <Text style={styles.price}>{selectedVariant ? formatPrice(selectedVariant.price) : `${formatPrice(product.price_min)} – ${formatPrice(product.price_max)}`}</Text>
          {product.description ? <Text style={styles.description}>{product.description}</Text> : null}

          {uniqueColors.length > 0 ? (
            <View style={styles.optionSection}>
              <Text style={styles.optionLabel}>Màu sắc <Text style={styles.optionValue}>{uniqueColors.find((item) => item.color.id === selectedColorId)?.color.name}</Text></Text>
              <View style={styles.colorList}>
                {uniqueColors.map((variant) => {
                  const selected = selectedColorId === variant.color.id;
                  return (
                    <Pressable key={variant.color.id} accessibilityRole="radio" accessibilityLabel={`Màu ${variant.color.name}`} accessibilityState={{ checked: selected }} onPress={() => { setColorId(variant.color.id); setSizeId(undefined); setImageId(undefined); }} style={[styles.colorButton, selected && styles.colorButtonSelected]}>
                      <View style={[styles.colorSwatch, { backgroundColor: variant.color.hex_code }]} />
                      <Text style={styles.colorName}>{variant.color.name}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {uniqueSizes.length > 0 ? (
            <View style={styles.optionSection}>
              <Text style={styles.optionLabel}>Kích cỡ <Text style={styles.optionValue}>{selectedVariant?.size.name}</Text></Text>
              <View style={styles.sizeList}>
                {uniqueSizes.map((variant) => {
                  const selected = selectedVariant?.size.id === variant.size.id;
                  const outOfStock = variant.stock_quantity <= 0;
                  return (
                    <Pressable key={variant.id} accessibilityRole="button" accessibilityLabel={`${variant.size.name}${outOfStock ? ', hết hàng' : ''}`} accessibilityState={{ selected, disabled: !variant.is_active }} disabled={!variant.is_active} onPress={() => setSizeId(variant.size.id)} style={[styles.sizeButton, selected && styles.sizeButtonSelected, !variant.is_active && styles.sizeDisabled]}>
                      <Text style={[styles.sizeText, selected && styles.selectedText]}>{variant.size.name}</Text>
                      {outOfStock ? <Text style={[styles.stockText, selected && styles.selectedText]}>Hết hàng</Text> : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {selectedVariant ? (
            <View style={styles.facts}>
              <View style={styles.factRow}><Text style={styles.factLabel}>Mã sản phẩm</Text><Text style={styles.factValue}>{selectedVariant.sku}</Text></View>
              <View style={styles.factRow}><Text style={styles.factLabel}>Tình trạng</Text><Text style={styles.factValue}>{selectedVariant.stock_quantity > 0 ? 'Còn hàng' : 'Hết hàng'}</Text></View>
            </View>
          ) : <Text style={styles.description}>Sản phẩm hiện chưa có biến thể để chọn.</Text>}
          <View style={styles.cartAction}>
            <ActionButton title={selectedVariant?.stock_quantity ? 'Thêm vào giỏ hàng' : 'Hết hàng'} onPress={() => void addToCart()} disabled={!selectedVariant?.is_active || !selectedVariant?.stock_quantity} loading={adding} />
            {cartMessage ? <Text accessibilityLiveRegion="polite" style={styles.cartMessage}>{cartMessage}</Text> : null}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.paper, flex: 1 },
  content: { paddingBottom: space.xl },
  nav: { alignItems: 'center', flexDirection: 'row', paddingHorizontal: space.sm, minHeight: 52 },
  backButton: { alignItems: 'center', justifyContent: 'center', minHeight: 48, minWidth: 48 },
  navTitle: { color: colors.ink, flex: 1, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  navSpacer: { minWidth: 48 },
  heroImage: { backgroundColor: colors.card, marginHorizontal: space.md, borderRadius: radii.sm },
  thumbnailList: { gap: space.sm, paddingHorizontal: space.md, paddingTop: space.sm },
  thumbnailButton: { borderColor: colors.line, borderRadius: radii.sm, borderWidth: 1, height: 76, overflow: 'hidden', width: 60 },
  thumbnailSelected: { borderColor: colors.ink, borderWidth: 2 },
  thumbnail: { height: '100%', width: '100%' },
  details: { paddingHorizontal: space.md, paddingTop: space.md },
  category: { color: colors.muted, fontSize: 12, fontWeight: '600', letterSpacing: 1.1 },
  name: { color: colors.ink, fontFamily: 'ThreadlineLora', fontSize: 30, lineHeight: 37, marginTop: space.xs },
  price: { color: colors.ink, fontSize: 18, fontVariant: ['tabular-nums'], fontWeight: '600', marginTop: space.sm },
  description: { color: colors.muted, fontSize: 15, lineHeight: 23, marginTop: space.md },
  optionSection: { marginTop: space.lg },
  optionLabel: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  optionValue: { color: colors.muted, fontWeight: '400' },
  colorList: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm },
  colorButton: { alignItems: 'center', borderColor: colors.line, borderRadius: radii.sm, borderWidth: 1, flexDirection: 'row', gap: space.sm, minHeight: 48, paddingHorizontal: space.sm },
  colorButtonSelected: { borderColor: colors.ink },
  colorSwatch: { borderColor: colors.line, borderRadius: radii.full, borderWidth: 1, height: 20, width: 20 },
  colorName: { color: colors.ink, fontSize: 14 },
  sizeList: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm },
  sizeButton: { alignItems: 'center', borderColor: colors.muted, borderRadius: radii.sm, borderWidth: 1, justifyContent: 'center', minHeight: 52, minWidth: 64, paddingHorizontal: space.sm },
  sizeButtonSelected: { backgroundColor: colors.ink, borderColor: colors.ink },
  sizeDisabled: { opacity: 0.55 },
  sizeText: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  stockText: { color: colors.muted, fontSize: 11, marginTop: 2 },
  selectedText: { color: colors.card },
  facts: { borderBottomColor: colors.line, borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth, marginTop: space.lg },
  factRow: { alignItems: 'center', borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', justifyContent: 'space-between', minHeight: 50 },
  factLabel: { color: colors.muted, fontSize: 14 },
  factValue: { color: colors.ink, fontSize: 14, fontVariant: ['tabular-nums'] },
  cartAction: { gap: space.sm, marginTop: space.xl },
  cartMessage: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  errorHeader: { paddingHorizontal: space.sm, paddingTop: space.xs },
});
