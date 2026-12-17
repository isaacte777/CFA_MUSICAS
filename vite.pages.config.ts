import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
const p = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));

function offlineCalendar(): Plugin {
  return {
    name: 'cfa-offline-calendar',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const worker = readFileSync(p('./gh-pages/offline-worker.js'), 'utf8');
      const version = createHash('sha256').update(worker);
      const files = ['manifest.json', 'cfa-logo.png', 'favicon.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'];
      for (const file of files) version.update(readFileSync(p('./gh-pages/public/' + file)));
      for (const file of Object.values(bundle)) {
        if (file.fileName !== 'index.html' && !/^assets\/.*\.(js|css|woff2?|svg|png|webp)$/.test(file.fileName)) continue;
        files.push(file.fileName === 'index.html' ? './' : file.fileName);
        version.update(file.fileName).update(file.type === 'chunk' ? file.code : file.source);
      }
      if (!files.includes('./')) this.error('Falta la página inicial del calendario.');
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `const revision = "${version.digest('hex').slice(0, 16)}";\nconst files = ${JSON.stringify(files)};\n${worker}`,
      });
    },
  };
}

export default defineConfig({ root: p('./gh-pages'), base: process.env['PAGES_BASE'] ?? '/', envDir: p('./'), plugins: [react(), tailwindcss(), offlineCalendar()], resolve: { alias: [ { find: /^@\/assets\/cfa-playback-bridge\.zip\.asset\.json$/, replacement: p('./gh-pages/shims/bridge-asset.ts') }, { find: /^@\/lib\/tenant\.functions$/, replacement: p('./gh-pages/shims/tenant.browser.ts') }, { find: /^(@\/lib|\.)\/(services|admin)\.functions$/, replacement: p('./gh-pages/shims/services.browser.ts') }, { find: /^@\/assets\/.*\.asset\.json$/, replacement: p('./gh-pages/shims/asset.ts') }, { find: /^@tanstack\/react-start$/, replacement: p('./gh-pages/shims/react-start.ts') }, { find: '@', replacement: p('./src') } ] }, build: { outDir: p('./gh-pages-dist'), emptyOutDir: true } });
