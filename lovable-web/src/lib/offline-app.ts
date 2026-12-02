export async function registerOfflineApp() {
  if (!('serviceWorker' in navigator)) return;
  const host = window.location.hostname.toLowerCase();
  const preview = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+\.(?:lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(host)
    || /^project--.+-dev\.(?:lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(host)
    || /(^|\.)(lovableproject\.com|lovableproject-dev\.com|beta\.lovable\.dev)$/.test(host);
  if (!import.meta.env.PROD || window.self !== window.top || preview || new URLSearchParams(window.location.search).get('sw') === 'off') {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.filter(r => [r.active, r.waiting, r.installing].some(worker => worker && new URL(worker.scriptURL).pathname === '/sw.js')).map(r => r.unregister()));
    return;
  }
  try {
    const registration = await navigator.serviceWorker.register('/sw.js');
    if (window.location.pathname !== '/' || !registration.active) return;
    const cache = await caches.open(`workbox-runtime-${registration.scope}`);
    if (!(await cache.match('/'))) await cache.add('/');
  } catch { /* Offline support must not block the live calendar. */ }
}