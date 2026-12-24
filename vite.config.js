import { defineConfig } from "vite";

import react from "@vitejs/plugin-react";

// ==========================================
// VITE CONFIGURATION
// ==========================================

export default defineConfig({
  plugins: [
    react(),
  ],

  server: {
    port: 5173,

    host: "localhost",

    strictPort: true,

    cors: false,
  },

  preview: {
    port: 4173,

    host: "localhost",

    strictPort: true,

    cors: false,
  },

  build: {
    outDir: "dist",

    emptyOutDir: true,
  },
});