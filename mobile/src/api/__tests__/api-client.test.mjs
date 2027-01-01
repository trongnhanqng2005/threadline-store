import assert from "node:assert/strict";
import test from "node:test";
import { ApiError, createApiClient } from "../client.ts";
import { resolveMediaUrl } from "../../lib/api-config.ts";

test("injects a bearer token only for authenticated requests", async () => {
  const seen = [];
  const api = createApiClient({
    baseUrl: "https://store.example/api/v1",
    getAccessToken: () => "access-token",
    fetchImpl: async (_url, init) => {
      seen.push(init.headers.get("Authorization"));
      return Response.json({ success: true, data: { ok: true }, error: null, meta: {} });
    },
  });

  await api.request("/me");
  await api.request("/products", { authenticated: false });

  assert.deepEqual(seen, ["Bearer access-token", null]);
});

test("preserves API error status, code, and details without retrying", async () => {
  let calls = 0;
  const api = createApiClient({
    baseUrl: "https://store.example/api/v1",
    fetchImpl: async () => {
      calls += 1;
      return Response.json({
        success: false,
        data: null,
        error: { code: "OUT_OF_STOCK", message: "Biến thể không đủ tồn kho.", details: { available_quantity: 1 } },
        meta: {},
      }, { status: 409 });
    },
  });

  await assert.rejects(api.request("/orders", { method: "POST", body: {} }), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 409);
    assert.equal(error.code, "OUT_OF_STOCK");
    assert.deepEqual(error.details, { available_quantity: 1 });
    return true;
  });
  assert.equal(calls, 1);
});

test("returns envelope metadata for paginated endpoints", async () => {
  const api = createApiClient({
    baseUrl: "https://store.example/api/v1",
    fetchImpl: async () => Response.json({
      success: true,
      data: [{ id: "101" }],
      error: null,
      meta: { page: 2, limit: 20, total: 21, total_pages: 2 },
    }),
  });

  assert.deepEqual(await api.requestWithMeta("/products?page=2"), {
    data: [{ id: "101" }],
    meta: { page: 2, limit: 20, total: 21, total_pages: 2 },
  });
});

test("rejects paths that escape the configured API base", async () => {
  const api = createApiClient({ baseUrl: "https://store.example/api/v1", fetchImpl: fetch });
  await assert.rejects(api.request("//attacker.example/path"), /root-relative/);
  await assert.rejects(api.request("/../admin"), /remain under/);
});

test("resolves API media paths against the API origin", () => {
  assert.equal(resolveMediaUrl("/uploads/item.webp", "https://store.example/api/v1"), "https://store.example/uploads/item.webp");
  assert.equal(resolveMediaUrl("https://cdn.example/item.webp", "https://store.example/api/v1"), "https://cdn.example/item.webp");
});

test("resolves storefront seed assets separately from API uploads", () => {
  assert.equal(resolveMediaUrl("/images/item.webp", "https://api.example/api/v1", "https://shop.example"), "https://shop.example/images/item.webp");
  assert.equal(resolveMediaUrl("/uploads/item.webp", "https://api.example/api/v1", "https://shop.example"), "https://api.example/uploads/item.webp");
});
