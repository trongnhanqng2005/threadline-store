import { randomInt } from "node:crypto";
import { expect, test } from "@playwright/test";

test.use({ trace: "off" });

const guestCartKey = "threadline.guest.cart.v1";

async function registerCustomer(page: import("@playwright/test").Page, email: string, phone: string) {
  await page.goto("/register");
  await page.getByLabel("Họ và tên").fill("Khách mua hàng");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel(/Số điện thoại/).fill(phone);
  await page.getByLabel("Mật khẩu", { exact: true }).fill("ThreadlineCheckout!2026");
  await page.getByRole("button", { name: "Tạo tài khoản", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);
}

async function addAddress(page: import("@playwright/test").Page, phone: string) {
  await page.goto("/account/addresses");
  await page.locator("header")
    .filter({ has: page.getByRole("heading", { name: "Sổ địa chỉ", exact: true }) })
    .getByRole("button", { name: "Thêm địa chỉ", exact: true })
    .click();
  await page.getByLabel("Người nhận").fill("Khách nhận hàng");
  await page.getByLabel("Số điện thoại nhận hàng").fill(phone);
  await page.getByLabel("Tỉnh hoặc thành phố").fill("Thành phố Hồ Chí Minh");
  await page.getByLabel("Phường hoặc xã").fill("Phường Bến Nghé");
  await page.getByLabel("Địa chỉ cụ thể").fill("12 Nguyễn Huệ");
  await page.getByLabel("Đặt làm địa chỉ mặc định").check();
  await page.locator("form").getByRole("button", { name: "Thêm địa chỉ", exact: true }).click();
  await expect(page.getByText("Đã thêm địa chỉ.", { exact: true })).toBeVisible();
}

test("guest cart syncs at login, checkout creates one COD order, and cancellation keeps stock reserved", async ({ page }) => {
  const email = `slice3-checkout-${Date.now()}@example.test`;
  const phone = `09${randomInt(0, 100_000_000).toString().padStart(8, "0")}`;
  const syncKeys = new Set<string>();
  page.on("request", (request) => {
    if (request.method() === "PUT" && new URL(request.url()).pathname.endsWith("/me/cart/sync")) {
      const body = request.postDataJSON() as { idempotency_key?: unknown };
      if (typeof body.idempotency_key === "string") syncKeys.add(body.idempotency_key);
    }
  });
  const productResponse = await page.request.get("/api/v1/products/slug/ao-thun-relax");
  expect(productResponse.ok()).toBe(true);
  const product = (await productResponse.json()).data;
  const variant = product.variants.find((item: { sku: string }) => item.sku === "TEE-INK-S");
  expect(variant).toBeTruthy();
  const stockBeforeOrder = variant.stock_quantity as number;

  await page.goto("/products/ao-thun-relax");
  await page.getByRole("button", { name: "Chọn màu Mực" }).click();
  await page.getByRole("button", { name: "S", exact: true }).click();
  await page.getByRole("button", { name: "Thêm vào giỏ hàng" }).click();
  await expect(page.getByRole("status")).toContainText("Đã thêm sản phẩm vào giỏ hàng");
  await expect.poll(() => page.evaluate((key) => Boolean(localStorage.getItem(key)), guestCartKey)).toBe(true);

  await registerCustomer(page, email, phone);
  await addAddress(page, phone);
  await page.goto("/cart");
  await expect(page.getByRole("heading", { name: "Giỏ hàng", exact: true, level: 1 })).toBeVisible();
  await expect(page.getByText("Áo thun Relax", { exact: true })).toBeVisible();
  await expect(page.getByLabel(/Số lượng Áo thun Relax S/)).toHaveValue("1");
  await expect(page.locator("a img[alt='']")).toHaveCount(0);
  expect(syncKeys.size).toBe(1);
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), guestCartKey)).toBeNull();

  await page.getByRole("link", { name: "Tiến hành thanh toán" }).click();
  await expect(page).toHaveURL(/\/checkout$/);
  await expect(page.getByRole("heading", { name: "Xác nhận đơn hàng" })).toBeVisible();
  await expect(page.getByText("Tổng cộng", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Đặt hàng", exact: true }).click();
  await expect(page).toHaveURL(/\/account\/orders\/\d+$/);
  await expect(page.getByRole("heading", { name: /^ORD-/ })).toBeVisible();
  await expect(page.getByText("Chờ xác nhận", { exact: true }).first()).toBeVisible();

  const stockAfterOrderResponse = await page.request.get("/api/v1/products/slug/ao-thun-relax");
  const productAfterOrder = (await stockAfterOrderResponse.json()).data;
  const variantAfterOrder = productAfterOrder.variants.find((item: { id: string }) => String(item.id) === String(variant.id));
  expect(variantAfterOrder.stock_quantity).toBe(stockBeforeOrder - 1);

  await page.getByLabel("Lý do hủy").fill("Đổi ý về kích cỡ");
  await page.getByRole("button", { name: "Gửi yêu cầu hủy" }).click();
  await expect(page.getByRole("status")).toContainText("Đã gửi yêu cầu hủy đơn");
  await expect(page.getByText("Đang chờ xác nhận hủy", { exact: true }).first()).toBeVisible();
  const stockAfterCancellationRequestResponse = await page.request.get("/api/v1/products/slug/ao-thun-relax");
  const productAfterCancellationRequest = (await stockAfterCancellationRequestResponse.json()).data;
  const variantAfterCancellationRequest = productAfterCancellationRequest.variants.find((item: { id: string }) => String(item.id) === String(variant.id));
  expect(variantAfterCancellationRequest.stock_quantity).toBe(stockBeforeOrder - 1);
});

test("unavailable guest line remains editable after atomic sync conflict", async ({ page }) => {
  const email = `slice3-conflict-${Date.now()}@example.test`;
  const phone = `09${randomInt(0, 100_000_000).toString().padStart(8, "0")}`;
  const productResponse = await page.request.get("/api/v1/products/slug/ao-thun-relax");
  const product = (await productResponse.json()).data;
  const unavailable = product.variants.find((item: { sku: string }) => item.sku === "TEE-INK-M");
  expect(unavailable?.stock_quantity).toBe(0);
  await page.addInitScript(({ key, variantId }) => {
    localStorage.setItem(key, JSON.stringify([
      { variant_id: String(variantId), product_slug: "ao-thun-relax", quantity: 1 },
    ]));
  }, { key: guestCartKey, variantId: unavailable.id });

  await registerCustomer(page, email, phone);
  await page.goto("/cart");
  await expect(page.getByRole("alert").filter({ hasText: "Một số sản phẩm trong giỏ chưa thể đồng bộ" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sản phẩm cần xử lý trong giỏ khách" })).toBeVisible();
  await expect(page.getByText("Số lượng trong giỏ vượt quá tồn kho. Còn 0.", { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate((key) => Boolean(localStorage.getItem(key)), guestCartKey)).toBe(true);
  await page.getByRole("button", { name: "Xóa", exact: true }).last().click();
  await page.getByRole("alert").getByRole("button", { name: "Thử đồng bộ lại", exact: true }).click();
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), guestCartKey)).toBeNull();
});

test("cart identifies a changed price while showing the current price", async ({ page }) => {
  const productResponse = await page.request.get("/api/v1/products/slug/ao-thun-relax");
  const product = (await productResponse.json()).data;
  const variant = product.variants.find((item: { sku: string }) => item.sku === "TEE-INK-S");
  expect(variant).toBeTruthy();
  await page.addInitScript(({ variantId }) => {
    localStorage.setItem("threadline.guest.cart.v1", JSON.stringify([
      { variant_id: String(variantId), product_slug: "ao-thun-relax", quantity: 1 },
    ]));
    localStorage.setItem("threadline.cart.price-observations.v1", JSON.stringify({
      [String(variantId)]: "1.00",
    }));
  }, { variantId: variant.id });

  await page.goto("/cart");
  await expect(page.getByText("Giá đã thay đổi · Giá hiện tại được áp dụng", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("listitem")
      .filter({ has: page.getByRole("link", { name: "Áo thun Relax", exact: true }) })
      .getByText(new RegExp(`${Number(variant.price).toLocaleString("vi-VN")}\\s*₫`)),
  ).toBeVisible();
});

test("checkout refreshes a stale quote after the cart changes in another tab", async ({ page, context }) => {
  const email = `slice3-stale-${Date.now()}@example.test`;
  const phone = `09${randomInt(0, 100_000_000).toString().padStart(8, "0")}`;
  await registerCustomer(page, email, phone);
  await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?logged_out=1/);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill("ThreadlineCheckout!2026");
  await page.getByLabel("Giữ đăng nhập").check();
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);
  await addAddress(page, phone);

  await page.goto("/products/ao-thun-relax");
  await page.getByRole("button", { name: "Chọn màu Mực" }).click();
  await page.getByRole("button", { name: "S", exact: true }).click();
  await page.getByRole("button", { name: "Thêm vào giỏ hàng" }).click();
  await page.goto("/checkout");
  await expect(page.getByRole("button", { name: "Đặt hàng", exact: true })).toBeEnabled();
  const firstTotal = await page.getByText("Tổng cộng", { exact: true }).locator("..").innerText();

  const otherTab = await context.newPage();
  await otherTab.goto("/products/ao-thun-relax");
  await otherTab.getByRole("button", { name: "Chọn màu Phấn" }).click();
  await otherTab.getByRole("button", { name: "M", exact: true }).click();
  await otherTab.getByRole("button", { name: "Thêm vào giỏ hàng" }).click();

  await page.bringToFront();
  await page.getByRole("button", { name: "Đặt hàng", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Giỏ hàng hoặc phí vận chuyển đã thay đổi" }),
  ).toContainText("Giỏ hàng hoặc phí vận chuyển đã thay đổi");
  await expect(page.getByRole("button", { name: "Đặt hàng", exact: true })).toBeEnabled();
  const refreshedTotal = await page.getByText("Tổng cộng", { exact: true }).locator("..").innerText();
  expect(refreshedTotal).not.toBe(firstTotal);
  await otherTab.close();
});
