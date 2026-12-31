import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, SlidersHorizontal, X } from "lucide-react";
import { StorefrontLayout } from "@/components/layout/storefront-layout";
import { getCategories, getColors, getProducts, getSizes } from "@/features/catalog/api";
import { CatalogMessage, ProductGrid, ProductGridSkeleton } from "@/features/catalog/components/catalog-ui";
import type { Category, Color, ProductFilters, Size } from "@/types/api";

const pageSize = 8;

type FilterDraft = {
  q: string;
  category_id: string;
  color_id: string;
  size_id: string;
  min_price: string;
  max_price: string;
  sort_by: string;
  sort_order: string;
};

function flattenCategories(categories: Category[]): Category[] {
  return categories.flatMap((category) => [category, ...(category.children ? flattenCategories(category.children) : [])]);
}

function currentFilters(): ProductFilters {
  const params = new URLSearchParams(window.location.search);
  const sortBy = params.get("sort_by");
  const sortOrder = params.get("sort_order");
  const requestedPage = Number(params.get("page") || 1);
  const requestedLimit = Number(params.get("limit") || pageSize);

  return {
    q: params.get("q") || undefined,
    category_id: params.get("category_id") || undefined,
    color_id: params.get("color_id") || undefined,
    size_id: params.get("size_id") || undefined,
    min_price: params.get("min_price") || undefined,
    max_price: params.get("max_price") || undefined,
    sort_by: sortBy === "name" || sortBy === "price" ? sortBy : "created_at",
    sort_order: sortOrder === "asc" ? "asc" : "desc",
    page: Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1,
    limit: Number.isInteger(requestedLimit) && requestedLimit >= 1 && requestedLimit <= 100 ? requestedLimit : pageSize,
  };
}

function pageHref(page: number) {
  const params = new URLSearchParams(window.location.search);
  params.set("page", String(page));
  return "/products?" + params.toString();
}

function CatalogFiltersForm({
  filters,
  draft,
  onFieldChange,
  categories,
  colors,
  sizes,
  optionsUnavailable,
}: {
  filters: ProductFilters;
  draft: FilterDraft;
  onFieldChange: (name: keyof FilterDraft, value: string) => void;
  categories: Category[];
  colors: Color[];
  sizes: Size[];
  optionsUnavailable: boolean;
}) {
  return (
    <form action="/products" method="get" aria-label="Bộ lọc sản phẩm">
      <input type="hidden" name="limit" value={filters.limit} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="grid gap-2 text-sm font-medium sm:col-span-2">
          Tìm sản phẩm
          <input name="q" type="search" value={draft.q} onChange={(event) => onFieldChange("q", event.target.value)} placeholder="Tên sản phẩm bạn đang tìm" className="min-h-12 w-full border border-input bg-background px-4 text-base font-normal placeholder:text-muted-foreground" />
        </label>
        <label className="grid gap-2 text-sm font-medium">
          Danh mục
          <select name="category_id" value={draft.category_id} onChange={(event) => onFieldChange("category_id", event.target.value)} className="min-h-12 w-full border border-input bg-background px-3 text-base font-normal">
            <option value="">Tất cả danh mục</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.parent_id ? "— " + category.name : category.name}</option>)}
          </select>
        </label>
        <label className="grid gap-2 text-sm font-medium">
          Màu sắc
          <select name="color_id" value={draft.color_id} onChange={(event) => onFieldChange("color_id", event.target.value)} className="min-h-12 w-full border border-input bg-background px-3 text-base font-normal">
            <option value="">Tất cả màu</option>
            {colors.map((color) => <option key={color.id} value={color.id}>{color.name}</option>)}
          </select>
        </label>
        <label className="grid gap-2 text-sm font-medium">
          Kích cỡ
          <select name="size_id" value={draft.size_id} onChange={(event) => onFieldChange("size_id", event.target.value)} className="min-h-12 w-full border border-input bg-background px-3 text-base font-normal">
            <option value="">Tất cả kích cỡ</option>
            {sizes.map((size) => <option key={size.id} value={size.id}>{size.name}</option>)}
          </select>
        </label>
        <label className="grid gap-2 text-sm font-medium">
          Giá từ (₫)
          <input name="min_price" type="number" min="0" step="10000" inputMode="numeric" value={draft.min_price} onChange={(event) => onFieldChange("min_price", event.target.value)} placeholder="0" className="min-h-12 w-full border border-input bg-background px-3 text-base font-normal placeholder:text-muted-foreground" />
        </label>
        <label className="grid gap-2 text-sm font-medium">
          Giá đến (₫)
          <input name="max_price" type="number" min="0" step="10000" inputMode="numeric" value={draft.max_price} onChange={(event) => onFieldChange("max_price", event.target.value)} placeholder="Không giới hạn" className="min-h-12 w-full border border-input bg-background px-3 text-base font-normal placeholder:text-muted-foreground" />
        </label>
        <label className="grid gap-2 text-sm font-medium">
          Sắp xếp theo
          <select name="sort_by" value={draft.sort_by} onChange={(event) => onFieldChange("sort_by", event.target.value)} className="min-h-12 w-full border border-input bg-background px-3 text-base font-normal">
            <option value="created_at">Mới nhất</option>
            <option value="name">Tên sản phẩm</option>
            <option value="price">Giá</option>
          </select>
        </label>
        <label className="grid gap-2 text-sm font-medium">
          Thứ tự
          <select name="sort_order" value={draft.sort_order} onChange={(event) => onFieldChange("sort_order", event.target.value)} className="min-h-12 w-full border border-input bg-background px-3 text-base font-normal">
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
      {optionsUnavailable ? <p role="status" className="mt-4 text-sm text-destructive">Một số bộ lọc chưa tải được. Danh sách sản phẩm vẫn có thể sử dụng.</p> : null}
    </form>
  );
}

export function CatalogPage() {
  const filters = currentFilters();
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [draft, setDraft] = useState<FilterDraft>(() => ({
    q: filters.q || "",
    category_id: filters.category_id || "",
    color_id: filters.color_id || "",
    size_id: filters.size_id || "",
    min_price: filters.min_price || "",
    max_price: filters.max_price || "",
    sort_by: filters.sort_by || "created_at",
    sort_order: filters.sort_order || "desc",
  }));
  const filterDialogRef = useRef<HTMLDialogElement>(null);
  const productsQuery = useQuery({
    queryKey: ["products", filters],
    queryFn: ({ signal }) => getProducts(filters, signal),
    retry: false,
  });
  const categoriesQuery = useQuery({ queryKey: ["categories", "tree"], queryFn: ({ signal }) => getCategories(signal), retry: false });
  const colorsQuery = useQuery({ queryKey: ["colors"], queryFn: ({ signal }) => getColors(signal), retry: false });
  const sizesQuery = useQuery({ queryKey: ["sizes"], queryFn: ({ signal }) => getSizes(signal), retry: false });
  const categories = flattenCategories(categoriesQuery.data || []);
  const colors = colorsQuery.data || [];
  const sizes = sizesQuery.data || [];
  const selectedCategory = categories.find((category) => String(category.id) === filters.category_id);
  const resultCount = productsQuery.data?.total ?? 0;
  const pageCount = productsQuery.data?.total_pages ?? 0;
  const optionsUnavailable = categoriesQuery.isError || colorsQuery.isError || sizesQuery.isError;

  useEffect(() => {
    if (!mobileFiltersOpen) return;
    const dialog = filterDialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();

    const desktopViewport = window.matchMedia("(min-width: 1024px)");
    function closeAtDesktop() {
      const currentDialog = filterDialogRef.current;
      if (desktopViewport.matches && currentDialog?.open) currentDialog.close();
    }
    desktopViewport.addEventListener("change", closeAtDesktop);
    return () => desktopViewport.removeEventListener("change", closeAtDesktop);
  }, [mobileFiltersOpen]);

  function openFilters() {
    setMobileFiltersOpen(true);
  }

  function closeFilters() {
    filterDialogRef.current?.close();
    setMobileFiltersOpen(false);
  }

  function updateDraft(name: keyof FilterDraft, value: string) {
    setDraft((current) => ({ ...current, [name]: value }));
  }

  return (
    <StorefrontLayout editorial>
      <section className="catalog-editorial pb-12 pt-9 sm:pb-16 sm:pt-14">
        <div className="border-b border-border-subtle pb-7 sm:pb-8">
          <p className="catalog-editorial-eyebrow mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">THREADLINE · CATALOG</p>
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div>
              <h1 className="font-display text-4xl leading-tight tracking-tight sm:text-5xl lg:text-6xl">Khám phá sản phẩm</h1>
              <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">Tìm món đồ hợp với nhịp sống và cách mặc của bạn.</p>
            </div>
            {selectedCategory ? <p className="text-sm text-muted-foreground">Danh mục: <span className="font-medium text-foreground">{selectedCategory.name}</span></p> : null}
          </div>
        </div>

        <div className="my-7 flex items-center justify-between gap-4 lg:hidden">
          <p className="text-sm font-medium">Tìm theo dáng mặc</p>
          <button
            type="button"
            aria-haspopup="dialog"
            aria-controls="mobile-catalog-filters"
            aria-expanded={mobileFiltersOpen}
            onClick={openFilters}
            className="inline-flex min-h-12 items-center gap-2 border border-input px-4 text-sm font-semibold"
          >
            <SlidersHorizontal aria-hidden="true" className="size-4" /> Bộ lọc
          </button>
        </div>

        <div className="my-8 hidden border-b border-border-subtle pb-8 lg:my-8 lg:block lg:pb-8">
          <div className="mb-5 flex items-center gap-2 text-sm font-semibold"><SlidersHorizontal aria-hidden="true" className="size-4" /> Tìm và lọc</div>
          <CatalogFiltersForm filters={filters} draft={draft} onFieldChange={updateDraft} categories={categories} colors={colors} sizes={sizes} optionsUnavailable={optionsUnavailable} />
        </div>

        {mobileFiltersOpen ? <dialog
          id="mobile-catalog-filters"
          ref={filterDialogRef}
          aria-labelledby="mobile-catalog-filters-title"
          onClose={() => setMobileFiltersOpen(false)}
          onClick={(event) => { if (event.target === event.currentTarget) closeFilters(); }}
          className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[90dvh] w-full max-w-none border-t border-border-subtle bg-background p-0 text-foreground backdrop:bg-foreground/40 lg:hidden"
        >
          <div className="max-h-[90dvh] overflow-y-auto px-page pb-8 pt-5">
            <div className="mb-6 flex items-center justify-between gap-4">
              <h2 id="mobile-catalog-filters-title" className="font-display text-2xl">Tìm và lọc</h2>
              <button type="button" onClick={closeFilters} aria-label="Đóng bộ lọc" autoFocus className="grid size-11 shrink-0 place-items-center border border-input">
                <X aria-hidden="true" className="size-5" />
              </button>
            </div>
            <CatalogFiltersForm filters={filters} draft={draft} onFieldChange={updateDraft} categories={categories} colors={colors} sizes={sizes} optionsUnavailable={optionsUnavailable} />
          </div>
        </dialog> : null}

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          {productsQuery.isSuccess ? <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{resultCount} sản phẩm{filters.q ? " phù hợp với “" + filters.q + "”" : ""}</p> : <span className="text-sm text-muted-foreground">Danh sách sản phẩm</span>}
          {filters.category_id || filters.color_id || filters.size_id || filters.min_price || filters.max_price || filters.q ? <a href="/products" className="min-h-11 inline-flex items-center text-sm font-medium underline underline-offset-4">Xóa điều kiện lọc</a> : null}
        </div>

        {productsQuery.isPending ? (
          <div role="status"><span className="sr-only">Đang tải sản phẩm.</span><ProductGridSkeleton count={Math.min(filters.limit ?? pageSize, pageSize)} /></div>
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
