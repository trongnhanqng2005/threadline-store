import { createHash, createHmac, randomInt } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const checksumKey = "threadline-test-payos-checksum";

async function preparePayosOrder(page: Page, suffix: string, withClock = false) {
  const email = `slice5-${suffix}-${Date.now()}@example.test`;
  const phone = `09${randomInt(0, 100_000_000).toString().padStart(8, "0")}`;
  await page.goto("/register");
  await page.getByLabel("Họ và tên").fill("Khách thanh toán");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel(/Số điện thoại/).fill(phone);
  await page.getByLabel("Mật khẩu", { exact: true }).fill("ThreadlinePayment!2026");
  await page.getByRole("button", { name: "Tạo tài khoản", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);

  const productResponse = await page.request.get("/api/v1/products/slug/ao-thun-relax");
  expect(productResponse.ok()).toBe(true);
  const product = (await productResponse.json()).data;
  const purchasableVariant = product.variants.find((variant: { is_active: boolean; stock_quantity: number }) => variant.is_active && variant.stock_quantity > 0);
  expect(purchasableVariant).toBeTruthy();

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
  await page.getByRole("button", { name: `Chọn màu ${purchasableVariant.color.name}` }).click();
  await page.getByRole("button", { name: purchasableVariant.size.name, exact: true }).click();
  await page.getByRole("button", { name: "Thêm vào giỏ hàng" }).click();
  await expect(page.getByRole("status")).toContainText("Đã thêm sản phẩm vào giỏ hàng");
  await page.goto("/checkout");
  await expect(page.getByRole("heading", { name: "Xác nhận đơn hàng" })).toBeVisible();
  await page.getByLabel("Thanh toán trực tuyến qua PayOS").check();
  if (withClock) await page.clock.install();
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

test("PayOS checkout renders a local QR and only a signed provider webhook marks it paid", async ({ page }) => {
  const { id, payment } = await preparePayosOrder(page, "paid");
  await page.clock.install();
  const paymentChecks: string[] = [];
  const paymentGets: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "GET" && new URL(request.url()).pathname.endsWith(`/me/orders/${id}/payment`)) {
      paymentGets.push(request.url());
    }
    if (request.method() === "POST" && new URL(request.url()).pathname.endsWith("/payment/check")) {
      paymentChecks.push(request.url());
    }
  });
  const returnCheckResponsePromise = page.waitForResponse((response) =>
    response.request().method() === "POST" && new URL(response.url()).pathname.endsWith("/payment/check"),
  );
  await page.goto(`/account/orders/${id}/payment?source=payos&status=PAID`);
  const returnCheckResponse = await returnCheckResponsePromise;
  expect(returnCheckResponse.ok()).toBe(true);
  const paymentHeader = page.locator("article > header");
  await expect(paymentHeader.getByText("Chưa thanh toán", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Hủy đơn hàng" })).toBeVisible();
  const checksAfterReturn = paymentChecks.length;

  const data = {
    orderCode: Number(payment.reference),
    amount: Math.round(Number(payment.amount)),
    currency: "VND",
    description: `Order ${payment.reference}`,
    paymentLinkId: new URL(payment.checkout_url).pathname.split("/").at(-1) ?? `mock_${createHash("sha256").update(`threadline-payos-${payment.reference}`).digest("hex").slice(0, 32)}`,
    code: "00",
    desc: "success",
    reference: String(randomInt(100_000, 999_999_999)),
  };

  const webhook = await page.request.post("/api/v1/payments/payos/webhook", {
    data: { code: "00", desc: "success", success: true, data, signature: signPayos(data) },
  });
  expect(webhook.ok()).toBe(true);

  await expect(paymentHeader.getByText("Đã thanh toán", { exact: true })).toBeVisible({ timeout: 12_000 });
  expect(page.url()).toContain(`/account/orders/${id}/payment?source=payos&status=PAID`);
  expect(paymentChecks).toHaveLength(checksAfterReturn);
  const getsAfterPaid = paymentGets.length;
  await page.clock.fastForward(16000);
  expect(paymentGets).toHaveLength(getsAfterPaid);
  await expect(paymentHeader.getByText("Đã thanh toán", { exact: true })).toBeVisible();
  await expect(page.getByText("Thanh toán đã được xác nhận. Trạng thái giao hàng của đơn được cập nhật riêng.")).toBeVisible();
  await expect(page.getByText("Thời gian còn lại", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("img", { name: "Mã QR thanh toán PayOS" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Hủy đơn hàng" })).toHaveCount(0);
});

test("customer can cancel a pending PayOS attempt", async ({ page }) => {
  const { id } = await preparePayosOrder(page, "cancel");
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Hủy đơn hàng" }).click();
  await expect(page.getByRole("status")).toContainText("Đã hủy đơn hàng và phiên thanh toán");
  await expect(page.getByText("Đã hủy thanh toán", { exact: true })).toBeVisible();
  await expect(page.getByText("Thời gian còn lại", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("img", { name: "Mã QR thanh toán PayOS" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Hủy đơn hàng" })).toHaveCount(0);
});

test("a pending GET snapshot cannot replace a newer status check result", async ({ page }) => {
  const { id, payment } = await preparePayosOrder(page, "snapshot-race", true);
  let releaseSnapshot: (() => void) | undefined;
  let snapshotStarted: (() => void) | undefined;
  let snapshotDelivered: (() => void) | undefined;
  const started = new Promise<void>((resolve) => { snapshotStarted = resolve; });
  const delivered = new Promise<void>((resolve) => { snapshotDelivered = resolve; });
  let holdNextPaymentGet = true;
  await page.route(`**/api/v1/me/orders/${id}/payment`, async (route) => {
    if (!holdNextPaymentGet || route.request().method() !== "GET") {
      await route.continue();
      return;
    }
    holdNextPaymentGet = false;
    const staleResponse = await route.fetch();
    snapshotStarted?.();
    await new Promise<void>((resolve) => { releaseSnapshot = resolve; });
    try {
      await route.fulfill({ response: staleResponse });
    } catch {
      // The action should cancel this old query before its response reaches the cache.
    } finally {
      snapshotDelivered?.();
    }
  });
  await page.clock.fastForward(8000);
  await expect(started).resolves.toBeUndefined();

  const data = {
    orderCode: Number(payment.reference),
    amount: Math.round(Number(payment.amount)),
    currency: "VND",
    description: `Order ${payment.reference}`,
    paymentLinkId: new URL(payment.checkout_url).pathname.split("/").at(-1) ?? `mock_${createHash("sha256").update(`threadline-payos-${payment.reference}`).digest("hex").slice(0, 32)}`,
    code: "00",
    desc: "success",
    reference: String(randomInt(100_000, 999_999_999)),
  };
  const webhook = await page.request.post("/api/v1/payments/payos/webhook", {
    data: { code: "00", desc: "success", success: true, data, signature: signPayos(data) },
  });
  expect(webhook.ok()).toBe(true);

  await page.getByRole("button", { name: "Kiểm tra trạng thái" }).click();
  await expect(page.locator("article > header").getByText("Đã thanh toán", { exact: true })).toBeVisible();
  releaseSnapshot?.();
  await expect(delivered).resolves.toBeUndefined();
  await expect(page.locator("article > header").getByText("Đã thanh toán", { exact: true })).toBeVisible();
});
