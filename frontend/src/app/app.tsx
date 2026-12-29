import { StorefrontLayout } from "@/components/layout/storefront-layout";
import { CatalogPage } from "@/features/catalog/pages/catalog-page";
import { HomePage } from "@/features/catalog/pages/home-page";
import { ProductDetailPage } from "@/features/catalog/pages/product-detail-page";
import { CatalogMessage } from "@/features/catalog/components/catalog-ui";
import { AuthPage } from "@/features/auth/pages/auth-page";
import { ProtectedRoute } from "@/features/auth/components/protected-route";
import { ProfilePage } from "@/features/account/pages/profile-page";
import { AddressesPage } from "@/features/account/pages/addresses-page";
import { CartPage } from "@/features/cart/pages/cart-page";
import { CheckoutPage } from "@/features/cart/pages/checkout-page";
import { OrdersPage } from "@/features/cart/pages/orders-page";
import { OrderDetailPage } from "@/features/cart/pages/order-detail-page";

export function App() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";

  if (path === "/") return <HomePage />;
  if (path === "/products") return <CatalogPage />;
  if (path === "/login") return <AuthPage mode="login" />;
  if (path === "/register") return <AuthPage mode="register" />;
  if (path === "/account" || path === "/account/profile") {
    return <ProtectedRoute><ProfilePage /></ProtectedRoute>;
  }
  if (path === "/account/addresses") {
    return <ProtectedRoute customerOnly><AddressesPage /></ProtectedRoute>;
  }
  if (path === "/cart") return <CartPage />;
  if (path === "/checkout") return <ProtectedRoute customerOnly><CheckoutPage /></ProtectedRoute>;
  if (path === "/account/orders") return <ProtectedRoute customerOnly><OrdersPage /></ProtectedRoute>;
  if (path.startsWith("/account/orders/")) {
    let orderId = path.slice("/account/orders/".length);
    try {
      orderId = decodeURIComponent(orderId);
    } catch {
      // Keep malformed IDs as unknown values so the API returns its standard 404.
    }
    return <ProtectedRoute customerOnly><OrderDetailPage orderId={orderId} /></ProtectedRoute>;
  }
  if (path.startsWith("/products/")) {
    let slug = path.slice("/products/".length);
    try {
      slug = decodeURIComponent(slug);
    } catch {
      // The encoded path is still passed through to the API as an unknown slug.
    }
    return <ProductDetailPage slug={slug} />;
  }

  return (
    <StorefrontLayout>
      <div className="py-16 sm:py-24">
        <CatalogMessage title="Không tìm thấy trang" message="Đường dẫn này không còn khả dụng. Hãy quay lại danh sách sản phẩm để tiếp tục." />
        <div className="mt-6 text-center"><a href="/products" className="inline-flex min-h-11 items-center underline underline-offset-4">Xem sản phẩm</a></div>
      </div>
    </StorefrontLayout>
  );
}
