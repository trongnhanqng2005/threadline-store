import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ArrowUpRight, PackageCheck, RotateCcw, Truck } from "lucide-react";
import { StorefrontLayout } from "@/components/layout/storefront-layout";
import { getCategories, getProducts, getStorefrontSettings } from "@/features/catalog/api";
import { CatalogMessage, ProductGrid, ProductGridSkeleton, SectionHeading } from "@/features/catalog/components/catalog-ui";

const categoryImages: Record<string, string> = {
  ao: "/images/category-ao.webp",
  quan: "/images/category-quan.webp",
  vay: "/images/category-vay.webp",
};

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

  const categories = (categoriesQuery.data || []).filter((category) => category.parent_id === null).slice(0, 3);
  const shippingFee = settingsQuery.data?.shipping_flat_fee;

  return (
    <StorefrontLayout fullBleed>
      <section aria-labelledby="home-heading" className="relative isolate">
        <picture className="block aspect-[12/13] overflow-hidden bg-secondary sm:aspect-[3/2] lg:absolute lg:inset-0 lg:aspect-auto">
          <source media="(max-width: 639px)" srcSet="/images/hero-threadline-mobile.webp" />
          <img
            src="/images/hero-threadline.webp"
            alt="Người mẫu mặc trang phục tối giản trong studio sáng"
            width="1536"
            height="768"
            fetchPriority="high"
            className="size-full object-cover object-center"
          />
        </picture>
        <div className="relative z-10 lg:min-h-[clamp(560px,55vw,760px)] lg:flex lg:items-center">
          <div className="storefront-container w-full">
            <div className="max-w-xl py-8 sm:py-12 lg:py-16">
              <p className="mb-4 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground sm:mb-6">THREADLINE · MẶC MỖI NGÀY</p>
              <h1 id="home-heading" className="max-w-[10ch] font-display text-[clamp(3.25rem,8vw,6.5rem)] leading-[1.02] tracking-[-0.045em]">
                Ít hơn.<br />Đúng hơn.
              </h1>
              <p className="mt-5 max-w-md text-base leading-relaxed text-muted-foreground sm:mt-6 sm:text-lg">
                Những phom dáng dễ mặc, được chọn lọc cho nhịp sống hằng ngày.
              </p>
              <a href="/products" className="mt-7 inline-flex min-h-12 items-center gap-3 bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-foreground sm:mt-9">
                Khám phá sản phẩm <ArrowRight aria-hidden="true" className="size-4" />
              </a>
            </div>
          </div>
        </div>
      </section>

      <section id="danh-muc" aria-labelledby="categories-heading" className="storefront-container scroll-mt-24 py-14 sm:py-20">
        <SectionHeading id="categories-heading" eyebrow="Chọn theo cảm hứng" title="Danh mục nổi bật" href="/products" />
        {categoriesQuery.isPending ? (
          <div role="status" className="grid gap-5 sm:grid-cols-2 lg:h-[650px] lg:grid-cols-12 lg:grid-rows-2 lg:gap-5">
            <div className="aspect-[4/3] animate-pulse bg-secondary sm:col-span-2 lg:col-span-7 lg:row-span-2 lg:aspect-auto" />
            <div className="aspect-[3/2] animate-pulse bg-secondary lg:col-span-5" />
            <div className="aspect-[3/2] animate-pulse bg-secondary lg:col-span-5" />
            <span className="sr-only">Đang tải danh mục.</span>
          </div>
        ) : categoriesQuery.isError ? (
          <CatalogMessage title="Chưa tải được danh mục" message="Danh mục đang tạm thời không khả dụng. Bạn có thể thử lại hoặc xem toàn bộ sản phẩm." onRetry={() => void categoriesQuery.refetch()} role="alert" />
        ) : categories.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:h-[650px] lg:grid-cols-12 lg:grid-rows-2 lg:gap-5">
            {categories.map((category, index) => (
              <a
                key={category.id}
                href={"/products?category_id=" + encodeURIComponent(String(category.id))}
                className={"group block min-w-0 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-4 " + (index === 0 ? "sm:col-span-2 lg:col-span-7 lg:row-span-2" : "lg:col-span-5")}
              >
                <div className={"w-full overflow-hidden bg-secondary " + (index === 0 ? "aspect-[4/3] sm:aspect-[3/2] lg:aspect-auto lg:h-[calc(100%-3.5rem)]" : "aspect-[3/2] lg:aspect-auto lg:h-[calc(100%-3.5rem)]")}>
                  {categoryImages[category.slug] ? (
                    <img
                      src={categoryImages[category.slug]}
                      alt=""
                      loading="lazy"
                      className="size-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                      width="960"
                      height="640"
                    />
                  ) : (
                    <div className="grid size-full place-items-center px-5 text-center text-sm text-muted-foreground">Ảnh danh mục đang được cập nhật</div>
                  )}
                </div>
                <span className="flex min-h-14 items-center justify-between gap-4 border-b border-border-subtle pt-3">
                  <span className="font-display text-2xl sm:text-3xl">{category.name}</span>
                  <ArrowUpRight aria-hidden="true" className="size-5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </span>
              </a>
            ))}
          </div>
        ) : (
          <CatalogMessage title="Danh mục đang được cập nhật" message="Bạn có thể xem toàn bộ sản phẩm trong lúc danh mục được bổ sung." />
        )}
      </section>

      <section aria-labelledby="new-arrivals-heading" className="storefront-container border-t border-border-subtle py-14 sm:py-20">
        <SectionHeading id="new-arrivals-heading" eyebrow="Vừa cập nhật" title="Sản phẩm mới" href="/products" />
        {productsQuery.isPending ? (
          <div role="status"><span className="sr-only">Đang tải sản phẩm mới.</span><ProductGridSkeleton count={4} /></div>
        ) : productsQuery.isError ? (
          <CatalogMessage title="Chưa tải được sản phẩm" message="Kết nối danh mục chưa sẵn sàng. Hãy thử lại sau ít phút." onRetry={() => void productsQuery.refetch()} role="alert" />
        ) : productsQuery.data.products.length ? (
          <ProductGrid products={productsQuery.data.products} />
        ) : (
          <CatalogMessage title="Danh mục đang được cập nhật" message="Hiện chưa có sản phẩm để hiển thị. Vui lòng quay lại sau." />
        )}
      </section>

      <section aria-label="Chất liệu, phom dáng và dịch vụ" className="bg-secondary">
        <div className="storefront-container grid items-center gap-8 py-14 sm:py-20 lg:grid-cols-2 lg:gap-16">
          <img
            src="/images/editorial-oxford-detail.webp"
            alt="Cận cảnh bề mặt vải và đường may áo sơ mi"
            loading="lazy"
            width="960"
            height="720"
            className="aspect-[4/3] w-full object-cover"
          />
          <div className="max-w-xl">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Chất liệu · Phom dáng · Chăm chút</p>
            <h2 className="font-display text-3xl leading-tight tracking-tight sm:text-4xl">Đẹp từ những điều giản dị.</h2>
            <p className="mt-4 text-base leading-relaxed text-muted-foreground">
              Thông tin chất liệu và phom dáng được đặt cạnh sản phẩm để bạn chọn món đồ phù hợp với mình.
            </p>
            <a href="/products" className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline underline-offset-4 hover:text-primary">
              Tìm hiểu sản phẩm <ArrowRight aria-hidden="true" className="size-4" />
            </a>
          </div>
        </div>
      </section>

      <section aria-label="Chính sách giao hàng và đổi trả" className="storefront-container grid gap-5 border-y border-border-subtle py-8 sm:grid-cols-3 sm:gap-0 sm:py-10">
        <div className="flex gap-4 sm:px-5 lg:px-8">
          <span className="grid size-11 shrink-0 place-items-center bg-secondary"><PackageCheck aria-hidden="true" className="size-5" /></span>
          <div>
            <h2 className="text-sm font-semibold">Thanh toán khi nhận hàng</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Hỗ trợ COD theo chính sách cửa hàng.</p>
          </div>
        </div>
        <div className="flex gap-4 border-y border-border-subtle py-5 sm:border-y-0 sm:border-x sm:px-5 sm:py-0 lg:px-8">
          <span className="grid size-11 shrink-0 place-items-center bg-secondary"><RotateCcw aria-hidden="true" className="size-5" /></span>
          <div>
            <h2 className="text-sm font-semibold">Đổi trả trong 7 ngày</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{settingsQuery.data?.return_policy || "Chi tiết đổi trả theo chính sách cửa hàng."}</p>
          </div>
        </div>
        <div className="flex gap-4 sm:px-5 lg:px-8">
          <span className="grid size-11 shrink-0 place-items-center bg-secondary"><Truck aria-hidden="true" className="size-5" /></span>
          <div>
            <h2 className="text-sm font-semibold">Giao hàng đồng giá</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {shippingFee ? "Phí cố định " + vndFormatter.format(Number(shippingFee)) : "Phí giao hàng theo thông tin cửa hàng."}
            </p>
          </div>
        </div>
      </section>
    </StorefrontLayout>
  );
}
