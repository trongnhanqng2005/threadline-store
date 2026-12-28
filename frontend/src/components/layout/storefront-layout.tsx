import type { ReactNode } from "react";
import { ArrowUpRight, Mail, MapPin, Phone, Search } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { getStorefrontSettings } from "@/features/catalog/api";

export function StorefrontLayout({ children }: { children: ReactNode }) {
  const { data: settings } = useQuery({
    queryKey: ["storefront-settings"],
    queryFn: ({ signal }) => getStorefrontSettings(signal),
    retry: false,
  });

  return (
    <div className="min-h-dvh">
      <a href="#main-content" className="sr-only z-50 bg-primary px-4 py-3 text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Bỏ qua điều hướng
      </a>
      <div className="bg-primary px-4 py-2 text-center text-xs font-medium tracking-wide text-primary-foreground sm:text-sm">
        Những món đồ dễ mặc, cho nhịp sống mỗi ngày
      </div>
      <header className="border-b border-border-subtle bg-background">
        <div className="mx-auto flex min-h-[76px] max-w-[var(--content-width)] items-center justify-between gap-4 px-page">
          <a href="/" aria-label="Threadline, về trang chủ" className="flex shrink-0 items-center gap-3">
            <img alt="" className="size-9 sm:size-10" width="40" height="40" src="/favicon.svg" />
            <span className="font-display text-xl font-semibold tracking-tight sm:text-2xl">{settings?.store_name || "Threadline"}</span>
          </a>
          <nav aria-label="Điều hướng chính" className="flex items-center gap-4 sm:gap-8">
            <a href="/products" className="min-h-11 inline-flex items-center text-sm font-medium hover:text-primary sm:text-base">Sản phẩm</a>
            <a href="/products" aria-label="Tìm kiếm sản phẩm" className="grid size-11 place-items-center border border-transparent transition-colors hover:border-border hover:bg-secondary">
              <Search aria-hidden="true" className="size-5" strokeWidth={1.6} />
            </a>
          </nav>
        </div>
      </header>

      <main id="main-content" className="mx-auto w-full max-w-[var(--content-width)] px-page">
        {children}
      </main>

      <footer className="mt-section border-t border-border-subtle bg-secondary/60">
        <div className="mx-auto grid max-w-[var(--content-width)] gap-10 px-page py-12 sm:grid-cols-[1.2fr_1fr] sm:py-16 lg:grid-cols-[1.35fr_1fr_1fr]">
          <div>
            <a href="/" className="font-display text-2xl font-semibold tracking-tight">{settings?.store_name || "Threadline"}</a>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">Trang phục chọn lọc với phom dáng thoải mái và chi tiết vừa đủ.</p>
            <a href="/products" className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline underline-offset-4 hover:text-primary">
              Khám phá sản phẩm <ArrowUpRight aria-hidden="true" className="size-4" />
            </a>
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em]">Liên hệ</h2>
            <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
              {settings?.store_email ? <li><a className="inline-flex items-center gap-2 hover:text-foreground" href={`mailto:${settings.store_email}`}><Mail aria-hidden="true" className="size-4" />{settings.store_email}</a></li> : null}
              {settings?.store_phone ? <li><a className="inline-flex items-center gap-2 hover:text-foreground" href={`tel:${settings.store_phone.replace(/[^+\d]/g, "")}`}><Phone aria-hidden="true" className="size-4" />{settings.store_phone}</a></li> : null}
              {settings?.store_address ? <li className="flex items-start gap-2"><MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0" /><span>{settings.store_address}</span></li> : null}
            </ul>
          </div>
          <div className="sm:col-span-2 lg:col-span-1">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em]">Thông tin mua sắm</h2>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{settings?.return_policy || "Chính sách đổi trả được cập nhật cùng thông tin cửa hàng."}</p>
            {settings?.shipping_flat_fee ? <p className="mt-3 text-sm text-muted-foreground">Phí giao hàng cố định: <span className="font-medium text-foreground">{new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(Number(settings.shipping_flat_fee))}</span></p> : null}
          </div>
        </div>
        <div className="border-t border-border-subtle">
          <div className="mx-auto flex max-w-[var(--content-width)] flex-col gap-2 px-page py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <p>© {new Date().getFullYear()} {settings?.store_name || "Threadline"}</p>
            <p>Phong cách bắt đầu từ những điều vừa vặn.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
