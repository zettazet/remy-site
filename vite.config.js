import { defineConfig } from "vite";
export default defineConfig(({ mode }) => ({
  server: { host: "0.0.0.0", proxy: { "/api": "http://127.0.0.1:3000" } },
  build: {
    chunkSizeWarningLimit: 650,
    outDir: mode === "demo" ? "dist-demo" : "dist",
  },
}));
