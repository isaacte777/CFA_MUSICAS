import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
const p = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
export default defineConfig({ root: p('./gh-pages'), base: process.env['PAGES_BASE'] ?? '/', envDir: p('./'), plugins: [react(), tailwindcss()], resolve: { alias: [ { find: /^@\/assets\/cfa-playback-bridge\.zip\.asset\.json$/, replacement: p('./gh-pages/shims/bridge-asset.ts') }, { find: /^@\/lib\/tenant\.functions$/, replacement: p('./gh-pages/shims/tenant.browser.ts') }, { find: /^(@\/lib|\.)\/(services|admin)\.functions$/, replacement: p('./gh-pages/shims/services.browser.ts') }, { find: /^@\/assets\/.*\.asset\.json$/, replacement: p('./gh-pages/shims/asset.ts') }, { find: /^@tanstack\/react-start$/, replacement: p('./gh-pages/shims/react-start.ts') }, { find: '@', replacement: p('./src') } ] }, build: { outDir: p('./gh-pages-dist'), emptyOutDir: true } });
