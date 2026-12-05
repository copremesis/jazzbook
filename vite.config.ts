import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { devApi } from './scripts/vite-api.ts'

export default defineConfig({
  plugins: [
    react(),
    devApi(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icon-180.png'],
      manifest: {
        name: 'Jazzbook',
        short_name: 'Jazzbook',
        description: 'Free chord charts and play-along backing for jazz standards.',
        theme_color: '#1e1e1e',
        background_color: '#1e1e1e',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // app, library and every instrument and drum sample (~7 MB) so any song plays offline
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}', 'data/library.json', 'samples/**/*.mp3'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallbackDenylist: [/^\/samples\//, /^\/data\//, /^\/api\//, /^\/privacy/],
        runtimeCaching: [
          {
            urlPattern: /\/samples\/.*\.mp3$/,
            handler: 'CacheFirst',
            options: { cacheName: 'samples', expiration: { maxEntries: 400 } },
          },
        ],
      },
    }),
  ],
  build: { target: 'es2022' },
})
