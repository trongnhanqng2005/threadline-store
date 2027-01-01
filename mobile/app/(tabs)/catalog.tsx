import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Search, SlidersHorizontal, X } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getCategories, getColors, getProducts, getSizes } from '../../src/api/customer-api';
import type { ProductQuery } from '../../src/api/customer-api';
import { InlineStatus, ProductCard } from '../../src/features/catalog/catalog-ui';
import { colors, radii, space } from '../../src/theme/tokens';
import type { Category, ProductSummary } from '../../src/types/api';

type SortOption = { label: string; sort_by: ProductQuery['sort_by']; sort_order: ProductQuery['sort_order'] };
const sortOptions: SortOption[] = [
  { label: 'Mới nhất', sort_by: 'created_at', sort_order: 'desc' },
  { label: 'Tên A–Z', sort_by: 'name', sort_order: 'asc' },
  { label: 'Giá thấp', sort_by: 'price', sort_order: 'asc' },
];

function flattenCategories(categories: Category[]): Category[] {
  return categories.flatMap((category) => category.children?.length ? [category, ...category.children] : [category]);
}

function FilterChip({ label, selected, onPress, accessibilityLabel }: { label: string; selected: boolean; onPress: () => void; accessibilityLabel?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} accessibilityState={{ selected }} onPress={onPress} style={[styles.chip, selected && styles.chipSelected]}>
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

export default function CatalogScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ category_id?: string }>();
  const routeCategoryId = params.category_id ? Number(params.category_id) : undefined;
  const categoryId = routeCategoryId !== undefined && Number.isSafeInteger(routeCategoryId) && routeCategoryId > 0 ? routeCategoryId : undefined;
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [colorId, setColorId] = useState<number | undefined>();
  const [sizeId, setSizeId] = useState<number | undefined>();
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [appliedMinPrice, setAppliedMinPrice] = useState('');
  const [appliedMaxPrice, setAppliedMaxPrice] = useState('');
  const [sort, setSort] = useState<SortOption>(sortOptions[0]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [pageState, setPageState] = useState({ key: '', page: 1 });

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const categoriesQuery = useQuery({ queryKey: ['catalog-categories'], queryFn: getCategories });
  const colorsQuery = useQuery({ queryKey: ['catalog-colors'], queryFn: getColors });
  const sizesQuery = useQuery({ queryKey: ['catalog-sizes'], queryFn: getSizes });
  const filterKey = JSON.stringify({ search, categoryId, colorId, sizeId, appliedMinPrice, appliedMaxPrice, sort });
  const page = pageState.key === filterKey ? pageState.page : 1;
  const query = useMemo<ProductQuery>(() => ({
    q: search || undefined,
    category_id: categoryId,
    color_id: colorId,
    size_id: sizeId,
    min_price: appliedMinPrice || undefined,
    max_price: appliedMaxPrice || undefined,
    sort_by: sort.sort_by,
    sort_order: sort.sort_order,
    page,
    limit: 20,
  }), [appliedMaxPrice, appliedMinPrice, categoryId, colorId, page, search, sizeId, sort]);
  const productsQuery = useQuery({ queryKey: ['catalog-products', query], queryFn: () => getProducts(query) });
  const categoryItems = categoriesQuery.data ? flattenCategories(categoriesQuery.data) : [];
  const products = productsQuery.data?.data ?? [];
  const activeFilterCount = Number(categoryId !== undefined) + Number(colorId !== undefined) + Number(sizeId !== undefined) + Number(Boolean(appliedMinPrice || appliedMaxPrice));

  function clearFilters() {
    router.setParams({ category_id: undefined });
    setColorId(undefined);
    setSizeId(undefined);
    setMinPrice('');
    setMaxPrice('');
    setAppliedMinPrice('');
    setAppliedMaxPrice('');
  }

  function applyPriceRange() {
    const clean = (value: string) => value.replace(/[^\d]/g, '');
    setAppliedMinPrice(clean(minPrice));
    setAppliedMaxPrice(clean(maxPrice));
  }

  function selectCategory(id: number | undefined) {
    router.setParams({ category_id: id === undefined ? undefined : String(id) });
  }

  function goToPage(nextPage: number) {
    setPageState({ key: filterKey, page: nextPage });
  }

  function renderProduct({ item, index }: { item: ProductSummary; index: number }) {
    return (
      <View style={[styles.productCell, index % 2 === 0 ? styles.leftCell : styles.rightCell]}>
        <ProductCard product={item} onPress={() => router.push({ pathname: '/products/[slug]', params: { slug: item.slug } })} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>Sản phẩm</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={filtersOpen ? 'Đóng bộ lọc' : 'Mở bộ lọc'} accessibilityState={{ expanded: filtersOpen }} onPress={() => setFiltersOpen(!filtersOpen)} style={styles.filterToggle}>
          {filtersOpen ? <X size={20} color={colors.ink} /> : <SlidersHorizontal size={20} color={colors.ink} />}
          <Text style={styles.filterToggleText}>{activeFilterCount ? `Lọc (${activeFilterCount})` : 'Lọc'}</Text>
        </Pressable>
      </View>

      <View style={styles.searchBox}>
        <Search size={19} color={colors.muted} />
        <TextInput
          testID="catalog-search"
          accessibilityLabel="Tìm kiếm sản phẩm"
          autoCapitalize="none"
          onChangeText={setSearchInput}
          placeholder="Tìm tên sản phẩm"
          placeholderTextColor={colors.muted}
          returnKeyType="search"
          style={styles.searchInput}
          value={searchInput}
        />
        {searchInput ? <Pressable accessibilityRole="button" accessibilityLabel="Xóa tìm kiếm" onPress={() => setSearchInput('')} style={styles.clearSearch}><X size={18} color={colors.ink} /></Pressable> : null}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.sortBar} contentContainerStyle={styles.sortList}>
        {sortOptions.map((option) => <FilterChip key={option.label} label={option.label} selected={sort.label === option.label} onPress={() => setSort(option)} />)}
      </ScrollView>

      {filtersOpen ? (
        <View style={styles.filters}>
          <Text style={styles.filterLabel}>Danh mục</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipList}>
            <FilterChip label="Tất cả" selected={categoryId === undefined} onPress={() => selectCategory(undefined)} />
            {categoryItems.map((category) => <FilterChip key={category.id} label={category.name} selected={categoryId === category.id} onPress={() => selectCategory(categoryId === category.id ? undefined : category.id)} />)}
          </ScrollView>
          {categoriesQuery.isError ? <Text style={styles.filterError}>Không tải được danh mục.</Text> : null}

          <Text style={styles.filterLabel}>Màu sắc</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipList}>
            <FilterChip label="Tất cả" selected={colorId === undefined} onPress={() => setColorId(undefined)} />
            {colorsQuery.data?.map((color) => <FilterChip key={color.id} label={color.name} selected={colorId === color.id} onPress={() => setColorId(colorId === color.id ? undefined : color.id)} accessibilityLabel={`Màu ${color.name}${colorId === color.id ? ', đã chọn' : ''}`} />)}
          </ScrollView>
          {colorsQuery.isError ? <Text style={styles.filterError}>Không tải được màu sắc.</Text> : null}

          <Text style={styles.filterLabel}>Kích cỡ</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipList}>
            <FilterChip label="Tất cả" selected={sizeId === undefined} onPress={() => setSizeId(undefined)} />
            {sizesQuery.data?.map((size) => <FilterChip key={size.id} label={size.name} selected={sizeId === size.id} onPress={() => setSizeId(sizeId === size.id ? undefined : size.id)} />)}
          </ScrollView>
          {sizesQuery.isError ? <Text style={styles.filterError}>Không tải được kích cỡ.</Text> : null}

          <Text style={styles.filterLabel}>Khoảng giá (₫)</Text>
          <View style={styles.priceRow}>
            <TextInput accessibilityLabel="Giá thấp nhất" keyboardType="number-pad" onChangeText={setMinPrice} placeholder="Từ" placeholderTextColor={colors.muted} style={styles.priceInput} value={minPrice} />
            <Text style={styles.priceDash}>—</Text>
            <TextInput accessibilityLabel="Giá cao nhất" keyboardType="number-pad" onChangeText={setMaxPrice} placeholder="Đến" placeholderTextColor={colors.muted} style={styles.priceInput} value={maxPrice} />
            <Pressable accessibilityRole="button" onPress={applyPriceRange} style={styles.applyPrice}><Text style={styles.applyPriceText}>Áp dụng</Text></Pressable>
          </View>
          <Pressable accessibilityRole="button" onPress={clearFilters} style={styles.resetButton}><Text style={styles.resetText}>Xóa bộ lọc</Text></Pressable>
        </View>
      ) : null}

      <View style={styles.resultLine}>
        <Text style={styles.resultText}>{productsQuery.data ? `${productsQuery.data.pagination.total} sản phẩm` : 'Đang tải danh sách…'}</Text>
      </View>

      {productsQuery.isPending ? <InlineStatus title="Đang tải sản phẩm…" loading /> : null}
      {productsQuery.isError ? <InlineStatus title="Chưa tải được danh sách" body="Kiểm tra kết nối rồi thử lại." onRetry={() => void productsQuery.refetch()} /> : null}
      {!productsQuery.isPending && !productsQuery.isError && products.length === 0 ? <InlineStatus title="Chưa tìm thấy sản phẩm" body="Thử từ khóa khác hoặc xóa một vài bộ lọc." onRetry={activeFilterCount ? clearFilters : undefined} /> : null}
      {!productsQuery.isPending && !productsQuery.isError && products.length > 0 ? (
        <>
          <FlatList
            key="catalog-grid-2"
            style={styles.grid}
            data={products}
            keyExtractor={(item) => item.id}
            numColumns={2}
            renderItem={renderProduct}
            contentContainerStyle={styles.listContent}
            columnWrapperStyle={styles.row}
            showsVerticalScrollIndicator={false}
          />
          {productsQuery.data && productsQuery.data.pagination.total_pages > 1 ? (
            <View style={styles.pagination} accessibilityRole="summary" accessibilityLabel={`Trang ${page} trên ${productsQuery.data.pagination.total_pages}`}>
              <Pressable accessibilityRole="button" accessibilityLabel="Trang trước" accessibilityState={{ disabled: page <= 1 }} disabled={page <= 1 || productsQuery.isFetching} onPress={() => goToPage(page - 1)} style={[styles.pageButton, (page <= 1 || productsQuery.isFetching) && styles.pageButtonDisabled]}>
                <Text style={styles.pageButtonText}>Trước</Text>
              </Pressable>
              <Text accessibilityLiveRegion="polite" style={styles.pageLabel}>Trang {page} / {productsQuery.data.pagination.total_pages}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Trang sau" accessibilityState={{ disabled: page >= productsQuery.data.pagination.total_pages }} disabled={page >= productsQuery.data.pagination.total_pages || productsQuery.isFetching} onPress={() => goToPage(page + 1)} style={[styles.pageButton, (page >= productsQuery.data.pagination.total_pages || productsQuery.isFetching) && styles.pageButtonDisabled]}>
                <Text style={styles.pageButtonText}>Sau</Text>
              </Pressable>
            </View>
          ) : null}
        </>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.paper, flex: 1 },
  header: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.md, paddingTop: space.xs },
  title: { color: colors.ink, fontFamily: 'serif', fontSize: 29 },
  filterToggle: { alignItems: 'center', flexDirection: 'row', gap: space.xs, justifyContent: 'center', minHeight: 48, paddingHorizontal: space.sm },
  filterToggleText: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  searchBox: { alignItems: 'center', backgroundColor: colors.card, borderColor: colors.muted, borderRadius: radii.sm, borderWidth: 1, flexDirection: 'row', marginHorizontal: space.md, marginTop: space.md, minHeight: 50, paddingHorizontal: space.md },
  searchInput: { color: colors.ink, flex: 1, fontSize: 16, minHeight: 48, paddingHorizontal: space.sm },
  clearSearch: { alignItems: 'center', justifyContent: 'center', minHeight: 44, minWidth: 44 },
  sortList: { gap: space.sm, paddingHorizontal: space.md, paddingVertical: space.sm },
  sortBar: { flexGrow: 0, flexShrink: 0 },
  chipList: { gap: space.sm, paddingRight: space.md },
  chip: { alignItems: 'center', backgroundColor: colors.card, borderColor: colors.muted, borderRadius: radii.sm, borderWidth: 1, justifyContent: 'center', minHeight: 48, paddingHorizontal: space.md },
  chipSelected: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { color: colors.ink, fontSize: 14 },
  chipTextSelected: { color: colors.card, fontWeight: '600' },
  filters: { borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth, paddingBottom: space.md, paddingLeft: space.md, paddingTop: space.xs },
  filterLabel: { color: colors.ink, fontSize: 14, fontWeight: '600', marginBottom: space.xs, marginTop: space.sm },
  filterError: { color: colors.danger, fontSize: 13, marginTop: space.xs },
  priceRow: { alignItems: 'center', flexDirection: 'row', gap: space.sm, paddingRight: space.md },
  priceInput: { backgroundColor: colors.card, borderColor: colors.muted, borderRadius: radii.sm, borderWidth: 1, color: colors.ink, flex: 1, fontSize: 15, minHeight: 48, paddingHorizontal: space.sm },
  priceDash: { color: colors.muted },
  applyPrice: { alignItems: 'center', backgroundColor: colors.ink, borderRadius: radii.sm, justifyContent: 'center', minHeight: 48, paddingHorizontal: space.sm },
  applyPriceText: { color: colors.card, fontSize: 13, fontWeight: '600' },
  resetButton: { alignItems: 'center', alignSelf: 'flex-start', justifyContent: 'center', marginTop: space.sm, minHeight: 48, paddingHorizontal: space.sm },
  resetText: { color: colors.ink, fontSize: 14, textDecorationLine: 'underline' },
  resultLine: { paddingHorizontal: space.md, paddingVertical: space.sm },
  resultText: { color: colors.muted, fontSize: 13 },
  listContent: { paddingHorizontal: space.md, paddingBottom: space.xl },
  grid: { flex: 1 },
  row: { gap: space.md },
  productCell: { flex: 1, minWidth: 0 },
  leftCell: {},
  rightCell: {},
  pagination: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.md, paddingBottom: space.lg },
  pageButton: { alignItems: 'center', borderColor: colors.muted, borderRadius: radii.sm, borderWidth: 1, justifyContent: 'center', minHeight: 48, minWidth: 96, paddingHorizontal: space.md },
  pageButtonDisabled: { opacity: 0.45 },
  pageButtonText: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  pageLabel: { color: colors.ink, fontSize: 14, fontVariant: ['tabular-nums'] },
});
