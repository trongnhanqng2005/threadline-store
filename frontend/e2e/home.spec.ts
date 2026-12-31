import { expect, test } from "@playwright/test";

test("home renders catalog and store settings from the public API", async ({ page }) => {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const httpErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("response", (response) => {
    if (response.status() >= 400) httpErrors.push(`${response.status()} ${response.url()}`);
  });

  const categoriesRequest = page.waitForResponse((response) =>
    new URL(response.url()).pathname === "/api/v1/categories" && response.request().method() === "GET",
  );
  const productsRequest = page.waitForResponse((response) =>
    new URL(response.url()).pathname === "/api/v1/products" && response.request().method() === "GET",
  );
  const settingsRequest = page.waitForResponse((response) =>
    new URL(response.url()).pathname === "/api/v1/storefront/settings" && response.request().method() === "GET",
  );

  await page.goto("/");
  const [categoriesResponse, productsResponse, settingsResponse] = await Promise.all([
    categoriesRequest,
    productsRequest,
    settingsRequest,
  ]);
  expect(categoriesResponse.status()).toBe(200);
  expect(productsResponse.status()).toBe(200);
  expect(settingsResponse.status()).toBe(200);

  const categoriesEnvelope = await categoriesResponse.json();
  const productsEnvelope = await productsResponse.json();
  const settingsEnvelope = await settingsResponse.json();
  expect(categoriesEnvelope.success).toBe(true);
  expect(productsEnvelope.success).toBe(true);
  expect(settingsEnvelope.success).toBe(true);
  expect(categoriesEnvelope.data.length).toBeGreaterThan(0);
  expect(productsEnvelope.data.length).toBeGreaterThan(0);
  expect(settingsEnvelope.data.store_name).toBeTruthy();

  const healthUrl = new URL("/api/v1/health", page.url()).toString();
  const healthResponse = await page.request.get(healthUrl);
  expect(healthResponse.status()).toBe(200);
  expect(await healthResponse.json()).toEqual({
    success: true,
    data: { status: "ok" },
    error: null,
    meta: {},
  });

  await expect(page).toHaveTitle("Threadline Store");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const firstProduct = productsEnvelope.data[0] as { name: string; slug: string };
  await expect(page.getByRole("link", { name: `Xem ${firstProduct.name}`, exact: true })).toBeVisible();
  await expect(page.getByText(settingsEnvelope.data.store_name, { exact: true }).first()).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "Khám phá sản phẩm", exact: true }).click({ trial: true });
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(httpErrors).toEqual([]);
});

test("home keeps its mobile CTA and category links visible", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");

  const cta = page.getByRole("main").getByRole("link", { name: "Khám phá sản phẩm", exact: true });
  const categoryLink = page.getByRole("navigation", { name: "Mua theo danh mục" }).getByRole("link").first();
  await expect(cta).toBeInViewport();
  await expect(categoryLink).toBeInViewport();
  await expect(categoryLink).toHaveAttribute("href", /^\/products\?category_id=\d+$/);
});
