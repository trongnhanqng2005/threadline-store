import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ArrowUpRight, PackageCheck, RotateCcw, Truck } from "lucide-react";
import { StorefrontLayout } from "@/components/layout/storefront-layout";
import { getCategories, getProducts, getStorefrontSettings } from "@/features/catalog/api";
import { CatalogMessage, ProductGrid, ProductGridSkeleton, SectionHeading } from "@/features/catalog/components/catalog-ui";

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
    <StorefrontLayout editorial fullBleed>
      <section aria-labelledby="home-heading" className="grid items-center gap-0 px-0 sm:grid-cols-[0.88fr_1.12fr] sm:gap-7 sm:px-8 lg:gap-12 lg:px-12 xl:gap-20 xl:px-16">
        <div className="order-1 px-5 pb-7 pt-6 sm:px-0 sm:py-12 lg:pl-3">
          <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.19em] text-muted-foreground sm:mb-5">Bộ sưu tập thường nhật · 2026</p>
          <h1 id="home-heading" className="max-w-[12ch] font-display text-[clamp(3.2rem,7vw,6rem)] font-normal leading-[0.98] tracking-[-0.045em]">
            Mặc ít.<br />Sống nhiều.
          </h1>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground sm:mt-5 sm:text-base">
            Những món đồ thường nhật, được nghĩ kỹ và làm vừa đủ.
          </p>
          <a href="/products" className="mt-5 inline-flex min-h-12 items-center gap-3 bg-primary px-5 text-xs font-medium uppercase tracking-[0.12em] text-primary-foreground transition-colors hover:bg-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-4 sm:mt-7 sm:px-6">
            Khám phá sản phẩm <ArrowRight aria-hidden="true" className="size-4" />
          </a>
        </div>
        <picture className="order-2 block h-[min(66vw,270px)] overflow-hidden bg-secondary sm:my-5 sm:h-[min(52vw,650px)]">
          <source media="(max-width: 639px)" srcSet="/images/hero-threadline-mobile.webp" />
          <img
            src="/images/hero-threadline.webp"
            alt="Người mẫu mặc trang phục tối giản trong studio sáng"
            width="1536"
            height="768"
            fetchPriority="high"
            className="size-full object-cover object-top sm:object-[80%_center]"
          />
        </picture>
      </section>

      <nav aria-label="Mua theo danh mục" className="mx-4 mt-1 grid grid-cols-3 border-y border-border-subtle sm:mx-8 sm:mt-0 lg:mx-12 xl:mx-16">
        {categoriesQuery.isPending ? (
          <div role="status" className="col-span-3 flex min-h-14 items-center justify-center text-sm text-muted-foreground">
            <span>Đang tải danh mục.</span>
          </div>
        ) : categoriesQuery.isError ? (
          <div className="col-span-3 py-2">
            <CatalogMessage title="Chưa tải được danh mục" message="Danh mục đang tạm thời không khả dụng." onRetry={() => void categoriesQuery.refetch()} role="alert" />
          </div>
        ) : categories.length ? categories.map((category, index) => (
          <a
            key={category.id}
            href={`/products?category_id=${encodeURIComponent(String(category.id))}`}
            className={`group flex min-h-14 items-center justify-between gap-2 px-2 font-display text-base transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 sm:px-5 sm:text-lg ${index < categories.length - 1 ? "border-r border-border-subtle" : ""}`}
          >
            <span className="min-w-0 break-words leading-tight">{category.name}</span>
            <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </a>
        )) : (
          <div className="col-span-3 py-2">
            <CatalogMessage title="Danh mục đang được cập nhật" message="Bạn có thể xem toàn bộ sản phẩm trong lúc danh mục được bổ sung." />
          </div>
        )}
      </nav>

      <section id="collection" aria-labelledby="new-arrivals-heading" className="scroll-mt-24 px-5 pb-0 pt-12 sm:px-8 sm:pt-16 lg:px-12 lg:pt-20 xl:px-16">
        <SectionHeading id="new-arrivals-heading" eyebrow="Được chọn cho bạn" title="Mới về" href="/products" linkLabel="Xem tất cả" />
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

      <section id="story" aria-label="Chất liệu và phom dáng" className="mx-5 mt-14 grid bg-secondary sm:mx-8 sm:mt-20 sm:grid-cols-[1.05fr_0.95fr] lg:mx-12 xl:mx-16">
        <img
          src="/images/editorial-oxford-detail.webp"
          alt="Cận cảnh bề mặt vải và đường may áo sơ mi"
          loading="lazy"
          width="960"
          height="720"
          className="aspect-[4/3] w-full object-cover sm:aspect-auto sm:h-full sm:min-h-[340px]"
        />
        <div className="flex flex-col justify-center px-6 py-8 sm:px-8 sm:py-12 lg:px-14">
          <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.19em] text-muted-foreground">Chất liệu · Phom dáng · Chăm chút</p>
          <h2 className="font-display text-[clamp(2.4rem,4.5vw,4.25rem)] font-normal leading-[1.02] tracking-[-0.045em]">Đẹp từ những điều giản dị.</h2>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">
            Thông tin chất liệu và phom dáng được đặt cạnh sản phẩm để bạn chọn món đồ phù hợp với mình.
          </p>
          <a href="/products" className="mt-5 inline-flex min-h-11 w-fit items-center gap-2 text-xs font-medium uppercase tracking-[0.1em] underline underline-offset-4 hover:text-muted-foreground">
            Tìm hiểu sản phẩm <ArrowRight aria-hidden="true" className="size-4" />
          </a>
        </div>
      </section>

      <section aria-label="Thông tin giao hàng và đổi trả" className="mx-5 mb-12 mt-12 grid gap-5 border-y border-border-subtle py-7 sm:mx-8 sm:mb-16 sm:mt-16 sm:grid-cols-3 sm:gap-0 sm:py-9 lg:mx-12 xl:mx-16">
        <div className="flex gap-3 sm:px-4 lg:px-6">
          <span className="grid size-10 shrink-0 place-items-center bg-background"><PackageCheck aria-hidden="true" className="size-5" /></span>
          <div>
            <h2 className="text-sm font-medium">Thanh toán khi nhận hàng</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Hỗ trợ COD.</p>
          </div>
        </div>
        <div className="flex gap-3 border-y border-border-subtle py-4 sm:border-y-0 sm:border-x sm:px-4 sm:py-0 lg:px-6">
          <span className="grid size-10 shrink-0 place-items-center bg-background"><RotateCcw aria-hidden="true" className="size-5" /></span>
          <div>
            <h2 className="text-sm font-medium">Đổi trả trong 7 ngày</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{settingsQuery.data?.return_policy || "Đổi trả theo chính sách cửa hàng."}</p>
          </div>
        </div>
        <div className="flex gap-3 sm:px-4 lg:px-6">
          <span className="grid size-10 shrink-0 place-items-center bg-background"><Truck aria-hidden="true" className="size-5" /></span>
          <div>
            <h2 className="text-sm font-medium">Giao hàng đồng giá</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {shippingFee !== undefined ? "Phí cố định " + vndFormatter.format(Number(shippingFee)) : "Phí giao hàng theo thông tin cửa hàng."}
            </p>
          </div>
        </div>
      </section>
    </StorefrontLayout>
  );
}
