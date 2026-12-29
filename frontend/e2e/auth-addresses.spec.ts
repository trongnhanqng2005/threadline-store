import { randomInt } from "node:crypto";
import { expect, test } from "@playwright/test";

const authSessionKey = "threadline.auth.session.v1";

test("customer registers, keeps the session, edits profile and manages addresses", async ({ page }) => {
  const email = `slice2-${Date.now()}@example.test`;
  const phone = `09${randomInt(0, 100_000_000).toString().padStart(8, "0")}`;
  const apiResponses: Array<{ method: string; path: string; status: number }> = [];
  const apiRequests: Array<{ method: string; path: string }> = [];
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (url.pathname.startsWith("/api/v1/")) {
      apiResponses.push({ method: response.request().method(), path: url.pathname, status: response.status() });
    }
  });
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/v1/")) {
      apiRequests.push({ method: request.method(), path: url.pathname });
    }
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  await page.goto("/account/addresses");
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.goto("/register");
  await page.getByLabel("Họ và tên").fill("Khách kiểm thử");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel(/Số điện thoại/).fill(phone);
  await page.getByLabel("Mật khẩu").fill("ThreadlineTest!2026");
  await page.getByRole("button", { name: "Tạo tài khoản", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole("heading", { name: "Hồ sơ cá nhân" })).toBeVisible();
  await expect.poll(() => page.evaluate((key) => sessionStorage.getItem(key), authSessionKey)).not.toBeNull();

  await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?logged_out=1/);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mật khẩu").fill("ThreadlineTest!2026");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole("heading", { name: "Hồ sơ cá nhân" })).toBeVisible();

  await page.reload();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByLabel("Email")).toHaveValue(email);
  await page.getByLabel("Họ và tên").fill("");
  const profilePatchCount = apiRequests.filter((request) => request.path === "/api/v1/me" && request.method === "PATCH").length;
  await page.getByRole("button", { name: "Lưu hồ sơ" }).click();
  await expect(page.getByText("Họ và tên là bắt buộc.", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Họ và tên")).toHaveAttribute("aria-invalid", "true");
  await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe("full_name-input");
  expect(apiRequests.filter((request) => request.path === "/api/v1/me" && request.method === "PATCH")).toHaveLength(profilePatchCount);
  await expect(page.getByText("Đã lưu hồ sơ.", { exact: true })).toHaveCount(0);
  await page.getByLabel("Họ và tên").fill("Khách Threadline cập nhật");
  await page.getByRole("button", { name: "Lưu hồ sơ" }).click();
  await expect(page.getByRole("status")).toContainText("Đã lưu hồ sơ");

  await page.getByRole("link", { name: "Sổ địa chỉ" }).click();
  await expect(page).toHaveURL(/\/account\/addresses$/);
  const emptyAddressState = page.getByRole("status").filter({ hasText: "Chưa có địa chỉ nhận hàng" });
  await expect(emptyAddressState).toBeVisible();
  await emptyAddressState.getByRole("button", { name: "Thêm địa chỉ", exact: true }).click();
  await page.getByLabel("Người nhận").fill("Khách nhận hàng");
  await page.getByLabel("Số điện thoại nhận hàng").fill(phone);
  await page.getByLabel("Tỉnh hoặc thành phố").fill("Thành phố Hồ Chí Minh");
  await page.getByLabel("Phường hoặc xã").fill("Phường Bến Nghé");
  await page.getByLabel("Địa chỉ cụ thể").fill("12 Nguyễn Huệ");
  await expect(page.locator("#district-input")).toHaveValue("");
  const createResponsePromise = page.waitForResponse((response) =>
    new URL(response.url()).pathname === "/api/v1/me/addresses" && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Thêm địa chỉ", exact: true }).click();
  const createResponse = await createResponsePromise;
  expect(createResponse.status()).toBe(201);
  const createdAddress = await createResponse.json();
  expect(createdAddress.data.district).toBeNull();
  expect(createdAddress.data.is_default).toBe(false);

  const setDefaultResponsePromise = page.waitForResponse((response) =>
    new URL(response.url()).pathname.endsWith("/default") && response.request().method() === "PUT",
  );
  await page.getByRole("button", { name: "Đặt làm mặc định" }).click();
  expect((await setDefaultResponsePromise).status()).toBe(200);
  await expect(page.getByText("Địa chỉ mặc định", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Sửa", exact: true }).click();
  await page.getByLabel("Địa chỉ cụ thể").fill("12 Nguyễn Huệ, tầng 2");
  const updateResponsePromise = page.waitForResponse((response) =>
    new URL(response.url()).pathname === `/api/v1/me/addresses/${createdAddress.data.id}` && response.request().method() === "PATCH",
  );
  await page.getByRole("button", { name: "Lưu địa chỉ", exact: true }).click();
  const updateResponse = await updateResponsePromise;
  expect(updateResponse.status()).toBe(200);
  const updatedAddress = await updateResponse.json();
  expect(updatedAddress.data.district).toBeNull();
  expect(updatedAddress.data.street_address).toBe("12 Nguyễn Huệ, tầng 2");

  const clearDefaultResponsePromise = page.waitForResponse((response) =>
    new URL(response.url()).pathname === `/api/v1/me/addresses/${createdAddress.data.id}` && response.request().method() === "PATCH",
  );
  await page.getByRole("button", { name: "Bỏ chọn mặc định" }).click();
  const clearDefaultResponse = await clearDefaultResponsePromise;
  expect((await clearDefaultResponse.json()).data.is_default).toBe(false);
  await expect(page.getByRole("button", { name: "Đặt làm mặc định" })).toBeVisible();

  await page.getByRole("button", { name: "Xóa", exact: true }).click();
  const deleteResponsePromise = page.waitForResponse((response) =>
    new URL(response.url()).pathname === `/api/v1/me/addresses/${createdAddress.data.id}` && response.request().method() === "DELETE",
  );
  await page.getByRole("button", { name: "Xác nhận xóa", exact: true }).click();
  expect((await deleteResponsePromise).status()).toBe(200);
  await expect(page.getByText("Chưa có địa chỉ nhận hàng")).toBeVisible();

  await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?logged_out=1/);
  await expect(page.getByRole("status")).toContainText("Đã đăng xuất");
  await expect.poll(() => page.evaluate((key) => sessionStorage.getItem(key), authSessionKey)).toBeNull();
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login\?next=/);

  expect(apiResponses.some((response) => response.path === "/api/v1/auth/register" && response.status === 201)).toBe(true);
  expect(apiResponses.some((response) => response.path === "/api/v1/auth/login" && response.status === 200)).toBe(true);
  expect(apiResponses.some((response) => response.path === "/api/v1/me" && response.method === "PATCH" && response.status === 200)).toBe(true);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("registration presents multiple inline errors and focuses the summary", async ({ page }) => {
  await page.goto("/register");
  await page.getByRole("button", { name: "Tạo tài khoản", exact: true }).click();
  const summary = page.getByRole("alert").filter({ hasText: "Vui lòng kiểm tra" });
  await expect(summary).toBeVisible();
  await expect(page.getByLabel("Họ và tên")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("Mật khẩu")).toHaveAttribute("aria-invalid", "true");
  await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe("form-error-summary");
});

test("a rejected stored token is cleared and redirects a protected route", async ({ page }) => {
  await page.addInitScript((key) => {
    sessionStorage.setItem(key, JSON.stringify({
      access_token: "not.a.valid.jwt",
      expires_at: new Date(Date.now() + 60_000).toISOString(),
    }));
  }, authSessionKey);
  await page.goto("/account/addresses");
  await expect(page).toHaveURL(/\/login\?next=/);
  await expect.poll(() => page.evaluate((key) => sessionStorage.getItem(key), authSessionKey)).toBeNull();
});
