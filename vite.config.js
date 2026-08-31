import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  base: "./",
  plugins: [
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "Awesome Defence Catalogue",
        short_name: "Awesome Defence",
        description: "Searchable catalogue of open-source and public resources for physical defence systems and operational research.",
        theme_color: "#f2f0e8",
        background_color: "#f2f0e8",
        display: "standalone",
        scope: "./",
        start_url: "./",
        icons: [
          {
            src: "pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: "pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        globPatterns: ["**/*.{html,js,css,json,svg,png,jpg,woff2}"],
        globIgnores: ["**/pwa-*.png"],
        navigateFallback: "index.html",
      },
    }),
  ],
  build: {
    target: "es2020",
    sourcemap: true,
  },
});
