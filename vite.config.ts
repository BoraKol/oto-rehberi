import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        // Explicit stable vendor chunks; return undefined for lazy deps (jspdf, html2canvas, etc.)
        // so their transitive dependencies stay strictly inside their lazy async chunks.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          const normalized = id.replace(/\\/g, '/');
          if (
            normalized.includes('/node_modules/react/') ||
            normalized.includes('/node_modules/react-dom/') ||
            normalized.includes('/node_modules/scheduler/')
          ) {
            return 'vendor-react';
          }
          if (normalized.includes('/node_modules/three/')) return 'vendor-three';
          if (
            normalized.includes('/node_modules/recharts/') ||
            normalized.includes('/node_modules/d3-')
          ) {
            return 'vendor-charts';
          }
          if (
            normalized.includes('/node_modules/firebase/') ||
            normalized.includes('/node_modules/@firebase/')
          ) {
            return 'vendor-firebase';
          }
          if (
            normalized.includes('/node_modules/lucide-react/') ||
            normalized.includes('/node_modules/sonner/')
          ) {
            return 'vendor-ui';
          }
          return undefined;
        },
      },
    },
  },
});
