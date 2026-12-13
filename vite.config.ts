/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// `npm run build:standalone` makes a copy of the site that works from any
// folder and from file:// (double-click index.html): relative paths, one
// classic script (browsers block module scripts on file://).
const standalone = process.env.VITE_STANDALONE === '1'

export default defineConfig({
  base: standalone ? './' : '/',
  plugins: [
    react(),
    tailwindcss(),
    standalone && {
      name: 'classic-script',
      enforce: 'post' as const,
      transformIndexHtml: (html: string) =>
        html.replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/, '<script defer src="$1"></script>'),
    },
  ],
  build: {
    target: 'es2020',
    // three.js (~250 KB gzipped) is lazy-loaded after first paint.
    chunkSizeWarningLimit: standalone ? 4000 : 1200,
    ...(standalone && {
      outDir: 'website',
      modulePreload: false,
      rollupOptions: { output: { format: 'iife' as const, inlineDynamicImports: true } },
    }),
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'supabase/functions/**/*.test.ts', 'scripts/**/*.test.mjs'],
  },
})
