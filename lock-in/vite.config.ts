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
        transformIndexHtml: (html: string) => html.replace(/\s*<link rel="(icon|apple-touch-icon)"[^>]*>/g, ''),
      },
      artifact
        ? viteSingleFile({ removeViteModuleLoader: true })
        : VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['icons/*.png', 'favicon.svg'],
            manifest: {
              name: 'LOCK IN — 16-Week Hybrid Build',
              short_name: 'LOCK IN',
              description: 'Today has a mission. Execute it.',
              theme_color: '#0a0a0b',
              background_color: '#0a0a0b',
              display: 'standalone',
              orientation: 'portrait',
              start_url: './',
              scope: './',
              icons: [
                { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
                { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
                { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
              ],
            },
            workbox: {
              globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2}'],
              maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
              navigateFallback: 'index.html',
              // Web push: show reminders sent by the server and open the right screen on tap.
              importScripts: ['push-sw.js'],
              // The form-check pose model (~55 MB) is fetched only when someone opens the form check,
              // then kept in its own cache for offline use.
              globIgnores: ['mediapipe/**'],
              runtimeCaching: [
                {
                  urlPattern: ({ url }: { url: URL }) => url.pathname.includes('/mediapipe/'),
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
