import { expect, test } from "@playwright/test";

test("opens the store shell and connects to the real API", async ({ page }) => {
  const browserErrors: string[] = [];
  page.on("pageerror", (error) => browserErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      browserErrors.push(message.text());
    }
  });

  const health = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/v1/health" &&
      response.request().method() === "GET",
  );
  await page.goto("/");
  const healthResponse = await health;

  await expect(page).toHaveTitle("Threadline Store");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(healthResponse.status()).toBe(200);
  expect(await healthResponse.json()).toEqual({
    success: true,
    data: { status: "ok" },
    error: null,
    meta: {},
  });
  await expect(page.getByRole("status")).toHaveText("API đã kết nối");
  expect(browserErrors).toEqual([]);
});
