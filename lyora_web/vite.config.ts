import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

const spaHtmlBypass = (request: { headers: { accept?: string } }) =>
  request.headers.accept?.includes('text/html') ? '/index.html' : undefined;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    exclude: ['e2e/**', 'node_modules/**', 'dist/**'],
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
      '@core': path.resolve(import.meta.dirname, './src/core'),
      '@features': path.resolve(import.meta.dirname, './src/features'),
      '@ui': path.resolve(import.meta.dirname, './src/ui'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/health': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        bypass: spaHtmlBypass,
      },
      '/auth': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        bypass: spaHtmlBypass,
      },
      '/users': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        bypass: spaHtmlBypass,
      },
      '/posts': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        bypass: spaHtmlBypass,
      },
      '/friends': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        // `/friends` cũng là route của SPA. Khi người dùng F5/navigate trực tiếp,
        // để Vite trả index.html thay vì proxy document request sang Nest API.
        bypass: spaHtmlBypass,
      },
      '/notifications': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        bypass: spaHtmlBypass,
      },
      '/conversations': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        bypass: spaHtmlBypass,
      },
    },
  },
});
