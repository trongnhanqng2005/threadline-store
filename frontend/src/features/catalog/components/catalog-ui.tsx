import { RefreshCw } from "lucide-react";
import { formatVnd } from "@/lib/formatters";
import type { ProductSummary } from "@/types/api";

export function ProductCard({ product }: { product: ProductSummary }) {
  return (
    <article className="min-w-0">
      <a
        href={"/products/" + encodeURIComponent(product.slug)}
        aria-label={"Xem " + product.name}
        className="group block focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-4"
      >
        <div className="storefront-product-image aspect-[3/4] overflow-hidden bg-secondary">
          {product.primary_image_url ? (
            <img
              src={product.primary_image_url}
              alt={product.name}
              className="size-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.01] group-focus-visible:scale-[1.01]"
              loading="lazy"
              decoding="async"
              width="640"
              height="853"
            />
          ) : (
            <div className="flex size-full items-center justify-center px-4 text-center text-sm text-muted-foreground">
              Hình ảnh đang được cập nhật
            </div>
          )}
        </div>
        <div className="pt-3 sm:pt-4">
          <h3 className="storefront-product-name text-base font-medium leading-snug group-hover:underline group-hover:underline-offset-4">
            {product.name}
          </h3>
          <p className="storefront-product-price mt-1.5 flex flex-wrap items-baseline gap-x-2 font-sans text-sm tabular-nums">
            <span className="text-muted-foreground">Giá từ</span>
            <span className="font-medium">
              {formatVnd(Number(product.price_min))}
            </span>
          </p>
        </div>
      </a>
    </article>
  );
}

export function ProductGrid({ products }: { products: ProductSummary[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 sm:gap-y-10 md:grid-cols-3 xl:grid-cols-4 xl:gap-x-6 xl:gap-y-12">
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}

export function ProductGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4 xl:gap-x-6"
    >
      {Array.from({ length: count }, (_, index) => (
        <div key={index}>
          <div className="aspect-[3/4] animate-pulse bg-secondary" />
          <div className="mt-3 h-5 w-3/4 animate-pulse bg-secondary sm:mt-4" />
          <div className="mt-2 h-4 w-1/2 animate-pulse bg-secondary" />
        </div>
      ))}
    </div>
  );
}

export function CatalogMessage({
  title,
  message,
  onRetry,
  role = "status",
}: {
  title: string;
  message: string;
  onRetry?: () => void;
  role?: "status" | "alert";
}) {
  return (
    <div role={role} className="border-y border-border-subtle py-12 text-center sm:py-16">
      <p className="font-display text-2xl leading-tight sm:text-3xl">{title}</p>
      <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-base">
        {message}
      </p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-6 inline-flex min-h-11 items-center gap-2 border border-input px-5 text-sm font-medium transition-colors hover:bg-secondary"
        >
          <RefreshCw aria-hidden="true" className="size-4" />
          Thử tải lại
        </button>
      ) : null}
    </div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  href,
  linkLabel = "Xem tất cả",
  id,
}: {
  eyebrow?: string;
  title: string;
  href?: string;
  linkLabel?: string;
  id?: string;
}) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4 sm:mb-9">
      <div>
        {eyebrow ? (
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">
            {eyebrow}
          </p>
        ) : null}
        <h2 id={id} className="font-display text-3xl leading-tight tracking-tight sm:text-4xl">
          {title}
        </h2>
      </div>
      {href ? (
        <a
          href={href}
          className="inline-flex min-h-11 items-center gap-2 border-b border-foreground pb-1 text-sm font-medium hover:text-muted-foreground"
        >
          {linkLabel}
        </a>
      ) : null}
    </div>
  );
}
