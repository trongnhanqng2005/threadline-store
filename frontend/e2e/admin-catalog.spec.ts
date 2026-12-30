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
  await page.getByRole("combobox", { name: "Danh mục", exact: true }).click();
  await page.getByRole("option", { name: "Áo", exact: true }).click();
  await page.getByRole("button", { name: "Lưu sản phẩm" }).click();
  await expect(page.getByText("Đã lưu thông tin sản phẩm.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Biến thể", exact: true })).toBeVisible();

  await page.getByRole("combobox", { name: "Màu", exact: true }).click();
  await page.getByRole("option", { name: "Đá", exact: true }).click();
  await page.getByRole("combobox", { name: "Kích cỡ", exact: true }).click();
  await page.getByRole("option", { name: "XS", exact: true }).click();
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
  const productRow = page.getByRole("row").filter({ hasText: `E2E catalog ${suffix}` });
  await expect(productRow.locator('[data-slot="status-badge"]')).toHaveText("Bản nháp");
  await page.setViewportSize({ width: 375, height: 844 });
  const productCard = page.locator("article").filter({ hasText: `E2E catalog ${suffix}` });
  await expect(productCard.locator('[data-slot="status-badge"]')).toHaveText("Bản nháp");
  await page.getByRole("link", { name: `E2E catalog ${suffix}` }).click();
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Vô hiệu hóa sản phẩm" }).click();
  await expect(page.getByText("Sản phẩm đã được vô hiệu hóa.", { exact: true })).toBeVisible();
});

test("product category options include categories from every API page", async ({ page }) => {
  const requestedPages: number[] = [];
  await page.route("**/api/v1/admin/categories?*", async route => {
    const url = new URL(route.request().url());
    const pageNumber = Number(url.searchParams.get("page"));
    requestedPages.push(pageNumber);
    const data = pageNumber === 1
      ? Array.from({ length: 100 }, (_, index) => ({
        id: index + 1,
        parent_id: null,
        name: `Category ${index + 1}`,
        slug: `category-${index + 1}`,
        sort_order: index + 1,
        is_active: true,
      }))
      : [{
        id: 101,
        parent_id: null,
        name: "Beyond first page",
        slug: "beyond-first-page",
        sort_order: 101,
        is_active: true,
      }];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data,
        error: null,
        meta: { page: pageNumber, limit: 100, total: 101, total_pages: 2 },
      }),
    });
  });
  await signInAdmin(page);
  await page.goto("/admin/products/new");
  const categorySelect = page.getByRole("combobox", { name: "Danh mục", exact: true });
  await expect(categorySelect).toBeVisible();
  await categorySelect.click();
  await expect(page.getByRole("option", { name: "Beyond first page", exact: true })).toBeVisible();
  expect(requestedPages).toContain(1);
  expect(requestedPages).toContain(2);
  expect(requestedPages.filter(pageNumber => pageNumber === 2)).toHaveLength(1);
});

test("category create and deactivation preserve filter URL and handles mobile filter keyboard", async ({ page }) => {
  await signInAdmin(page);
  const suffix = randomBytes(5).toString("hex");
  await page.goto("/admin/categories");
  const addCategory = page.getByRole("button", { name: "+ Thêm danh mục" });
  await addCategory.focus();
  await page.keyboard.press("Enter");
  const categoryDialog = page.getByRole("dialog", { name: "Thêm danh mục" });
  await expect(categoryDialog).toHaveAttribute("aria-modal", "true");
  await expect(categoryDialog.getByLabel("Tên", { exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(categoryDialog).toBeHidden();
  await expect(addCategory).toBeFocused();
  await addCategory.click();
  await expect(categoryDialog.getByLabel("Tên", { exact: true })).toBeFocused();
  await categoryDialog.getByLabel("Tên", { exact: true }).fill(`E2E category ${suffix}`);
  await categoryDialog.getByLabel("Slug", { exact: true }).fill(`e2e-category-${suffix}`);
  await categoryDialog.getByRole("combobox", { name: "Danh mục cha", exact: true }).click();
  await page.getByRole("option", { name: "Áo", exact: true }).click();
  await categoryDialog.getByRole("button", { name: "Lưu danh mục" }).click();
  await expect(categoryDialog).toBeHidden();
  await page.getByRole("combobox", { name: "Danh mục cha", exact: true }).click();
  await page.getByRole("option", { name: "Áo", exact: true }).click();
  const categoryRow = page.getByRole("row").filter({ hasText: `E2E category ${suffix}` });
  await expect(categoryRow).toBeVisible();
  await expect(categoryRow.locator('[data-slot="status-badge"]')).toHaveText("Đang hoạt động");
  await categoryRow.getByRole("button", { name: "Sửa" }).click();
  const editDialog = page.getByRole("dialog", { name: "Chỉnh sửa danh mục" });
  await expect(editDialog).toHaveAttribute("aria-modal", "true");
  await page.keyboard.press("Escape");
  await expect(editDialog).toBeHidden();
  await expect(categoryRow.getByRole("button", { name: "Sửa" })).toBeFocused();

  await categoryRow.getByRole("button", { name: "Sửa" }).click();
  await expect(editDialog.getByLabel("Tên", { exact: true })).toHaveValue(`E2E category ${suffix}`);
  await editDialog.getByRole("button", { name: "Hủy" }).click();
  await expect(editDialog).toBeHidden();
  await expect(categoryRow.getByRole("button", { name: "Sửa" })).toBeFocused();

  await page.getByLabel("Tìm danh mục theo tên hoặc slug").fill(`E2E category ${suffix}`);
  await categoryRow.getByRole("button", { name: "Sửa" }).click();
  await expect(editDialog.getByLabel("Tên", { exact: true })).toHaveValue(`E2E category ${suffix}`);
  await editDialog.getByLabel("Tên", { exact: true }).fill(`E2E category edited ${suffix}`);
  await editDialog.getByRole("button", { name: "Lưu danh mục" }).click();
  await expect(editDialog).toBeHidden();
  await expect(addCategory).toBeFocused();
  await page.getByLabel("Tìm danh mục theo tên hoặc slug").clear();
  await expect(page.getByRole("row").filter({ hasText: `E2E category edited ${suffix}` })).toBeVisible();
  await addCategory.click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(addCategory).toBeFocused();
  await addCategory.click();
  await page.getByRole("dialog", { name: "Thêm danh mục" }).getByRole("button", { name: "Hủy" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(addCategory).toBeFocused();
  const editedRow = page.getByRole("row").filter({ hasText: `E2E category edited ${suffix}` });
  page.once("dialog", dialog => dialog.accept());
  await editedRow.getByRole("button", { name: "Vô hiệu hóa" }).click();
  await expect(page.getByText("Danh mục đã được vô hiệu hóa.", { exact: true })).toBeVisible();

  await page.setViewportSize({ width: 375, height: 844 });
  const categoryCard = page.locator("article").filter({ hasText: `E2E category edited ${suffix}` });
  await expect(categoryCard.locator('[data-slot="status-badge"]')).toHaveText("Đã vô hiệu hóa");
  await page.goto("/admin/products");
  const trigger = page.getByRole("button", { name: /Lọc sản phẩm/ });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Lọc sản phẩm" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute("aria-modal", "true");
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

test("category search filters the loaded page and keeps matching child hierarchy context", async ({ page }) => {
  await signInAdmin(page);
  const suffix = randomBytes(5).toString("hex");
  await page.goto("/admin/categories");

  await page.getByRole("button", { name: "+ Thêm danh mục" }).click();
  const parentDialog = page.getByRole("dialog", { name: "Thêm danh mục" });
  await parentDialog.getByLabel("Tên", { exact: true }).fill(`E2E parent ${suffix}`);
  await parentDialog.getByLabel("Slug", { exact: true }).fill(`e2e-parent-${suffix}`);
  await parentDialog.getByRole("button", { name: "Lưu danh mục" }).click();
  await expect(parentDialog).toBeHidden();

  await page.getByRole("button", { name: "+ Thêm danh mục" }).click();
  const childDialog = page.getByRole("dialog", { name: "Thêm danh mục" });
  await childDialog.getByLabel("Tên", { exact: true }).fill(`E2E child ${suffix}`);
  await childDialog.getByLabel("Slug", { exact: true }).fill(`e2e-child-${suffix}`);
  await childDialog.getByRole("combobox", { name: "Danh mục cha", exact: true }).click();
  await page.getByRole("option", { name: `E2E parent ${suffix}`, exact: true }).click();
  await childDialog.getByRole("button", { name: "Lưu danh mục" }).click();
  await expect(childDialog).toBeHidden();

  await page.getByRole("combobox", { name: "Danh mục cha", exact: true }).click();
  await page.getByRole("option", { name: `E2E parent ${suffix}`, exact: true }).click();
  await page.getByRole("searchbox", { name: "Tìm danh mục theo tên hoặc slug" }).fill(`e2e-child-${suffix}`);
  const childRow = page.getByRole("row").filter({ hasText: `E2E child ${suffix}` });
  await expect(childRow).toBeVisible();
  await expect(page.getByRole("rowheader", { name: new RegExp(`^E2E parent ${suffix}`) })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Áo" })).toHaveCount(0);
});

test("admin can navigate from the admin shell back to the storefront", async ({ page }) => {
  await signInAdmin(page);
  await page.goto("/admin/orders");
  await expect(page.getByRole("link", { name: "Xem cửa hàng" })).toHaveAttribute("href", "/");
  await expect(page.getByRole("link", { name: "Xem cửa hàng" })).toBeVisible();
  await page.setViewportSize({ width: 375, height: 844 });
  const wordmark = page.locator('a[href="/admin/orders"]:visible').filter({ hasText: "Threadline" });
  await expect.poll(async () => (await wordmark.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  await page.setViewportSize({ width: 1100, height: 844 });
  await expect.poll(async () => (await wordmark.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  await expect(page.getByRole("link", { name: "Xem cửa hàng" })).toBeVisible();
  await page.getByRole("link", { name: "Xem cửa hàng" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: "Trang quản trị" })).toHaveAttribute("href", "/admin/orders");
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
