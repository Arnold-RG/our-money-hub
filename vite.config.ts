import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Static build for Render. Created by Arnold Rurangwa / Arnova Group.
export default defineConfig({
  plugins: [react()],
  build: { outDir: "dist", sourcemap: false, assetsInlineLimit: 0, target: "es2020" },
  server: { port: 5173 },
  preview: { port: 4321 },
  test: { include: ["tests/**/*.test.ts"] },
} as any);
