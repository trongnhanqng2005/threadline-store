import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, SlidersHorizontal } from "lucide-react";
import { StorefrontLayout } from "@/components/layout/storefront-layout";
import { getCategories, getColors, getProducts, getSizes } from "@/features/catalog/api";
import { CatalogMessage, ProductGrid, ProductGridSkeleton } from "@/features/catalog/components/catalog-ui";
import type { Category, ProductFilters } from "@/types/api";

const pageSize = 12;

function flattenCategories(categories: Category[]): Category[] {
  return categories.flatMap((category) => [category, ...(category.children ? flattenCategories(category.children) : [])]);
}

function currentFilters(): ProductFilters {
  const params = new URLSearchParams(window.location.search);
  const sortBy = params.get("sort_by");
  const sortOrder = params.get("sort_order");
  return {
    q: params.get("q") || undefined,
    category_id: params.get("category_id") || undefined,
    color_id: params.get("color_id") || undefined,
    size_id: params.get("size_id") || undefined,
    min_price: params.get("min_price") || undefined,
    max_price: params.get("max_price") || undefined,
    sort_by: sortBy === "name" || sortBy === "price" ? sortBy : "created_at",
    sort_order: sortOrder === "asc" ? "asc" : "desc",
    page: Math.max(1, Number(params.get("page") || 1)),
    limit: pageSize,
  };
}

function pageHref(page: number) {
  const params = new URLSearchParams(window.location.search);
  params.set("page", String(page));
  return `/products?${params.toString()}`;
}

export function CatalogPage() {
  const filters = currentFilters();
  const productsQuery = useQuery({
    queryKey: ["products", filters],
    queryFn: ({ signal }) => getProducts(filters, signal),
    retry: false,
  });
  const categoriesQuery = useQuery({ queryKey: ["categories", "tree"], queryFn: ({ signal }) => getCategories(signal), retry: false });
  const colorsQuery = useQuery({ queryKey: ["colors"], queryFn: ({ signal }) => getColors(signal), retry: false });
  const sizesQuery = useQuery({ queryKey: ["sizes"], queryFn: ({ signal }) => getSizes(signal), retry: false });
  const categories = flattenCategories(categoriesQuery.data || []);
  const selectedCategory = categories.find((category) => String(category.id) === filters.category_id);
  const resultCount = productsQuery.data?.total ?? 0;
  const pageCount = productsQuery.data?.total_pages ?? 0;

  return (
    <StorefrontLayout>
      <section className="pb-12 pt-9 sm:pb-16 sm:pt-14">
        <div className="border-b border-border-subtle pb-8 sm:pb-10">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">THREADLINE · CATALOG</p>
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div>
              <h1 className="font-display text-4xl leading-tight tracking-tight sm:text-5xl lg:text-6xl">Khám phá sản phẩm</h1>
              <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">Tìm món đồ hợp với nhịp sống và cách mặc của bạn.</p>
            </div>
            {selectedCategory ? <p className="text-sm text-muted-foreground">Danh mục: <span className="font-medium text-foreground">{selectedCategory.name}</span></p> : null}
          </div>
        </div>

        <form action="/products" method="get" aria-label="Bộ lọc sản phẩm" className="my-8 border-b border-border-subtle pb-8 sm:my-10 sm:pb-10">
          <div className="mb-5 flex items-center gap-2 text-sm font-semibold"><SlidersHorizontal aria-hidden="true" className="size-4" /> Tìm và lọc</div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="grid gap-2 text-sm font-medium sm:col-span-2 lg:col-span-2">
              Tìm sản phẩm
              <input name="q" type="search" defaultValue={filters.q} placeholder="Tên sản phẩm bạn đang tìm" className="min-h-12 w-full border border-input bg-background px-4 text-base font-normal placeholder:text-muted-foreground/80" />
            </label>
            <label className="grid gap-2 text-sm font-medium">
              Danh mục
              <select name="category_id" defaultValue={filters.category_id || ""} className="min-h-12 w-full border border-input bg-background px-3 text-base font-normal">
                <option value="">Tất cả danh mục</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.parent_id ? `— ${category.name}` : category.name}</option>)}
              </select>
            </label>
            <label className="grid gap-2 text-sm font-medium">
              Màu sắc
              <select name="color_id" defaultValue={filters.color_id || ""} className="min-h-12 w-full border border-input bg-background px-3 text-base font-normal">
                <option value="">Tất cả màu</option>
                {colorsQuery.data?.map((color) => <option key={color.id} value={color.id}>{color.name}</option>)}
              </select>
            </label>
            <label className="grid gap-2 text-sm font-medium">
              Kích cỡ
              <select name="size_id" defaultValue={filters.size_id || ""} className="min-h-12 w-full border border-input bg-background px-3 text-base font-normal">
                <option value="">Tất cả kích cỡ</option>
                {sizesQuery.data?.map((size) => <option key={size.id} value={size.id}>{size.name}</option>)}
              </select>
            </label>
            <label className="grid gap-2 text-sm font-medium">
              Giá từ (₫)
              <input name="min_price" type="number" min="0" step="10000" inputMode="numeric" defaultValue={filters.min_price} placeholder="0" className="min-h-12 w-full border border-input bg-background px-3 text-base font-normal placeholder:text-muted-foreground/80" />
            </label>
            <label className="grid gap-2 text-sm font-medium">
              Giá đến (₫)
              <input name="max_price" type="number" min="0" step="10000" inputMode="numeric" defaultValue={filters.max_price} placeholder="Không giới hạn" className="min-h-12 w-full border border-input bg-background px-3 text-base font-normal placeholder:text-muted-foreground/80" />
            </label>
            <label className="grid gap-2 text-sm font-medium">
              Sắp xếp theo
              <select name="sort_by" defaultValue={filters.sort_by} className="min-h-12 w-full border border-input bg-background px-3 text-base font-normal">
                <option value="created_at">Mới nhất</option>
                <option value="name">Tên sản phẩm</option>
                <option value="price">Giá</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm font-medium">
              Thứ tự
              <select name="sort_order" defaultValue={filters.sort_order} className="min-h-12 w-full border border-input bg-background px-3 text-base font-normal">
                <option value="desc">Giảm dần</option>
                <option value="asc">Tăng dần</option>
              </select>
            </label>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button type="submit" className="inline-flex min-h-12 items-center gap-2 bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-foreground">
              Áp dụng bộ lọc <ArrowRight aria-hidden="true" className="size-4" />
            </button>
            <a href="/products" className="inline-flex min-h-12 items-center px-4 text-sm font-semibold underline underline-offset-4 hover:text-primary">Xóa bộ lọc</a>
          </div>
          {(categoriesQuery.isError || colorsQuery.isError || sizesQuery.isError) ? (
            <p role="status" className="mt-4 text-sm text-destructive">Một số bộ lọc chưa tải được. Danh sách sản phẩm vẫn có thể sử dụng.</p>
          ) : null}
        </form>

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          {productsQuery.isSuccess ? <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{resultCount} sản phẩm{filters.q ? ` phù hợp với “${filters.q}”` : ""}</p> : <span className="text-sm text-muted-foreground">Danh sách sản phẩm</span>}
          {filters.category_id || filters.color_id || filters.size_id || filters.min_price || filters.max_price || filters.q ? <a href="/products" className="text-sm font-medium underline underline-offset-4">Xóa điều kiện lọc</a> : null}
        </div>

        {productsQuery.isPending ? (
          <div role="status"><span className="sr-only">Đang tải sản phẩm.</span><ProductGridSkeleton count={8} /></div>
        ) : productsQuery.isError ? (
          <CatalogMessage title="Chưa tải được danh sách" message="Kết nối catalog đang gặp sự cố. Vui lòng thử lại để tiếp tục xem sản phẩm." onRetry={() => void productsQuery.refetch()} role="alert" />
        ) : productsQuery.data.products.length ? (
          <ProductGrid products={productsQuery.data.products} />
        ) : (
          <CatalogMessage title="Chưa tìm thấy sản phẩm phù hợp" message="Hãy đổi từ khóa hoặc nới rộng điều kiện tìm kiếm để xem thêm lựa chọn." />
        )}

        {pageCount > 1 ? (
          <nav aria-label="Phân trang sản phẩm" className="mt-12 flex items-center justify-center gap-2 sm:mt-16">
            {filters.page! > 1 ? <a href={pageHref(filters.page! - 1)} className="inline-flex min-h-11 items-center gap-2 px-3 text-sm font-medium hover:bg-secondary"><ArrowLeft aria-hidden="true" className="size-4" /> Trước</a> : <span className="inline-flex min-h-11 items-center gap-2 px-3 text-sm text-muted-foreground"><ArrowLeft aria-hidden="true" className="size-4" /> Trước</span>}
            <span className="px-3 text-sm tabular-nums" aria-current="page">Trang {filters.page} / {pageCount}</span>
            {filters.page! < pageCount ? <a href={pageHref(filters.page! + 1)} className="inline-flex min-h-11 items-center gap-2 px-3 text-sm font-medium hover:bg-secondary">Tiếp <ArrowRight aria-hidden="true" className="size-4" /></a> : <span className="inline-flex min-h-11 items-center gap-2 px-3 text-sm text-muted-foreground">Tiếp <ArrowRight aria-hidden="true" className="size-4" /></span>}
          </nav>
        ) : null}
      </section>
    </StorefrontLayout>
  );
}
