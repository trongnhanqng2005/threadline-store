import { randomInt } from "node:crypto";
import { expect, test } from "@playwright/test";

test.use({ trace: "off" });

test("customer role cannot use admin routes", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Họ và tên").fill("Admin route customer test");
  await page.getByLabel("Email").fill(`admin-role-${Date.now()}@example.test`);
  await page.getByLabel("Mật khẩu", { exact: true }).fill("ThreadlineCheckout!2026");
  await page.getByRole("button", { name: "Tạo tài khoản", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);
  await page.goto("/admin/orders");
  await expect(page.getByRole("alert").getByText("Không có quyền truy cập", { exact: true })).toBeVisible();
});

async function signIn(page: import("@playwright/test").Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/orders$/);
}

function orderStatusSummary(page: import("@playwright/test").Page) {
  return page.getByRole("heading", { name: /^ORD-/ }).locator("xpath=following-sibling::p[1]");
}

async function makeCustomerOrder(page: import("@playwright/test").Page, label: string) {
  const suffix = `${Date.now()}-${randomInt(1000, 9999)}`;
  const email = `slice4-${label}-${suffix}@example.test`;
  const phone = `09${randomInt(0, 100_000_000).toString().padStart(8, "0")}`;
  await page.goto("/register");
  await page.getByLabel("Họ và tên").fill(`Slice Four ${label}`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel(/Số điện thoại/).fill(phone);
  await page.getByLabel("Mật khẩu", { exact: true }).fill("ThreadlineCheckout!2026");
  await page.getByRole("button", { name: "Tạo tài khoản", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);
  await page.goto("/account/addresses");
  await page.getByRole("button", { name: "Thêm địa chỉ", exact: true }).first().click();
  await page.getByLabel("Người nhận").fill(`Slice Four ${label}`);
  await page.getByLabel("Số điện thoại nhận hàng").fill(phone);
  await page.getByLabel("Tỉnh hoặc thành phố").fill("Thành phố Hồ Chí Minh");
  await page.getByLabel("Phường hoặc xã").fill("Phường Bến Nghé");
  await page.getByLabel("Địa chỉ cụ thể").fill("12 Nguyễn Huệ");
  await page.getByLabel("Đặt làm địa chỉ mặc định").check();
  await page.locator("form").getByRole("button", { name: "Thêm địa chỉ", exact: true }).click();
  await expect(page.getByText("Đã thêm địa chỉ.", { exact: true })).toBeVisible();
  await page.goto("/products/ao-thun-relax");
  const addToCart = page.getByRole("button", { name: "Thêm vào giỏ hàng", exact: true });
  let hasAvailableVariant = false;
  for (const color of ["Mực", "Phấn"]) {
    await page.getByRole("button", { name: `Chọn màu ${color}` }).click();
    for (const size of ["XS", "S", "M", "L", "XL"]) {
      const sizeButton = page.getByRole("button", { name: size, exact: true });
      if (!(await sizeButton.isEnabled())) continue;
      await sizeButton.click();
      if (await addToCart.isVisible()) {
        hasAvailableVariant = true;
        break;
      }
    }
    if (hasAvailableVariant) break;
  }
  expect(hasAvailableVariant).toBe(true);
  await addToCart.click();
  await page.goto("/checkout");
  await page.getByRole("button", { name: "Đặt hàng", exact: true }).click();
  await expect(page).toHaveURL(/\/account\/orders\/\d+$/);
  const orderUrl = page.url();
  return { orderUrl, email, phone };
}

test("admin filters and URL state survive refresh, and delivered COD is a separate action", async ({ page }) => {
  const { orderUrl } = await makeCustomerOrder(page, "delivery");
  await page.getByLabel("Lý do hủy").fill("Khách muốn giữ đơn nhưng đổi lịch");
  await page.getByRole("button", { name: "Gửi yêu cầu hủy" }).click();
  await expect(page.getByText("Đang chờ xác nhận hủy", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?logged_out=1/);
  await signIn(page, "admin@threadline.local", "ThreadlineDemo!2026");
  await page.goto("/admin/orders?order_status=cancel_requested&page=1");
  const orderLink = page.getByRole("link", { name: /^ORD-/ }).first();
  await expect(orderLink).toBeVisible();
  await expect.poll(() => new URL(page.url()).searchParams.get("order_status")).toBe("cancel_requested");
  await page.reload();
  await expect(orderLink).toBeVisible();
  await orderLink.click();
  await expect(page.getByRole("heading", { name: /^ORD-/ })).toBeVisible();
  const deliveredOrderCode = await page.getByRole("heading", { name: /^ORD-/ }).innerText();
  await expect(page.getByRole("heading", { name: "Lý do khách yêu cầu hủy" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Xác nhận đã thu COD" })).toHaveCount(0);

  await page.getByLabel("Ghi chú từ chối (bắt buộc, tối đa 255 ký tự)").fill("Đơn đang chuẩn bị; giữ đơn theo yêu cầu khách.");
  await page.getByRole("button", { name: "Từ chối yêu cầu" }).click();
  await expect(page.getByText("Đã từ chối yêu cầu hủy.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Xác nhận chuẩn bị" }).click();
  await page.getByRole("button", { name: "Bàn giao vận chuyển" }).click();
  await page.getByRole("button", { name: "Xác nhận đã giao" }).click();
  await expect(page.getByRole("button", { name: "Xác nhận đã thu COD" })).toBeVisible();
  await page.getByRole("button", { name: "Xác nhận đã thu COD" }).click();
  const summary = orderStatusSummary(page);
  await expect(summary).toContainText("Đã giao");
  await expect(summary).toContainText("COD");
  await expect(summary).toContainText("Đã thanh toán");

  await page.setViewportSize({ width: 1100, height: 844 });
  await page.goto("/admin/orders?order_status=delivered");
  const ordersTable = page.getByRole("table", { name: "Danh sách đơn hàng" });
  await expect(ordersTable).toBeVisible();
  const deliveredOrderRow = ordersTable.getByRole("row").filter({ hasText: deliveredOrderCode });
  await expect(deliveredOrderRow.getByRole("cell", { name: "Đã giao", exact: true })).toBeVisible();
  await expect(deliveredOrderRow.getByRole("cell", { name: "Đã thanh toán", exact: true })).toBeVisible();
  await expect(deliveredOrderRow.locator('[data-slot="status-badge"]')).toHaveCount(2);
  const filterControlsOverlap = await page.locator('[data-slot="select-trigger"], input[name="from"], input[name="to"]').evaluateAll(elements => {
    const boxes = elements.map(element => element.getBoundingClientRect());
    return boxes.some((first, index) => boxes.slice(index + 1).some(second =>
      first.width > 0 && first.height > 0 && second.width > 0 && second.height > 0
      && first.left < second.right && first.right > second.left
      && first.top < second.bottom && first.bottom > second.top,
    ));
  });
  expect(filterControlsOverlap).toBe(false);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.setViewportSize({ width: 375, height: 844 });
  await page.goto("/admin/orders?order_status=delivered");
  await expect(ordersTable).toBeHidden();
  const deliveredOrderCard = page.locator("article").filter({ hasText: deliveredOrderCode });
  await expect(deliveredOrderCard).toBeVisible();
  await expect(deliveredOrderCard.locator('[data-slot="status-badge"]')).toHaveCount(2);
  await expect(page.getByRole("button", { name: /Lọc đơn hàng/ })).toBeVisible();
  const filterButton = page.getByRole("button", { name: /Lọc đơn hàng/ });
  await filterButton.click();
  const dialog = page.getByRole("dialog", { name: "Lọc đơn hàng" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(filterButton).toBeFocused();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(orderUrl).toMatch(/\/account\/orders\/\d+$/);
});

test("admin cancellation approval is confirmed and returns to the query-preserving list", async ({ page }) => {
  await makeCustomerOrder(page, "approve");
  await page.getByLabel("Lý do hủy").fill("Không còn nhu cầu");
  await page.getByRole("button", { name: "Gửi yêu cầu hủy" }).click();
  await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?logged_out=1(?:&server_unconfirmed=1)?$/);
  await signIn(page, "admin@threadline.local", "ThreadlineDemo!2026");
  await page.goto("/admin/orders?order_status=cancel_requested&payment_status=unpaid&page=1");
  await page.getByRole("link", { name: /^ORD-/ }).first().click();
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Duyệt hủy" }).click();
  await expect(page.getByText("Đã duyệt yêu cầu hủy.", { exact: true })).toBeVisible();
  const summary = orderStatusSummary(page);
  await expect(summary).toContainText("Đã hủy");
  await expect(summary).toContainText("COD");
  await expect(summary).toContainText("Chưa thanh toán");
  await page.getByRole("link", { name: "Danh sách đơn hàng" }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get("order_status")).toBe("cancel_requested");
  await expect.poll(() => new URL(page.url()).searchParams.get("payment_status")).toBe("unpaid");
});

test("mobile order filters discard closed drafts and apply through the URL without horizontal overflow", async ({ page }) => {
  await signIn(page, "admin@threadline.local", "ThreadlineDemo!2026");
  await page.setViewportSize({ width: 375, height: 844 });
  await page.goto("/admin/orders?order_status=shipping&page=4");
  const trigger = page.getByRole("button", { name: /Lọc đơn hàng/ });
  const search = page.locator('input[name="q"]');
  await search.fill("filter-race");
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Lọc đơn hàng" });
  const paymentStatus = dialog.getByRole("combobox", { name: "Trạng thái thanh toán" });
  await expect(dialog).toBeVisible();
  await paymentStatus.click();
  await page.getByRole("option", { name: "Đã thanh toán", exact: true }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get("q")).toBe("filter-race");
  await expect.poll(() => new URL(page.url()).searchParams.get("order_status")).toBe("shipping");
  await expect.poll(() => new URL(page.url()).searchParams.has("payment_status")).toBe(false);
  await dialog.getByRole("button", { name: "Áp dụng" }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get("page")).toBe("1");
  await expect.poll(() => new URL(page.url()).searchParams.get("order_status")).toBe("shipping");
  await expect.poll(() => new URL(page.url()).searchParams.get("payment_status")).toBe("paid");

  await search.fill("pending-q");
  await trigger.click();
  await dialog.getByRole("combobox", { name: "Trạng thái thanh toán" }).click();
  await page.getByRole("option", { name: "Chưa thanh toán", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(search).toHaveValue("pending-q");
  await expect.poll(() => new URL(page.url()).searchParams.get("q")).toBe("pending-q");
  await trigger.click();
  await expect(dialog.getByRole("combobox", { name: "Trạng thái thanh toán" })).toContainText("Đã thanh toán");
  await dialog.getByRole("button", { name: "Đặt lại" }).click();
  await expect(dialog.getByRole("combobox", { name: "Trạng thái thanh toán" })).toContainText("Tất cả");
  await dialog.getByRole("button", { name: "Áp dụng" }).click();
  await expect.poll(() => new URL(page.url()).searchParams.has("order_status")).toBe(false);
  await expect.poll(() => new URL(page.url()).searchParams.has("payment_status")).toBe(false);
  await search.fill("");
  await expect.poll(() => new URL(page.url()).searchParams.has("q")).toBe(false);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
