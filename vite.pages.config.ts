// Static build for GitHub Pages (https://isaacte777.github.io/CFA_MUSICAS/). Separate from the Lovable app build.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

const p = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
export default defineConfig({
  root: p('./gh-pages'),
  base: process.env.PAGES_BASE ?? '/CFA_MUSICAS/',
  envDir: p('./'),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      { find: /^(@\/lib|\.)\/services\.functions$/, replacement: p('./gh-pages/shims/services.browser.ts') },
      { find: /^@\/assets\/.*\.asset\.json$/, replacement: p('./gh-pages/shims/asset.ts') },
      { find: /^@tanstack\/react-start$/, replacement: p('./gh-pages/shims/react-start.ts') },
      { find: /^@tanstack\/react-router$/, replacement: p('./gh-pages/shims/react-router.tsx') },
      { find: '@', replacement: p('./src') },
    ],
  },
  build: { outDir: p('./gh-pages-dist'), emptyOutDir: true },
});
