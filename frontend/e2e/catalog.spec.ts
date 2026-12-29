import { expect, test } from "@playwright/test";

test("desktop product detail keeps the main image larger than gallery thumbnails", async ({ page }) => {
  await page.goto("/products/ao-thun-relax");
  const mainImage = page.getByRole("img", { name: "Áo thun Relax, màu Mực" });
  await expect(mainImage).toBeVisible();
  await expect.poll(() => mainImage.evaluate((image) => image.getBoundingClientRect().width)).toBeGreaterThan(300);
});

test("catalog pagination keeps limit and returns to the first eight products", async ({ page }) => {
  await page.goto("/products?limit=8");
  const productLinks = page.getByRole("main").getByRole("link", { name: /^Xem / });
  await expect(productLinks).toHaveCount(8);
  await expect(page.getByRole("status")).toContainText("10 sản phẩm");
  await expect(page.getByRole("navigation", { name: "Phân trang sản phẩm" })).toContainText("Trang 1 / 2");
  await expect.poll(() => new URL(page.url()).searchParams.get("limit")).toBe("8");

  const firstPageHrefs = await productLinks.evaluateAll((links) =>
    links.map((link) => (link as HTMLAnchorElement).getAttribute("href"))
      .filter((href): href is string => href !== null),
  );
  expect(firstPageHrefs).toHaveLength(8);

  await page.getByRole("link", { name: "Tiếp", exact: true }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get("page")).toBe("2");
  await expect.poll(() => new URL(page.url()).searchParams.get("limit")).toBe("8");
  await expect(productLinks).toHaveCount(2);
  await expect(page.getByRole("navigation", { name: "Phân trang sản phẩm" })).toContainText("Trang 2 / 2");
  const secondPageHrefs = await productLinks.evaluateAll((links) =>
    links.map((link) => (link as HTMLAnchorElement).getAttribute("href"))
      .filter((href): href is string => href !== null),
  );
  expect(secondPageHrefs).toHaveLength(2);
  expect(secondPageHrefs.filter((href) => firstPageHrefs.includes(href))).toEqual([]);

  await page.getByRole("link", { name: "Trước", exact: true }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get("page")).toBe("1");
  await expect.poll(() => new URL(page.url()).searchParams.get("limit")).toBe("8");
  await expect(productLinks).toHaveCount(8);
  await expect(page.getByRole("navigation", { name: "Phân trang sản phẩm" })).toContainText("Trang 1 / 2");
  const returnedPageHrefs = await productLinks.evaluateAll((links) =>
    links.map((link) => (link as HTMLAnchorElement).getAttribute("href"))
      .filter((href): href is string => href !== null),
  );
  expect(returnedPageHrefs).toEqual(firstPageHrefs);
});

test("guest discovers a product and checks its color and stock variants", async ({ page }) => {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const httpErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("response", (response) => {
    if (response.status() >= 400) {
      httpErrors.push(`${response.status()} ${response.url()}`);
    }
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "Sản phẩm", exact: true }).click();
  await expect(page).toHaveURL(/\/products(?:\?.*)?$/);

  await page.getByLabel("Tìm sản phẩm").fill("Áo thun Relax");
  await page.getByRole("button", { name: "Áp dụng bộ lọc" }).click();
  const productLink = page.getByRole("link", { name: "Xem Áo thun Relax", exact: true });
  await expect(productLink).toBeVisible();
  await expect.poll(() => new URL(page.url()).searchParams.get("q")).toBe("Áo thun Relax");

  await page.getByRole("main").getByLabel("Danh mục").selectOption({ label: "— Áo thun" });
  await page.getByLabel("Màu sắc").selectOption({ label: "Mực" });
  await page.getByLabel("Kích cỡ").selectOption({ label: "M" });
  await page.getByRole("button", { name: "Áp dụng bộ lọc" }).click();
  await expect(productLink).toBeVisible();
  await expect.poll(() => new URL(page.url()).searchParams.get("category_id")).not.toBeNull();
  await expect.poll(() => new URL(page.url()).searchParams.get("color_id")).not.toBeNull();
  await expect.poll(() => new URL(page.url()).searchParams.get("size_id")).not.toBeNull();
  await productLink.click();
  await expect(page).toHaveURL(/\/products\/ao-thun-relax$/);
  await expect(page.getByRole("heading", { level: 1, name: "Áo thun Relax" })).toBeVisible();

  await page.getByRole("button", { name: "Chọn màu Mực" }).click();
  await page.getByRole("button", { name: "M", exact: true }).click();
  await expect(page.getByText("TEE-INK-M", { exact: true })).toBeVisible();
  await expect(page.locator("main")).toContainText("Tạm hết hàng · 0 sản phẩm");
  await expect(page.getByRole("button", { name: "Tạm hết hàng", exact: true })).toBeDisabled();
  await expect(page.getByText(/360\.000/)).toBeVisible();
  await expect(page.locator("main img").first()).toHaveAttribute("src", /ao-thun-relax-ink\.webp/);

  await page.getByRole("button", { name: "Chọn màu Phấn" }).click();
  await page.getByRole("button", { name: "M", exact: true }).click();
  await expect(page.getByText("TEE-CHALK-M", { exact: true })).toBeVisible();
  await expect(page.locator("main")).toContainText("Đang còn hàng · 8 sản phẩm");
  await expect(page.getByText(/365\.000/)).toBeVisible();
  await expect(page.locator("main img").first()).toHaveAttribute("src", /ao-thun-relax-chalk\.webp/);

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(httpErrors).toEqual([]);
});

test("storefront pages fit a mobile viewport and load their local images", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  for (const path of ["/", "/products", "/products/ao-thun-relax"]) {
    await page.goto(path);
    const images = page.locator("main img:visible");
    await expect.poll(() => images.count()).toBeGreaterThan(0);
    const imageCount = await images.count();
    expect(imageCount, `Expected at least one visible local image on ${path}`).toBeGreaterThan(0);
    for (let index = 0; index < imageCount; index += 1) {
      const image = images.nth(index);
      await expect(image).toHaveAttribute("src", /^\/images\//);
      await image.scrollIntoViewIfNeeded();
      await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
    }
    const loadedImageCount = await images.evaluateAll((elements) =>
      elements.filter((element) => {
        const image = element as HTMLImageElement;
        return image.complete && image.naturalWidth > 0;
      }).length,
    );
    expect(loadedImageCount).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});
