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
  await expect(page.getByRole("navigation", { name: "Điều hướng tài khoản" }).getByRole("link", { name: "Trang quản trị", exact: true })).toHaveAttribute("href", "/admin/orders");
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

test("admin navigation is visible on storefront and account while customer navigation stays hidden", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, "admin@threadline.local");
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Trang quản trị", exact: true })).toHaveAttribute("href", "/admin/orders");
  await page.setViewportSize({ width: 1100, height: 844 });
  await expect(page.getByRole("link", { name: "Trang quản trị", exact: true })).toBeVisible();
  await page.setViewportSize({ width: 900, height: 844 });
  await expect(page.getByRole("link", { name: "Trang quản trị", exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.goto("/account");
  await expect(page.getByRole("navigation", { name: "Điều hướng tài khoản" }).getByRole("link", { name: "Trang quản trị", exact: true })).toHaveAttribute("href", "/admin/orders");
  await page.setViewportSize({ width: 375, height: 844 });
  await page.goto("/");
  await page.locator("summary").click();
  await expect(page.getByRole("link", { name: "Trang quản trị", exact: true })).toHaveAttribute("href", "/admin/orders");

  await page.goto("/account");
  await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?logged_out=1/);
  await page.goto("/login");
  await page.getByLabel("Email").fill("customer@threadline.local");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("ThreadlineDemo!2026");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Trang quản trị", exact: true })).toHaveCount(0);
  await page.goto("/account");
  await expect(page.getByRole("link", { name: "Trang quản trị", exact: true })).toHaveCount(0);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Trang quản trị", exact: true })).toHaveCount(0);
});

test("admin storefront link stays reachable in a long mobile category menu", async ({ page }) => {
  await page.route("**/api/v1/categories?*", async route => {
    const data = Array.from({ length: 23 }, (_, index) => ({
      id: index + 1,
      parent_id: null,
      name: `Danh mục dài ${String(index + 1).padStart(2, "0")}`,
      slug: `danh-muc-dai-${index + 1}`,
      sort_order: index + 1,
    }));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data, error: null, meta: null }),
    });
  });

  await signIn(page, "admin@threadline.local");
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Trang quản trị", exact: true })).toHaveAttribute("href", "/admin/orders");
  await page.setViewportSize({ width: 375, height: 844 });
  const disclosure = page.locator("summary");
  await disclosure.focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("navigation", { name: "Danh mục chính" });
  const menuLayout = await menu.evaluate(element => ({
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
    overflowY: getComputedStyle(element).overflowY,
  }));
  expect(menuLayout.overflowY).toBe("auto");
  expect(menuLayout.scrollHeight).toBeGreaterThan(menuLayout.clientHeight);

  const categoryLink = menu.getByRole("link", { name: "Danh mục dài 23", exact: true });
  await categoryLink.focus();
  await expect.poll(() => menu.evaluate(element => element.scrollTop)).toBeGreaterThan(0);

  await disclosure.focus();
  await expect(disclosure).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(menu.getByRole("link", { name: "Sản phẩm", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(menu.getByRole("link", { name: "Tài khoản", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  const managementLink = menu.getByRole("link", { name: "Trang quản trị", exact: true });
  await expect(managementLink).toBeFocused();
  await expect(managementLink).toBeInViewport();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/admin\/orders$/);
});
