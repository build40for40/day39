import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

export default defineConfig({
  base: "/day39/",
  build: { outDir: "dist/day39", emptyOutDir: true },
  plugins: [vue()],
  server: {
    port: 5173,
    strictPort: true,
    // The API Worker runs beside this on 8788. Host stays localhost:5173, so sign-in redirects come back here.
    proxy: { "/day39/api": { target: "http://localhost:8788" } },
  },
});
