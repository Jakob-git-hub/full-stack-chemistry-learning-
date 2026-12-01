import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    open: true,
  },
  build: {
    rollupOptions: {
      output: {
        // Vendor-Code-Splitting: schwere Drittanbieter-Abhängigkeiten in
        // eigene Chunks auslagern, damit sie vom Browser separat gecacht
        // werden können und App-Änderungen den Vendor-Cache nicht ungültig machen.
        manualChunks: {
          vendor: ["react", "react-dom", "react-dom/client"],
          appwrite: ["appwrite"],
        },
      },
    },
  },
  test: {
    environment: "jsdom",
    environmentOptions: {
      jsdom: {
        url: "http://localhost",
      },
    },
    setupFiles: "./src/setupTests.js",
  },
});