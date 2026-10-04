import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const isTest = process.env.VITEST === 'true' || process.env.NODE_ENV === 'test';

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    ...(isTest ? [] : [tailwindcss()]),
  ],
  resolve: {
    preserveSymlinks: true,
  },
  server: {
    host: true,
    port: 5173,
    allowedHosts: true,
    fs: {
      strict: false,
    },
    watch: {
      ignored: ['**/dist/**', '**/.git/**', '**/node_modules/**'],
    },
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.js'],
    coverage: {
      provider: 'istanbul',
      reporter: ['text'],
      // Scope to just the files that have tests written so far.
      // Expand include as more test files are added.
      include: ['src/utils/**'],
      exclude: ['src/utils/__tests__/**'],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 75,
        statements: 80,
      },
    },
  },
})
