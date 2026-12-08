import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

const API = process.env.NOVA_API ?? "http://localhost:3000";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg"],
      manifest: {
        name: "CIVIX — Implant civique de Nova Aeternum",
        short_name: "CIVIX",
        description: "L'application officielle du Grand Bal de l'Unité.",
        lang: "fr",
        theme_color: "#0F1A2E",
        background_color: "#0F1A2E",
        display: "standalone",
        orientation: "portrait",
        start_url: "/",
        icons: [{ src: "icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" }],
      },
      workbox: {
        // La coquille est pré-cachée ; les données de jeu passent par l'API (cache IndexedDB côté application).
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//, /^\/rt/],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith("/api/media/"),
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "civix-media",
              expiration: { maxEntries: 200 },
              // Les URL signées changent : la clé de cache ignore la signature.
              plugins: [{ cacheKeyWillBeUsed: async ({ request }) => request.url.split("?")[0] }],
            },
          },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
    host: true,
    proxy: {
      "/api": API,
      "/rt": { target: API, ws: true },
    },
  },
});
