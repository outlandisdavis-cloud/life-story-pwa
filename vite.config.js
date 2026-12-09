import fs from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Project site: https://outlandisdavis-cloud.github.io/life-story-pwa/
const BASE = '/life-story-pwa/'

// GitHub Pages has no SPA rewrite. Unknown paths return 404.html, so the
// production build publishes a copy of the app shell under that name.
function pagesSpaFallback() {
  return {
    name: 'pages-spa-fallback',
    apply: 'build',
    closeBundle() {
      const outDir = path.resolve('dist')
      const indexFile = path.join(outDir, 'index.html')
      if (!fs.existsSync(indexFile)) return
      fs.copyFileSync(indexFile, path.join(outDir, '404.html'))
    }
  }
}

export default defineConfig({
  base: BASE,
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        // Resolved against Vite's base, so the fallback is /life-story-pwa/index.html.
        navigateFallback: 'index.html',
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/.*\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'googleapis-cache',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 }
            }
          }
        ]
      },
      manifest: {
        name: 'Life Story',
        short_name: 'LifeStory',
        description: 'A local-first PWA to help you sort through your life story',
        theme_color: '#0f172a',
        background_color: '#0f172a',
        display: 'standalone',
        orientation: 'portrait',
        scope: BASE,
        start_url: BASE,
        share_target: {
          action: `${BASE}capture`,
          method: 'GET',
          enctype: 'application/x-www-form-urlencoded',
          params: {
            title: 'title',
            text: 'text',
            url: 'url'
          }
        },
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable'
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      }
    }),
    pagesSpaFallback()
  ],
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 1200
  }
})
