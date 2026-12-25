import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Relative Pfade: Die fertige App läuft so in jedem Unterordner,
  // z. B. auf GitHub Pages oder später auf einem eigenen Server.
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // Neue Versionen erst nach Antippen laden, damit nie eine Eingabe verloren geht.
      registerType: 'prompt',
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png}'], cleanupOutdatedCaches: true },
      manifest: {
        name: 'Brühbuch',
        short_name: 'Brühbuch',
        description: 'Bohnen, Bezüge und Rezepte festhalten und guten Kaffee wiederholen.',
        lang: 'de',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#ffffff',
        theme_color: '#ffffff',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { environment: 'node' },
})
