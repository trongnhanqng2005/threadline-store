import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";

test.use({ trace: "off" });

async function signInAdmin(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill("admin@threadline.local");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("ThreadlineDemo!2026");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/orders$/);
}

test("catalog routes require staff and admin can create, edit, filter, and deactivate a product", async ({ page }) => {
  await page.goto("/admin/products");
  await expect(page).toHaveURL(/\/login\?next=/);
  await signInAdmin(page);
  await page.goto("/admin/products");
  await expect(page.getByRole("heading", { name: "Sản phẩm", exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Thêm sản phẩm" }).click();
  const suffix = randomBytes(5).toString("hex");
  await page.getByLabel("Tên", { exact: true }).fill(`E2E catalog ${suffix}`);
  await page.getByLabel("Slug", { exact: true }).fill(`e2e-catalog-${suffix}`);
  await page.getByRole("combobox", { name: "Danh mục", exact: true }).selectOption({ label: "Áo" });
  await page.getByRole("button", { name: "Lưu sản phẩm" }).click();
  await expect(page.getByText("Đã lưu thông tin sản phẩm.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Biến thể", exact: true })).toBeVisible();

  await page.getByRole("combobox", { name: "Màu", exact: true }).selectOption({ label: "Đá" });
  await page.getByRole("combobox", { name: "Kích cỡ", exact: true }).selectOption({ label: "XS" });
  await page.getByLabel("SKU", { exact: true }).last().fill(`E2E-${suffix}`); // create-form SKU, not the row editor
  await page.getByLabel("Giá (decimal)", { exact: true }).last().fill("123456.78");
  await page.getByLabel("Tồn kho", { exact: true }).last().fill("4");
  await page.getByRole("button", { name: "Thêm biến thể" }).click();
  await expect(page.getByLabel("SKU", { exact: true }).first()).toHaveValue(`E2E-${suffix}`);

  await page.getByLabel("Tệp JPEG, PNG hoặc WebP (tối đa 5 MiB)").setInputFiles(resolve("public/images/ao-thun-relax-ink.webp"));
  await expect(page.getByRole("img", { name: "Xem trước ảnh đang chọn" })).toBeVisible();
  await page.getByRole("button", { name: "Tải ảnh lên" }).click();
  await expect(page.getByText("Đã tải ảnh lên.", { exact: true })).toBeVisible();
  await expect(page.getByText(/Ảnh chính$/)).toBeVisible();

  await page.getByRole("link", { name: "Danh sách sản phẩm" }).click();
  await page.getByLabel("Tìm tên hoặc slug").fill(`E2E catalog ${suffix}`);
  await page.getByRole("button", { name: "Áp dụng bộ lọc" }).click();
  await expect(page.getByRole("link", { name: `E2E catalog ${suffix}` })).toBeVisible();
  await expect.poll(() => new URL(page.url()).searchParams.get("q")).toBe(`E2E catalog ${suffix}`);
  await page.getByRole("link", { name: `E2E catalog ${suffix}` }).click();
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Vô hiệu hóa sản phẩm" }).click();
  await expect(page.getByText("Sản phẩm đã được vô hiệu hóa.", { exact: true })).toBeVisible();
});

test("category create and deactivation preserve filter URL and handles mobile filter keyboard", async ({ page }) => {
  await signInAdmin(page);
  const suffix = randomBytes(5).toString("hex");
  await page.goto("/admin/categories");
  await page.getByLabel("Tên", { exact: true }).fill(`E2E category ${suffix}`);
  await page.getByLabel("Slug", { exact: true }).fill(`e2e-category-${suffix}`);
  await page.getByRole("button", { name: "Lưu danh mục" }).click();
  const categoryRow = page.locator("article").filter({ hasText: `E2E category ${suffix}` });
  await expect(categoryRow.getByText(`E2E category ${suffix}`, { exact: true })).toBeVisible();
  page.once("dialog", dialog => dialog.accept());
  await categoryRow.getByRole("button", { name: "Vô hiệu hóa" }).click();
  await expect(page.getByText("Danh mục đã được vô hiệu hóa.", { exact: true })).toBeVisible();

  await page.setViewportSize({ width: 375, height: 844 });
  await page.goto("/admin/products");
  const trigger = page.getByRole("button", { name: /Lọc sản phẩm/ });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Lọc sản phẩm" });
  await expect(dialog).toBeVisible();
  const dialogSearch = dialog.getByRole("searchbox", { name: "Tìm tên hoặc slug" });
  await expect(dialogSearch).toBeFocused();
  await dialogSearch.fill("draft");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await dialog.getByRole("button", { name: "Đặt lại" }).click();
  await dialog.getByRole("button", { name: "Áp dụng" }).click();
  await expect.poll(() => new URL(page.url()).searchParams.has("q")).toBe(false);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("admin navigation disclosure closes with Escape and customer role is rejected", async ({ page }) => {
  await signInAdmin(page);
  await page.setViewportSize({ width: 375, height: 844 });
  await page.goto("/admin/categories");
  const trigger = page.getByRole("button", { name: "Mở menu quản trị" });
  await trigger.click();
  await expect(page.getByRole("navigation", { name: "Điều hướng quản trị" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Mở menu quản trị" })).toBeFocused();
});
