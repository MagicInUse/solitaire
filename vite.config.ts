import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * GitHub Pages cannot send response headers, so the policy travels in the page.
 * The game loads nothing from anywhere else; this makes the browser enforce it.
 *
 * Build only: the dev server relies on inline scripts and a websocket.
 * `frame-ancestors` is ignored in a meta tag, so framing is not covered.
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

function contentSecurityPolicy(): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [{
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
      injectTo: 'head-prepend',
    }],
  }
}

export default defineConfig({
  base: '/',
  plugins: [
    tailwindcss(),
    react(),
    contentSecurityPolicy(),
    VitePWA({
      // 'prompt' — never auto-reloads the page mid-game. The UpdateBanner
      // component in App.tsx surfaces the update to the user when they're idle.
      registerType: 'prompt',
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Solitaire by MagicApps',
        short_name: 'Solitaire',
        description: 'Offline-first Klondike Solitaire by MagicApps',
        lang: 'en',
        theme_color: '#1d1e2c',
        background_color: '#1d1e2c',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        scope: '/',
        id: 'magicapps-solitaire',
        categories: ['games', 'entertainment'],
        icons: [
          {
            src: 'pwa-64x64.png',
            sizes: '64x64',
            type: 'image/png',
          },
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        // Not needed to play offline: launch images for iOS, which stores the one
        // it uses itself, and the full-size artwork the icons are generated from.
        globIgnores: ['apple-splash-*.png', 'splash.png', 'favicon.png'],
        // Essential for SPA offline: serve the cached app shell for any
        // navigation request that isn't explicitly precached.
        navigateFallback: 'index.html',
        // Remove stale precache partitions left by previous builds so storage
        // doesn't grow unboundedly across deploys.
        cleanupOutdatedCaches: true,
        // NOTE: skipWaiting and clientsClaim are intentionally omitted.
        // registerType:'prompt' means the new SW waits until the user confirms
        // via UpdateBanner. Forcing activation here would cause asset-version
        // mismatches mid-session (new SW + old page assets).
        runtimeCaching: [
          {
            // Images left out of the precache, kept once they have been used.
            urlPattern: /\.(?:png|ico|svg|woff2)$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'static-assets',
              expiration: {
                maxEntries: 128,
                maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
              },
            },
          },
        ],
      },
    }),
  ],
})
