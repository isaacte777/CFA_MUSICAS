import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export function validateWebUrl(input) {
  const url = new URL(input);
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('Usa la dirección HTTPS principal del sitio publicado, sin rutas ni parámetros.');
  if (/^(?:id-preview|preview)(?:-[a-z0-9]+)?--/.test(host) || host.includes('lovableproject') || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || /^project--.+-dev\./.test(host)) throw new Error('No uses una vista previa ni una dirección local: publica primero el sitio.');
  return url.origin + '/';
}

export async function configureWebUrl(input) {
  const url = validateWebUrl(input);
  // Verify publication before changing the installed wrapper destination.
  const response = await fetch(url, { redirect: 'error' });
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) throw new Error('La dirección publicada no responde con una página válida.');
  const configPath = fileURLToPath(new URL('./capacitor.config.json', import.meta.url));
  const config = JSON.parse(await readFile(configPath, 'utf8'));
  config.server = { ...config.server, url, cleartext: false };
  await writeFile(configPath, JSON.stringify(config, null, 2) + '\n');
  console.log('Destino actualizado. Recompila e instala la app para aplicar esta dirección.');
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const input = process.argv[2];
  if (!input) { console.error('Indica la URL HTTPS del sitio publicado.'); process.exitCode = 1; }
  else configureWebUrl(input).catch(error => { console.error(error.message); process.exitCode = 1; });
}
