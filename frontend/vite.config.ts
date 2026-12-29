import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, fileURLToPath(new URL(".", import.meta.url)), "BACKEND_");
  const target = mode === "e2e"
    ? "http://127.0.0.1:18082"
    : env.BACKEND_PROXY_TARGET || "http://127.0.0.1:18080";

  return {
    plugins: [react(), tailwindcss()],
    ...(mode === "e2e"
      ? { define: { "import.meta.env.VITE_API_BASE_URL": JSON.stringify("/api/v1") } }
      : {}),
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    server: {
      proxy: {
        "/api": { target, changeOrigin: true },
        "/uploads": { target, changeOrigin: true },
      },
    },
  };
});
