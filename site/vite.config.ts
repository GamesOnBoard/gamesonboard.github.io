import { defineConfig } from "vite";

// Relative base so the built site works on GitHub Pages or Cloudflare Pages
// under any path.
export default defineConfig({
  base: "./",
  build: { outDir: "../dist", emptyOutDir: true },
});
