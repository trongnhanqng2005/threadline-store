import { useState, type ReactNode } from "react";
import { useAuth } from "@/features/auth/auth-context";

export function AccountLayout({
  active,
  children,
}: {
  active: "profile" | "addresses" | "orders";
  children: ReactNode;
}) {
  const auth = useAuth();
  const [logoutPending, setLogoutPending] = useState(false);

  async function signOut() {
    setLogoutPending(true);
    const result = await auth.logout();
    const notice = result.confirmed ? "" : "&server_unconfirmed=1";
    window.location.replace(`/login?logged_out=1${notice}`);
  }

  return (
    <div className="grid gap-8 py-10 sm:py-12 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-14 lg:py-16">
      <aside className="min-w-0">
        <h1 className="font-display text-3xl leading-tight tracking-tight sm:text-4xl">Tài khoản</h1>
        <nav aria-label="Điều hướng tài khoản" className="mt-5 flex flex-wrap gap-2 border-b border-border-subtle pb-4 lg:flex-col lg:items-start lg:gap-1 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-6">
          <a
            href="/account"
            aria-current={active === "profile" ? "page" : undefined}
            className={`inline-flex min-h-11 items-center px-3 text-sm underline-offset-4 hover:underline ${active === "profile" ? "font-semibold text-foreground" : "text-muted-foreground"}`}
          >
            Hồ sơ
          </a>
          {auth.user?.role_code === "customer" ? (
            <>
              <a
                href="/account/addresses"
                aria-current={active === "addresses" ? "page" : undefined}
                className={`inline-flex min-h-11 items-center px-3 text-sm underline-offset-4 hover:underline ${active === "addresses" ? "font-semibold text-foreground" : "text-muted-foreground"}`}
              >
                Sổ địa chỉ
              </a>
              <a
                href="/account/orders"
                aria-current={active === "orders" ? "page" : undefined}
                className={`inline-flex min-h-11 items-center px-3 text-sm underline-offset-4 hover:underline ${active === "orders" ? "font-semibold text-foreground" : "text-muted-foreground"}`}
              >
                Đơn hàng
              </a>
            </>
          ) : null}
          {auth.status === "authenticated" && ["staff", "admin"].includes(auth.user?.role_code ?? "") ? (
            <a href="/admin/orders" className="inline-flex min-h-11 items-center px-3 text-sm underline-offset-4 hover:underline">
              Trang quản trị
            </a>
          ) : null}
          <button
            type="button"
            onClick={signOut}
            disabled={logoutPending}
            className="inline-flex min-h-11 items-center px-3 text-sm font-medium underline-offset-4 hover:underline disabled:cursor-wait disabled:text-muted-foreground"
          >
            {logoutPending ? "Đang đăng xuất…" : "Đăng xuất"}
          </button>
        </nav>
      </aside>
      <section className="min-w-0">{children}</section>
    </div>
  );
}
