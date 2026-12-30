import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 390, height: 820 }, hasTouch: true });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('cfa-artes:entrada-aa', '1'); sessionStorage.setItem('cfa-readonly-visitor', 'true'); });
  // When running against the locally built Pages app, this avoids a live database.
  await page.route('https://cfa-test.invalid/**', (route) =>
    route.fulfill({ json: route.request().url().split('?')[0].endsWith('legacy_public_church_id') ? null
      : route.request().url().includes('/global_songs?') ? [
          { id: 'test-song', name: 'Canto de prueba', source: 'CFA', lead: '', base_key: 'G', link: '',
            lyrics: '[G]Canto de prueba', updated_at: '2026-01-01T00:00:00Z' },
        ] : [] }),
  );
});

test('mobile Back and Forward revisit sections and remember the previous calendar', async ({ page }) => {
  await page.goto('/');
  const mainTab = (name: string) => page.getByRole('tab', { name, exact: true });
  await mainTab('Calendario').waitFor();
  await page.getByRole('button', { name: 'Anterior', exact: true }).click();
  await page.getByRole('button', { name: 'Sábados', exact: true }).click();
  const month = await page.locator('.period-month').textContent();
  await mainTab('Año completo').click();
  await mainTab('Repertorio').click();
  await page.getByRole('tab', { name: 'Convocados' }).click();
  await mainTab('Playback').click();

  await page.goBack();
  await expect(mainTab('Repertorio')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab', { name: 'Convocados' })).toHaveAttribute('aria-selected', 'true');
  await page.goBack();
  await expect(page.getByRole('tab', { name: 'Canciones' })).toHaveAttribute('aria-selected', 'true');
  await page.goBack();
  await expect(mainTab('Año completo')).toHaveAttribute('aria-selected', 'true');
  await page.goBack();
  await expect(mainTab('Calendario')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.period-month')).toHaveText(month ?? '');
  await expect(page.getByRole('button', { name: 'Sábados', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.goForward();
  await expect(mainTab('Año completo')).toHaveAttribute('aria-selected', 'true');
});

test('mobile Back closes a public service sheet without leaving the calendar', async ({ page }) => {
  await page.goto('/');
  const date = page.locator('.m-day:visible,.cal-cell.day:visible').first();
  await date.click();
  await expect(page.locator('.service-panel')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.service-panel')).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Calendario', exact: true })).toHaveAttribute('aria-selected', 'true');
});


test('Back closes the chat and admin dialog before navigating away', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Sábados', exact: true }).click();
  await page.getByRole('button', { name: 'Abrir asistente de música' }).click();
  await expect(page.getByRole('dialog', { name: 'Asistente CFA Música' })).toBeVisible();
  await page.goBack();
  await expect(page.locator('.music-assistant-panel')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Sábados', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.locator('a.admin-btn:visible').first().click();
  await expect(page.getByRole('dialog', { name: 'Acceso de administrador' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog', { name: 'Acceso de administrador' })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Calendario', exact: true })).toHaveAttribute('aria-selected', 'true');
});

async function mockAndroid(page: Page) {
  await page.addInitScript(() => {
    const win = window as Window & { pressCfaBack?: () => number };
    const callbacks = new Map<number, (event: {canGoBack: boolean}) => void>();
    let id = 0;
    Object.assign(win, {
      androidBridge: {},
      Capacitor: {
        PluginHeaders: [{ name: 'App', methods: [
          { name: 'addListener', rtype: 'callback' }, { name: 'removeListener', rtype: 'promise' },
          { name: 'getInfo', rtype: 'promise' }, { name: 'exitApp', rtype: 'promise' },
        ] }],
        nativeCallback: (_name: string, _method: string, data: {eventName: string}, fn: (event: {canGoBack: boolean}) => void) => {
          const key = ++id;
          if (data.eventName === 'backButton') callbacks.set(key, fn);
          return key;
        },
        nativePromise: async (_name: string, method: string, options: {callbackId: number}) => {
          if (method === 'removeListener') callbacks.delete(options.callbackId);
          if (method === 'exitApp') throw new Error('Unexpected application exit');
          return { version: '99.0.0' };
        },
      },
      pressCfaBack: () => {
        callbacks.forEach(fn => fn({canGoBack: false}));
        return callbacks.size;
      },
    });
  });
  await page.route('https://api.github.com/**', route => route.fulfill({ json: [] }));
}

test('one Android Back closes a lyric, without also leaving Repertorio', async ({ page }) => {
  await mockAndroid(page);
  await page.goto('/');
  const repertoire = page.getByRole('tab', {name: 'Repertorio', exact: true});
  await repertoire.click();
  await page.getByRole('button', {name: 'Ver letra de Canto de prueba'}).click();
  await expect(page.locator('.lyrics-overlay')).toBeVisible();
  expect(await page.evaluate(() => (window as Window & {pressCfaBack: () => number}).pressCfaBack())).toBe(1);
  await expect(page.locator('.lyrics-overlay')).toHaveCount(0);
  await expect(repertoire).toHaveAttribute('aria-selected', 'true');
  expect(await page.evaluate(() => (window as Window & {pressCfaBack: () => number}).pressCfaBack())).toBe(1);
  await expect(page.getByRole('tab', {name: 'Calendario', exact: true})).toHaveAttribute('aria-selected', 'true');
});

test('the native APK closes a service sheet even after Android drops focus', async ({ page }) => {
  await mockAndroid(page);
  await page.goto('/');
  await page.locator('.m-day:visible,.cal-cell.day:visible').first().click();
  const sheet = page.locator('.service-panel');
  await expect(sheet).toBeVisible();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

  const back = () => page.evaluate(() =>
    (window as Window & { __cfaAndroidBack: (canGoBack: boolean) => string }).__cfaAndroidBack(false));
  expect(await back()).toBe('handled');
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Calendario', exact: true })).toHaveAttribute('aria-selected', 'true');
  expect(await back()).toBe('home');
});
