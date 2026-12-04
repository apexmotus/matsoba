import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Served at matsobafloral.co.za/admin; built into the site's dist/ after build-site.mjs runs.
export default defineConfig({
  base: '/admin/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, '../shared'),
      '@rules': path.resolve(__dirname, '../supabase/functions/_shared'),
    },
  },
  server: { port: 5174, fs: { allow: ['..'] } },
  build: { outDir: '../dist/admin', emptyOutDir: true, chunkSizeWarningLimit: 700 },
});
