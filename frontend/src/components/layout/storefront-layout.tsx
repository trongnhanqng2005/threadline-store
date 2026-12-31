import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Menu, Search, ShoppingBag, UserRound } from "lucide-react";
import { getCategories, getStorefrontSettings } from "@/features/catalog/api";
import { useAuth } from "@/features/auth/auth-context";
import type { Category } from "@/types/api";

const vndFormatter = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
});

function categoryHref(category: Category) {
  return "/products?category_id=" + encodeURIComponent(String(category.id));
}

export function StorefrontLayout({
  children,
  fullBleed = false,
  editorial = false,
}: {
  children: ReactNode;
  fullBleed?: boolean;
  editorial?: boolean;
}) {
  const auth = useAuth();
  const { data: settings } = useQuery({
    queryKey: ["storefront-settings"],
    queryFn: ({ signal }) => getStorefrontSettings(signal),
    retry: false,
  });
  const { data: categories } = useQuery({
    queryKey: ["categories", "tree"],
    queryFn: ({ signal }) => getCategories(signal),
    retry: false,
  });

  const storeName = settings?.store_name || "Threadline";
  const accountHref = auth.status === "guest" || auth.status === "locked" ? "/login" : "/account";
  const canManageStore = auth.status === "authenticated" && ["staff", "admin"].includes(auth.user?.role_code ?? "");
  const parentCategories = (categories ?? []).filter(
    (category) => category.parent_id === null,
  );
  const shippingMessage = settings?.shipping_flat_fee
    ? "Giao hàng đồng giá " +
      vndFormatter.format(Number(settings.shipping_flat_fee))
    : "Giao hàng đồng giá";

  return (
    <div className={"min-h-dvh " + (editorial ? "storefront-editorial bg-background text-foreground" : "")}>
      <a
        href="#main-content"
        className="sr-only z-50 bg-primary px-4 py-3 text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Bỏ qua điều hướng
      </a>

      <div className={"px-4 py-2 text-center text-xs font-medium sm:text-sm " + (editorial ? "bg-secondary text-secondary-foreground" : "bg-primary text-primary-foreground")}>
        <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
          <span>Đổi trả trong 7 ngày</span>
          <span aria-hidden="true">·</span>
          <span>{shippingMessage}</span>
          <span aria-hidden="true">·</span>
          <span>Thanh toán COD</span>
        </p>
      </div>

      <header className="sticky top-0 z-40 border-b border-border-subtle bg-background">
        <div className="storefront-container flex min-h-[72px] items-center justify-between gap-2 sm:gap-3">
          <a href="/" className="flex shrink-0 items-center" aria-label={storeName}>
            {editorial ? (
              <span className="storefront-editorial-wordmark font-display text-[19px] font-medium uppercase tracking-[0.16em] sm:text-[22px]">{storeName}</span>
            ) : (
              <img
                src="/images/threadline-wordmark.png"
                alt={storeName}
                width="160"
                height="40"
                className="h-auto w-[112px] object-contain object-left sm:w-[160px]"
              />
            )}
          </a>

          <nav
            aria-label="Điều hướng chính"
            className="hidden flex-1 items-center justify-center gap-x-4 min-[801px]:flex xl:gap-x-5"
          >
            <a
              href="/products"
              className="inline-flex min-h-11 items-center text-sm font-medium underline-offset-4 hover:underline"
            >
              Sản phẩm
            </a>
            {parentCategories.slice(0, 4).map((category) => (
              <a
                key={category.id}
                href={categoryHref(category)}
                className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                {category.name}
              </a>
            ))}
          </nav>

          <details
            className="relative min-[801px]:hidden"
            onKeyDown={editorial ? (event) => {
              if (event.key !== "Escape" || !event.currentTarget.open) return;
              event.preventDefault();
              event.currentTarget.open = false;
              event.currentTarget.querySelector("summary")?.focus();
            } : undefined}
          >
            <summary className={"inline-flex min-h-11 min-w-11 cursor-pointer list-none items-center justify-center gap-1 px-2 text-xs font-medium sm:gap-2 sm:px-3 sm:text-sm marker:hidden [&::-webkit-details-marker]:hidden " + (editorial ? "storefront-editorial-menu" : "border border-input")}>
              <Menu aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.7} />
              {editorial ? <span className="sr-only">Danh mục</span> : "Danh mục"}
            </summary>
            <nav
              aria-label="Danh mục chính"
              className="absolute left-0 top-[calc(100%+0.5rem)] z-50 max-h-[calc(100dvh-9rem)] min-w-48 overflow-y-auto overscroll-contain border border-input bg-background p-2"
            >
              <a
                href="/products"
                className="flex min-h-11 items-center px-3 text-sm font-medium hover:bg-secondary"
              >
                Sản phẩm
              </a>
              <div className="my-1 border-y border-border-subtle py-1">
                <a
                  href={accountHref}
                  className="flex min-h-11 items-center px-3 text-sm font-medium hover:bg-secondary"
                >
                  Tài khoản
                </a>
                {canManageStore ? (
                  <a
                    href="/admin/orders"
                    className="flex min-h-11 items-center px-3 text-sm font-medium hover:bg-secondary"
                  >
                    Trang quản trị
                  </a>
                ) : null}
              </div>
              {parentCategories.map((category) => (
                <a
                  key={category.id}
                  href={categoryHref(category)}
                  className="flex min-h-11 items-center px-3 text-sm hover:bg-secondary"
                >
                  {category.name}
                </a>
              ))}
            </nav>
          </details>

          <div className="flex shrink-0 items-center gap-2">
            <a
              href="/products"
              aria-label="Tìm kiếm sản phẩm"
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 text-sm hover:bg-secondary"
            >
              <Search aria-hidden="true" className="size-5" strokeWidth={1.6} />
              <span className="hidden 2xl:inline">Tìm kiếm</span>
            </a>
            <a
              href={accountHref}
              aria-label="Tài khoản"
              className="hidden min-h-11 min-w-11 items-center justify-center gap-2 text-sm hover:bg-secondary min-[801px]:inline-flex"
            >
              <UserRound aria-hidden="true" className="size-5" strokeWidth={1.6} />
              <span className="hidden 2xl:inline">Tài khoản</span>
            </a>
            {canManageStore ? <a href="/admin/orders" className="hidden min-h-11 items-center px-2 text-sm underline-offset-4 hover:underline min-[801px]:inline-flex">Trang quản trị</a> : null}
            <a
              href="/cart"
              aria-label="Giỏ hàng"
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 text-sm hover:bg-secondary"
            >
              <ShoppingBag aria-hidden="true" className="size-5" strokeWidth={1.6} />
              <span className="hidden 2xl:inline">Giỏ hàng</span>
            </a>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className={fullBleed ? "w-full" : "storefront-container"}
      >
        {children}
      </main>

      <footer className={"mt-section border-t border-border-subtle bg-secondary " + (editorial ? "storefront-editorial-footer" : "")}>
        <div className="storefront-container grid gap-10 py-12 sm:grid-cols-[1.2fr_1fr] sm:py-16 lg:grid-cols-[1.35fr_1fr_1fr]">
          <div>
            <p className="font-display text-2xl font-medium tracking-tight">
              {storeName}
            </p>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
              Trang phục chọn lọc với phom dáng thoải mái và chi tiết vừa đủ.
            </p>
            <a
              href="/products"
              className="mt-5 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4 hover:text-muted-foreground"
            >
              Khám phá sản phẩm
            </a>
          </div>

          <div>
            <h2 className="text-xs font-semibold uppercase tracking-[0.1em]">
              Liên hệ
            </h2>
            <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
              {settings?.store_email ? (
                <li>
                  <a
                    className="inline-flex min-h-11 items-center underline-offset-4 hover:text-foreground hover:underline"
                    href={"mailto:" + settings.store_email}
                  >
                    {settings.store_email}
                  </a>
                </li>
              ) : null}
              {settings?.store_phone ? (
                <li>
                  <a
                    className="inline-flex min-h-11 items-center underline-offset-4 hover:text-foreground hover:underline"
                    href={"tel:" + settings.store_phone.replace(/[^+\d]/g, "")}
                  >
                    {settings.store_phone}
                  </a>
                </li>
              ) : null}
              {settings?.store_address ? <li>{settings.store_address}</li> : null}
            </ul>
          </div>

          <div className="sm:col-span-2 lg:col-span-1">
            <h2 className="text-xs font-semibold uppercase tracking-[0.1em]">
              Thông tin mua sắm
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
              {settings?.return_policy ||
                "Đổi trả trong 7 ngày. Liên hệ cửa hàng để xem điều kiện áp dụng."}
            </p>
            <p className="mt-3 text-sm text-muted-foreground">{shippingMessage}</p>
          </div>
        </div>
        <div className="border-t border-border-subtle">
          <div className="storefront-container flex flex-col gap-2 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <p>© {new Date().getFullYear()} {storeName}</p>
            <p>Phong cách bắt đầu từ những điều vừa vặn.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
