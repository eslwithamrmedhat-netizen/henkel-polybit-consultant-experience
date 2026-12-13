import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { viteSingleFile } from 'vite-plugin-singlefile';
import path from 'node:path';

// `vite build --mode artifact` → one self-contained HTML file for claude.ai (no service worker).
export default defineConfig(({ mode }) => {
  const artifact = mode === 'artifact';
  return {
    base: './',
    resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
    plugins: [
      react({ jsxImportSource: '@/jsx' }),
      tailwindcss(),
      artifact && {
        name: 'artifact-head',
        transformIndexHtml: (html: string) => html.replace(/\s*<link rel="(icon|apple-touch-icon|apple-touch-startup-image)"[^>]*>/g, ''),
      },
      artifact
        ? viteSingleFile({ removeViteModuleLoader: true })
        : VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['icons/*.png', 'favicon.svg'],
            manifest: {
              name: 'LOCK IN',
              short_name: 'LOCK IN',
              description: 'Your AI training partner: a plan for every day, logged as you train.',
              theme_color: '#08080a',
              background_color: '#08080a',
              display: 'standalone',
              orientation: 'portrait',
              start_url: './',
              scope: './',
              icons: [
                { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
                { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
                { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
                // Android themed icons (home screen in the system's colours)
                { src: 'icons/icon-monochrome-512.png', sizes: '512x512', type: 'image/png', purpose: 'monochrome' },
              ],
            },
            workbox: {
              globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2}'],
              maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
              navigateFallback: 'index.html',
              // Server pages (the WHOOP sign-in and its "connected" page) must reach the network, not the app shell.
              navigateFallbackDenylist: [/^\/api\//],
              // Web push: show reminders sent by the server and open the right screen on tap.
              importScripts: ['push-sw.js'],
              // The form-check pose model (~55 MB) is fetched only when someone opens the form check,
              // then kept in its own cache for offline use.
              // iOS loads the launch images (splash/) itself when the app is added to the home screen.
              globIgnores: ['mediapipe/**', 'splash/**'],
              runtimeCaching: [
                {
                  urlPattern: ({ url }: { url: URL }) => url.pathname.includes('/mediapipe/') || (url.hostname === 'storage.googleapis.com' && url.pathname.startsWith('/mediapipe-models/')),
                  handler: 'CacheFirst',
                  options: { cacheName: 'lockin-pose-model', expiration: { maxEntries: 8 } },
                },
              ],
            },
          }),
    ],
    build: artifact
      ? { outDir: 'dist-artifact', assetsInlineLimit: 100_000_000, cssCodeSplit: false, chunkSizeWarningLimit: 100_000 }
      : {
          rollupOptions: {
            output: { manualChunks: { react: ['react', 'react-dom', 'react-router-dom'], motion: ['framer-motion'] } },
          },
        },
    test: { environment: 'node', setupFiles: ['src/test-setup.ts'] },
  } as any;
});
