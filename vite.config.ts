import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    proxy: {
      '/api/market': {
        target: 'https://query1.finance.yahoo.com',
        changeOrigin: true,
        rewrite: (path) => {
          const url = new URL(path, 'http://localhost');
          const symbol = url.searchParams.get('symbol');
          if (symbol) {
            url.searchParams.delete('symbol');
            const qs = url.searchParams.toString();
            return `/v8/finance/chart/${encodeURIComponent(symbol)}${qs ? `?${qs}` : ''}`;
          }
          return path.replace(/^\/api\/market/, '');
        }
      }
    }
  }
})
