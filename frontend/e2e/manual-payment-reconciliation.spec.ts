import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { randomInt } from "node:crypto";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";

const execFileAsync = promisify(execFile);

async function createPendingPayosOrder(page: Page) {
  const suffix = `${Date.now()}-${randomInt(100_000, 999_999)}`;
  const email = `manual-reconciliation-${suffix}@example.test`;
  const phone = `09${randomInt(0, 100_000_000).toString().padStart(8, "0")}`;
  await page.goto("/register");
  await page.getByLabel("Họ và tên").fill("Khách đối soát E2E");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel(/Số điện thoại/).fill(phone);
  await page.getByLabel("Mật khẩu", { exact: true }).fill("ThreadlineReconciliation!2026");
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
  const orderId = String(envelope.data.id);
  await expect(page).toHaveURL(new RegExp(`/account/orders/${orderId}/payment$`));
  const paymentResponsePromise = page.waitForResponse((response) =>
    response.request().method() === "GET" && new URL(response.url()).pathname.endsWith(`/me/orders/${orderId}/payment`),
  );
  await page.reload();
  const paymentResponse = await paymentResponsePromise;
  expect(paymentResponse.ok()).toBe(true);
  const payment = (await paymentResponse.json()).data;
  return { orderId, paymentId: String(payment.attempts[0].id), email };
}

test("staff resolves an unresolved PayOS case with evidence and the queue removes it", async ({ page }) => {
  const fixture = await createPendingPayosOrder(page);
  const helperPath = fileURLToPath(new URL("../../backend/tests/support/prepare-manual-reconciliation-e2e.php", import.meta.url));
  await execFileAsync("php", [helperPath, fixture.paymentId, fixture.email], { cwd: fileURLToPath(new URL("../..", import.meta.url)) });

  await page.goto("/account");
  await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?logged_out=1(?:&server_unconfirmed=1)?$/);
  await page.goto("/login");
  await page.getByLabel("Email").fill(fixture.email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill("ThreadlineReconciliation!2026");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/orders$/);

  await page.goto("/admin/payments/reconciliation");
  const caseRow = page.getByRole("row").filter({ hasText: `Đơn #${fixture.orderId}` });
  await expect(caseRow).toBeVisible();
  await expect(caseRow).toContainText("Chờ đối soát");
  await caseRow.getByRole("link", { name: "Mở hồ sơ", exact: true }).click();

  await expect(page.getByRole("heading", { name: "Đối soát thủ công", exact: true })).toBeVisible();
  await page.getByLabel("Mã tham chiếu thanh toán").fill(`PAYOS-E2E-${fixture.orderId}`);
  await page.getByLabel("Ghi chú xác nhận (được lưu trong nhật ký đối soát)").fill("Đã kiểm tra PayOS Dashboard: không có khoản thu hoặc liên kết còn hiệu lực.");
  await page.getByLabel(/Tôi xác nhận nguồn, mã tham chiếu và ghi chú phản ánh bằng chứng/).check();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Gửi bằng chứng đối soát", exact: true }).click();

  await expect(page.getByRole("status")).toContainText("Trạng thái thanh toán hiện tại: Chưa thanh toán");
  await expect(page.getByText("Đã đóng, không ghi nhận thanh toán", { exact: true })).toBeVisible();
  await expect(page.getByText("PayOS Dashboard", { exact: true })).toBeVisible();
  await expect(page.getByText(`PAYOS-E2E-${fixture.orderId}`, { exact: true })).toBeVisible();
  await expect(page.getByText("Đã kiểm tra PayOS Dashboard: không có khoản thu hoặc liên kết còn hiệu lực.", { exact: true })).toBeVisible();
  await expect(page.getByText("Nhân viên xử lý", { exact: true })).toBeVisible();
  const orderSummary = page.getByRole("heading", { name: /^ORD-/ }).locator("xpath=following-sibling::p[1]");
  await expect(orderSummary).toContainText("Đã hủy");
  await expect(orderSummary).toContainText("PAYOS");
  await expect(orderSummary).toContainText("Chưa thanh toán");

  await page.goto("/admin/payments/reconciliation");
  await expect(page.getByRole("row").filter({ hasText: `Đơn #${fixture.orderId}` })).toHaveCount(0);
});
