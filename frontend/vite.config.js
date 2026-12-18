import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        // Phase 10: installable mobile app (Android: Chrome menu → "Install app" / "Add to Home screen")
        id: '/', // same identity as the Phase 1–9 install, so existing installs update in place
        name: 'CampusConnect AI',
        short_name: 'CampusConnect',
        description: 'Campus announcements, exam and placement updates, and emergency alerts.',
        lang: 'en',
        categories: ['education', 'productivity'],
        theme_color: '#0B1F4B',
        background_color: '#0B1F4B',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/m',
        scope: '/',
        shortcuts: [
          { name: 'Announcements', short_name: 'Feed', url: '/m/feed', icons: [{ src: 'pwa-192.png', sizes: '192x192' }] },
          { name: 'Notifications', short_name: 'Alerts', url: '/m/notifications', icons: [{ src: 'pwa-192.png', sizes: '192x192' }] },
        ],
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Never cache API responses in the service worker: screen status, emergency alerts and
        // announcements must always be live. Offline copies of announcements the user already
        // opened are kept by the app itself (src/mobile/offlineStore.js) with a visible "saved at"
        // time, and emergency alerts are never stored.
        navigateFallbackDenylist: [/^\/api\//, /^\/socket\.io\//],
        runtimeCaching: [],
        // Phase 10: push notification handlers
        importScripts: ['push-sw.js'],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:5000', changeOrigin: true },
      '/socket.io': { target: 'http://localhost:5000', ws: true },
    },
  },
});
