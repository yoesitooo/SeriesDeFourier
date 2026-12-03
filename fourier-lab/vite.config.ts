/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { VitePWA } from 'vite-plugin-pwa'

// `npm run dev:phone` / `npm run preview:phone` -> HTTPS + red local,
// necesario para que el celular pueda usar la cámara.
export default defineConfig(({ mode }) => {
  const phone = mode === 'phone'
  return {
    base: './',
    plugins: [
      react(),
      ...(phone ? [basicSsl()] : []),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg'],
        manifest: {
          name: 'Fourier Lab',
          short_name: 'Fourier Lab',
          description: 'Series de Fourier de contornos, con cada operación a la vista.',
          lang: 'es',
          display: 'standalone',
          orientation: 'any',
          background_color: '#0f1420',
          theme_color: '#0f1420',
          start_url: './',
          icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,woff2,woff,ttf}'],
          // la IA (runtime WASM de 14 MB y modelos) se guarda la primera vez que se usa
          runtimeCaching: [
            {
              urlPattern: /\.(?:wasm|tflite)$/,
              handler: 'CacheFirst',
              options: { cacheName: 'fourier-lab-ia', expiration: { maxEntries: 8 } },
            },
          ],
        },
      }),
    ],
    build: { chunkSizeWarningLimit: 800 },
    server: { host: phone ? true : undefined },
    preview: { host: phone ? true : undefined },
    test: { include: ['src/tests/**/*.test.ts'], environment: 'node' },
  }
})
