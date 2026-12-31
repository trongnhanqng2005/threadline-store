import { createHash, createHmac, randomInt } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const checksumKey = "threadline-test-payos-checksum";

async function preparePayosOrder(page: Page, suffix: string) {
  const email = `slice5-${suffix}-${Date.now()}@example.test`;
  const phone = `09${randomInt(0, 100_000_000).toString().padStart(8, "0")}`;
  await page.goto("/register");
  await page.getByLabel("Họ và tên").fill("Khách thanh toán");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel(/Số điện thoại/).fill(phone);
  await page.getByLabel("Mật khẩu", { exact: true }).fill("ThreadlinePayment!2026");
  await page.getByRole("button", { name: "Tạo tài khoản", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);

  await page.goto("/account/addresses");
  await page.locator("header").filter({ has: page.getByRole("heading", { name: "Sổ địa chỉ", exact: true }) }).getByRole("button", { name: "Thêm địa chỉ", exact: true }).click();
  await page.getByLabel("Người nhận").fill("Khách nhận hàng");
  await page.getByLabel("Số điện thoại nhận hàng").fill(phone);
  await page.getByLabel("Tỉnh hoặc thành phố").fill("Thành phố Hồ Chí Minh");
  await page.getByLabel("Phường hoặc xã").fill("Phường Bến Nghé");
  await page.getByLabel("Địa chỉ cụ thể").fill("12 Nguyễn Huệ");
  await page.getByLabel("Đặt làm địa chỉ mặc định").check();
  await page.locator("form").getByRole("button", { name: "Thêm địa chỉ", exact: true }).click();
  await expect(page.getByText("Đã thêm địa chỉ.", { exact: true })).toBeVisible();

  await page.goto("/products/ao-thun-relax");
  await page.getByRole("button", { name: "Chọn màu Mực" }).click();
  await page.getByRole("button", { name: "S", exact: true }).click();
  await page.getByRole("button", { name: "Thêm vào giỏ hàng" }).click();
  await expect(page.getByRole("status")).toContainText("Đã thêm sản phẩm vào giỏ hàng");
  await page.goto("/checkout");
  await expect(page.getByRole("heading", { name: "Xác nhận đơn hàng" })).toBeVisible();
  await page.getByLabel("Thanh toán trực tuyến qua PayOS").check();
  const orderResponsePromise = page.waitForResponse((response) =>
    response.request().method() === "POST" && new URL(response.url()).pathname.endsWith("/orders"),
  );
  await page.getByRole("button", { name: "Tiếp tục thanh toán", exact: true }).click();
  const orderResponse = await orderResponsePromise;
  expect(orderResponse.ok()).toBe(true);
  const envelope = await orderResponse.json();
  const order = envelope.data as { id: string; payment: { reference: string; amount: string; checkout_url: string; qr_code: string } };
  await expect(page).toHaveURL(new RegExp(`/account/orders/${order.id}/payment$`));
  await expect(page.getByRole("img", { name: "Mã QR thanh toán PayOS" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Mở trang PayOS" })).toHaveAttribute("href", order.payment.checkout_url);
  return { id: order.id, payment: order.payment };
}

function signPayos(data: Record<string, string | number | boolean | null>) {
  const canonical = Object.keys(data).sort().map((key) => `${key}=${data[key] ?? ""}`).join("&");
  return createHmac("sha256", checksumKey).update(canonical).digest("hex");
}

function buildWebhookData(payment: { reference: string; amount: string; checkout_url: string }) {
  return {
    orderCode: Number(payment.reference),
    amount: Math.round(Number(payment.amount)),
    currency: "VND",
    description: `Order ${payment.reference}`,
    paymentLinkId: new URL(payment.checkout_url).pathname.split("/").at(-1) ?? `mock_${createHash("sha256").update(`threadline-payos-${payment.reference}`).digest("hex").slice(0, 32)}`,
    code: "00",
    desc: "success",
    reference: String(randomInt(100_000, 999_999_999)),
  };
}

test("PayOS checkout renders a local QR and only a signed provider webhook marks it paid", async ({ page }) => {
  const { id, payment } = await preparePayosOrder(page, "paid");
  const data = buildWebhookData(payment);

  await page.goto(`/account/orders/${id}/payment?source=payos&status=PAID`);
  const paymentHeader = page.locator("article > header");
  await expect(paymentHeader.getByText("Chưa thanh toán", { exact: true })).toBeVisible();
  await expect(page.getByText("Thời gian còn lại", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Hủy đơn hàng" })).toBeVisible();

  const webhook = await page.request.post("/api/v1/payments/payos/webhook", {
    data: { code: "00", desc: "success", success: true, data, signature: signPayos(data) },
  });
  expect(webhook.ok()).toBe(true);

  await page.goto(`/account/orders/${id}/payment?source=payos&status=cancelled`);
  await expect(paymentHeader.getByText("Đã thanh toán", { exact: true })).toBeVisible();
  await expect(page.locator('[data-slot="payment-confirmation"]')).toBeVisible();
  await expect(page.getByText("Thanh toán đã được xác nhận. Trạng thái giao hàng của đơn được cập nhật riêng.")).toBeVisible();
  await expect(page.getByText("Thời gian còn lại", { exact: true })).toHaveCount(0);
  await expect(page.getByText("00:00", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Hủy đơn hàng" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Kiểm tra trạng thái" })).toHaveCount(0);
});

test("PayOS payment page auto-updates to paid via background polling without clicking check", async ({ page }) => {
  const { id, payment } = await preparePayosOrder(page, "autopoll");
  const paymentHeader = page.locator("article > header");
  await expect(paymentHeader.getByText("Chưa thanh toán", { exact: true })).toBeVisible();
  await expect(page.getByText("Thời gian còn lại", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Kiểm tra trạng thái" })).toBeVisible();

  const pollPath = `/api/v1/me/orders/${id}/payment`;
  let checkButtonCalls = 0;
  page.on("request", (request) => {
    const pathname = new URL(request.url()).pathname;
    if (request.method() === "POST" && pathname.endsWith(`${pollPath}/check`)) {
      checkButtonCalls += 1;
    }
  });

  const data = buildWebhookData(payment);
  const webhook = await page.request.post("/api/v1/payments/payos/webhook", {
    data: { code: "00", desc: "success", success: true, data, signature: signPayos(data) },
  });
  expect(webhook.ok()).toBe(true);

  // Do NOT reload and do NOT click "Kiểm tra trạng thái": verify auto-polling updates the UI.
  await expect(paymentHeader.getByText("Đã thanh toán", { exact: true })).toBeVisible({ timeout: 12_000 });
  await expect(page.locator('[data-slot="payment-confirmation"]')).toContainText("Thanh toán đã được xác nhận");
  await expect(page.getByText("Thời gian còn lại", { exact: true })).toHaveCount(0);
  await expect(page.getByText("00:00", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Hủy đơn hàng" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Kiểm tra trạng thái" })).toHaveCount(0);
  expect(checkButtonCalls).toBe(0);

  // Confirm polling stops after reaching terminal paid state.
  let pollsAfterPaid = 0;
  const afterPaidListener = (request: import("@playwright/test").Request) => {
    if (request.method() === "GET" && new URL(request.url()).pathname.endsWith(pollPath)) {
      pollsAfterPaid += 1;
    }
  };
  page.on("request", afterPaidListener);
  await page.waitForTimeout(4500);
  page.off("request", afterPaidListener);
  expect(pollsAfterPaid).toBe(0);
});

test("transient PayOS background polling failures do not flash an error alert or clear payment state", async ({ page }) => {
  const { id, payment } = await preparePayosOrder(page, "pollerr");
  const paymentHeader = page.locator("article > header");
  await expect(paymentHeader.getByText("Chưa thanh toán", { exact: true })).toBeVisible();

  let interceptedCount = 0;
  await page.route(`**/api/v1/me/orders/${id}/payment`, async (route) => {
    if (route.request().method() !== "GET") {
      await route.continue();
      return;
    }
    interceptedCount += 1;
    if (interceptedCount <= 2) {
      await route.abort("failed");
      return;
    }
    await route.continue();
  });

  // Wait for at least two silent transient failures and verify calm fallback notice + no red alert.
  await expect.poll(() => interceptedCount, { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(paymentHeader.getByText("Chưa thanh toán", { exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: "Mã QR thanh toán PayOS" })).toBeVisible();
  await expect(page.getByText(/Tạm gián đoạn tự động kiểm tra/)).toBeVisible();

  // Once backend recovers and webhook arrives, auto-polling recovers cleanly without reload.
  const data = buildWebhookData(payment);
  const webhook = await page.request.post("/api/v1/payments/payos/webhook", {
    data: { code: "00", desc: "success", success: true, data, signature: signPayos(data) },
  });
  expect(webhook.ok()).toBe(true);
  await expect(paymentHeader.getByText("Đã thanh toán", { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("customer can cancel a pending PayOS attempt", async ({ page }) => {
  await preparePayosOrder(page, "cancel");
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Hủy đơn hàng" }).click();
  await expect(page.getByRole("status")).toContainText("Đã hủy đơn hàng và phiên thanh toán");
  await expect(page.getByText("Đã hủy thanh toán", { exact: true }).first()).toBeVisible();
  await expect(page.locator('[data-slot="payment-confirmation"]')).toContainText("Phiên thanh toán đã hủy");
  await expect(page.getByText("Thời gian còn lại", { exact: true })).toHaveCount(0);
  await expect(page.getByText("00:00", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Hủy đơn hàng" })).toHaveCount(0);
});
