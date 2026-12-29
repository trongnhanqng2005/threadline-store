import { useEffect, type ReactNode } from "react";
import { CatalogMessage } from "@/features/catalog/components/catalog-ui";
import { useAuth } from "@/features/auth/auth-context";

function RedirectToLogin() {
  useEffect(() => {
    const returnTo = window.location.pathname + window.location.search;
    window.location.replace(`/login?next=${encodeURIComponent(returnTo)}`);
  }, []);

  return (
    <div className="py-16 sm:py-24">
      <CatalogMessage title="Đang chuyển đến đăng nhập" message="Vui lòng chờ trong giây lát." />
    </div>
  );
}

export function ProtectedRoute({
  children,
  customerOnly = false,
}: {
  children: ReactNode;
  customerOnly?: boolean;
}) {
  const { status, user, retryCurrentUser } = useAuth();

  if (status === "loading" || status === "authenticating" || status === "loggingOut") {
    return (
      <div className="py-16 sm:py-24">
        <p role="status" className="text-center text-sm text-muted-foreground">
          {status === "loggingOut" ? "Đang đăng xuất…" : "Đang kiểm tra phiên đăng nhập…"}
        </p>
      </div>
    );
  }

  if (status === "guest") return <RedirectToLogin />;

  if (status === "locked") {
    return (
      <div className="py-16 sm:py-24">
        <CatalogMessage
          title="Tài khoản đang bị khóa"
          message="Tài khoản hiện không thể truy cập thông tin cá nhân. Vui lòng liên hệ cửa hàng để được hỗ trợ."
          role="alert"
        />
      </div>
    );
  }

  if (status === "unavailable") {
    return (
      <div className="py-16 sm:py-24">
        <CatalogMessage
          title="Chưa tải được tài khoản"
          message="Đã xảy ra lỗi khi kết nối với cửa hàng. Hãy thử lại."
          onRetry={retryCurrentUser}
          role="alert"
        />
      </div>
    );
  }

  if (customerOnly && user?.role_code !== "customer") {
    return (
      <div className="py-16 sm:py-24">
        <CatalogMessage title="Không có quyền truy cập" message="Sổ địa chỉ chỉ dành cho khách hàng." role="alert" />
      </div>
    );
  }

  return children;
}
