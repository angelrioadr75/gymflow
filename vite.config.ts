import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/gymflow/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'GymFlow - Entrenamientos',
        short_name: 'GymFlow',
        description: 'Organiza y registra tus entrenamientos.',
        theme_color: '#081321',
        background_color: '#081321',
        display: 'standalone',
        orientation: 'portrait',
        lang: 'es',
        icons: [
          {
            src: '/gymflow/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/gymflow/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
        ],
      },
      workbox: {
        navigateFallback: 'index.html',
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      },
    }),
  ],
});