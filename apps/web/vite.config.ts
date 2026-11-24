import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:4000',
      '/bal': { target: 'http://localhost:4001', rewrite: (p) => p.replace(/^\/bal/, '') },
    },
  },
});
