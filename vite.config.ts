/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

/** Absolute path to a folder under the project root (no @types/node needed). */
const at = (p: string) => new URL(p, import.meta.url).pathname;

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'icon.svg',
        'icon-maskable.svg',
        'icon-192.png',
        'icon-512.png',
        'icon-maskable-192.png',
        'icon-maskable-512.png',
        'apple-touch-icon.png',
        'notification-badge.png',
      ],
      manifest: {
        id: '/',
        name: 'Evermore — Wedding Planner',
        short_name: 'Evermore',
        description:
          'Plan your wedding — timeline, vendors, budget, tasks, seserahan and contacts, all on your device.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait-primary',
        background_color: '#E8E8E4',
        theme_color: '#ffffff',
        categories: ['lifestyle', 'productivity'],
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: '/icon-maskable.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
        ],
      },
      workbox: {
        // `webp` covers the avatar portraits: the planner is offline-first, so
        // leaving them out would fall the couple back to bare initials offline.
        globPatterns: ['**/*.{js,css,html,svg,woff2,webp}'],
        globIgnores: ['**/firebase-messaging-sw.js'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/firebase-messaging-sw\.js$/],
      },
    }),
  ],
  resolve: {
    alias: {
      '@domain': at('./src/domain'),
      '@application': at('./src/application'),
      '@infrastructure': at('./src/infrastructure'),
      '@presentation': at('./src/presentation'),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './vitest.setup.ts',
    css: true,
  },
});
