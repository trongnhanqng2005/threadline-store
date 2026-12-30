import { expect, test } from "@playwright/test";

test.use({ trace: "off" });

async function signIn(page: import("@playwright/test").Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill("ThreadlineDemo!2026");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/orders$/);
  await expect(page.getByRole("heading", { name: "Đơn hàng", exact: true })).toBeVisible();
}

test("admin and staff default login opens admin orders and profile shows the role label", async ({ page }) => {
  await signIn(page, "admin@threadline.local");
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "Hồ sơ cá nhân" })).toBeVisible();
  await expect(page.getByText("Quản trị viên", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?logged_out=1/);
  await page.route("**/api/v1/me", async (route) => {
    const response = await route.fetch();
    const payload = await response.json();
    payload.data.role_code = "staff";
    await route.fulfill({ response, json: payload });
  });
  await signIn(page, "admin@threadline.local");
  await page.goto("/account");
  await expect(page.getByText("Nhân viên", { exact: true })).toBeVisible();
});

test("admin cannot add products to the customer cart while guest and customer cart flows remain available", async ({ page }) => {
  await page.goto("/products/ao-thun-relax");
  await page.getByRole("button", { name: "Chọn màu Mực" }).click();
  await page.getByRole("button", { name: "S", exact: true }).click();
  const guestAddButton = page.getByRole("button", { name: "Thêm vào giỏ hàng", exact: true });
  await expect(guestAddButton).toBeEnabled();
  await guestAddButton.click();
  await expect(page.getByRole("status")).toContainText("Đã thêm sản phẩm vào giỏ hàng");

  await signIn(page, "admin@threadline.local");
  await page.goto("/products/ao-thun-relax");
  await page.getByRole("button", { name: "Chọn màu Mực" }).click();
  await page.getByRole("button", { name: "S", exact: true }).click();
  const adminAddButton = page.getByRole("button", { name: "Thêm vào giỏ hàng", exact: true });
  await expect(adminAddButton).toBeDisabled();
  const note = page.getByText("Tài khoản quản trị không dùng giỏ hàng khách hàng", { exact: true });
  await expect(note).toBeVisible();
  const noteId = await note.getAttribute("id");
  expect(noteId).toBeTruthy();
  expect(await adminAddButton.getAttribute("aria-describedby")).toBe(noteId);
  await expect(page.getByRole("status").filter({ hasText: "Đã thêm sản phẩm vào giỏ hàng" })).toHaveCount(0);
});

test("customer profile keeps the customer role label", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("customer@threadline.local");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("ThreadlineDemo!2026");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByText("Khách hàng", { exact: true })).toBeVisible();
});
