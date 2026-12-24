import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Relative Pfade: Die fertige App läuft so in jedem Unterordner,
  // z. B. auf GitHub Pages oder später auf einem eigenen Server.
  base: './',
  plugins: [react(), tailwindcss()],
  test: { environment: 'node' },
})
