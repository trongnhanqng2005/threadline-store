import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ArrowUpRight, PackageCheck, RotateCcw, Truck } from "lucide-react";
import { StorefrontLayout } from "@/components/layout/storefront-layout";
import { getCategories, getProducts } from "@/features/catalog/api";
import { CatalogMessage, ProductGrid, ProductGridSkeleton, SectionHeading } from "@/features/catalog/components/catalog-ui";
import { getStorefrontSettings } from "@/features/catalog/api";

const vndFormatter = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });

export function HomePage() {
  const categoriesQuery = useQuery({
    queryKey: ["categories", "tree"],
    queryFn: ({ signal }) => getCategories(signal),
    retry: false,
  });
  const productsQuery = useQuery({
    queryKey: ["products", "home-latest"],
    queryFn: ({ signal }) => getProducts({ sort_by: "created_at", sort_order: "desc", page: 1, limit: 4 }, signal),
    retry: false,
  });
  const settingsQuery = useQuery({
    queryKey: ["storefront-settings"],
    queryFn: ({ signal }) => getStorefrontSettings(signal),
    retry: false,
  });
  const settings = settingsQuery.data;

  return (
    <StorefrontLayout>
      <section className="grid gap-9 pb-14 pt-9 sm:gap-12 sm:pb-20 sm:pt-14 lg:grid-cols-[0.92fr_1.08fr] lg:items-center lg:gap-12 lg:pb-24 lg:pt-16">
        <div className="relative z-10 max-w-xl">
          <p className="mb-5 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground sm:mb-7">THREADLINE · ĐỒ MẶC HẰNG NGÀY</p>
          <h1 className="font-display text-[clamp(3rem,8vw,6.3rem)] leading-[0.98] tracking-[-0.045em]">
            Mặc nhẹ nhàng.<br />
            <span className="italic text-primary">Sống có gu.</span>
          </h1>
          <p className="mt-6 max-w-md text-base leading-relaxed text-muted-foreground sm:mt-8 sm:text-lg">
            Những phom dáng dễ kết hợp, chất liệu thân thuộc và màu sắc đi cùng bạn qua nhiều mùa.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3 sm:mt-10">
            <a href="/products" className="inline-flex min-h-12 items-center gap-3 bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-foreground">
              Khám phá sản phẩm <ArrowRight aria-hidden="true" className="size-4" />
            </a>
            <a href="#danh-muc" className="inline-flex min-h-12 items-center gap-2 px-3 text-sm font-semibold underline underline-offset-4 hover:text-primary">
              Chọn theo danh mục <ArrowUpRight aria-hidden="true" className="size-4" />
            </a>
          </div>
          <div className="mt-10 flex items-center gap-4 border-t border-border-subtle pt-5 text-sm text-muted-foreground sm:mt-14">
            <span className="font-display text-2xl text-foreground">01</span>
            <span>Ít món hơn. Dễ mặc hơn.</span>
          </div>
        </div>
        <div className="relative mx-auto w-full max-w-2xl lg:max-w-none">
          <div className="absolute -left-3 -top-3 aspect-square w-[31%] bg-accent sm:-left-5 sm:-top-5" aria-hidden="true" />
          <div className="relative aspect-[4/4.25] overflow-hidden bg-secondary sm:aspect-[4/4.1] lg:aspect-[1/1.04]">
            <img src="/images/hero-editorial.svg" alt="Minh họa bộ trang phục thường ngày của Threadline" className="size-full object-cover" width="1000" height="1050" fetchPriority="high" />
          </div>
          <div className="absolute -bottom-4 right-0 max-w-[15rem] bg-background px-4 py-3 shadow-sm sm:-bottom-5 sm:right-5 sm:px-5 sm:py-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Tủ đồ chọn lọc</p>
            <p className="mt-1 font-display text-lg sm:text-xl">Vừa vặn với bạn</p>
          </div>
          <p className="absolute bottom-3 left-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground/80 sm:bottom-5 sm:left-5">Bộ sưu tập 2026 · 01</p>
        </div>
      </section>

      <section id="danh-muc" aria-labelledby="categories-heading" className="scroll-mt-6 border-t border-border-subtle py-14 sm:py-20">
        <SectionHeading id="categories-heading" eyebrow="Tìm theo dáng mặc" title="Bắt đầu từ điều bạn cần" href="/products" />
        {categoriesQuery.isPending ? (
          <div role="status" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[0, 1, 2].map((item) => <div key={item} className="h-48 animate-pulse bg-secondary sm:h-56" />)}
            <span className="sr-only">Đang tải danh mục.</span>
          </div>
        ) : categoriesQuery.isError ? (
          <CatalogMessage title="Chưa tải được danh mục" message="Danh mục đang tạm thời không khả dụng. Bạn có thể thử lại hoặc xem toàn bộ sản phẩm." onRetry={() => void categoriesQuery.refetch()} role="alert" />
        ) : (
          <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
            {categoriesQuery.data?.map((category, index) => (
              <a
                key={category.id}
                href={`/products?category_id=${encodeURIComponent(String(category.id))}`}
                className="group relative flex min-h-48 items-end justify-between overflow-hidden border border-border-subtle bg-secondary p-5 transition-colors hover:bg-card focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 sm:min-h-56 sm:p-7"
              >
                <span className="absolute -right-4 -top-10 font-display text-[9rem] leading-none text-foreground/[0.045]" aria-hidden="true">0{index + 1}</span>
                <span className="relative">
                  <span className="mb-2 block text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Danh mục {String(index + 1).padStart(2, "0")}</span>
                  <span className="font-display text-3xl sm:text-4xl">{category.name}</span>
                  <span className="mt-2 block text-sm text-muted-foreground">{category.children?.length ? `${category.children.length} nhóm sản phẩm` : "Khám phá lựa chọn"}</span>
                </span>
                <span className="relative grid size-11 shrink-0 place-items-center border border-border bg-background transition-transform group-hover:translate-x-1" aria-hidden="true"><ArrowRight className="size-4" /></span>
              </a>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="new-arrivals-heading" className="border-t border-border-subtle py-14 sm:py-20">
        <SectionHeading id="new-arrivals-heading" eyebrow="Vừa cập nhật" title="Mới về Threadline" href="/products" />
        {productsQuery.isPending ? (
          <div role="status"><span className="sr-only">Đang tải sản phẩm mới.</span><ProductGridSkeleton /></div>
        ) : productsQuery.isError ? (
          <CatalogMessage title="Chưa tải được sản phẩm" message="Kết nối danh mục chưa sẵn sàng. Hãy thử lại sau ít phút." onRetry={() => void productsQuery.refetch()} role="alert" />
        ) : productsQuery.data.products.length ? (
          <ProductGrid products={productsQuery.data.products} />
        ) : (
          <CatalogMessage title="Danh mục đang được cập nhật" message="Hiện chưa có sản phẩm để hiển thị. Vui lòng quay lại sau." />
        )}
        {productsQuery.data?.products.length ? <div className="mt-10 text-center sm:mt-14"><a href="/products" className="inline-flex min-h-12 items-center gap-3 border border-input px-6 text-sm font-semibold transition-colors hover:bg-secondary">Xem tất cả sản phẩm <ArrowRight aria-hidden="true" className="size-4" /></a></div> : null}
      </section>

      <section aria-label="Thông tin giao hàng và đổi trả" className="mb-14 grid overflow-hidden border-y border-border-subtle sm:mb-20 sm:grid-cols-3">
        <div className="flex gap-4 border-b border-border-subtle py-6 sm:border-b-0 sm:border-r sm:px-5 sm:py-8 lg:px-8">
          <span className="grid size-11 shrink-0 place-items-center bg-secondary"><PackageCheck aria-hidden="true" className="size-5" /></span>
          <div><h2 className="font-medium">Thanh toán khi nhận hàng</h2><p className="mt-1 text-sm text-muted-foreground">Chọn cách thanh toán thuận tiện.</p></div>
        </div>
        <div className="flex gap-4 border-b border-border-subtle py-6 sm:border-b-0 sm:border-r sm:px-5 sm:py-8 lg:px-8">
          <span className="grid size-11 shrink-0 place-items-center bg-secondary"><RotateCcw aria-hidden="true" className="size-5" /></span>
          <div><h2 className="font-medium">Đổi size trong 7 ngày</h2><p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{settings?.return_policy || "Xem chính sách đổi trả tại thông tin cửa hàng."}</p></div>
        </div>
        <div className="flex gap-4 py-6 sm:px-5 sm:py-8 lg:px-8">
          <span className="grid size-11 shrink-0 place-items-center bg-secondary"><Truck aria-hidden="true" className="size-5" /></span>
          <div><h2 className="font-medium">Giao hàng tận nơi</h2><p className="mt-1 text-sm text-muted-foreground">{settings?.shipping_flat_fee ? `Phí cố định ${vndFormatter.format(Number(settings.shipping_flat_fee))}` : "Phí giao hàng theo thông tin cửa hàng"}</p></div>
        </div>
      </section>
    </StorefrontLayout>
  );
}
