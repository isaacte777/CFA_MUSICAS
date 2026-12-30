import { expect, test } from '@playwright/test';

for (const width of [1440, 390]) {
  test(`annual calendar marks only visible loaded lists at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.setFixedTime(new Date('2026-12-20T15:00:00Z'));
    await page.addInitScript(() => { localStorage.setItem('cfa-artes:entrada-aa', '1'); sessionStorage.setItem('cfa-readonly-visitor', 'true'); });
    await page.route('https://cfa-test.invalid/**', route => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith('/legacy_public_church_id')) return route.fulfill({ json: null });
      if (path.endsWith('/list_public_services')) {
        const content = { roles: [], voces: [], sections: [] };
        return route.fulfill({ json: [
          { service_date: '2026-12-05', updated_at: '2026-12-03T16:00:00Z', content: { ...content, publishSchedule: true } },
          { service_date: '2026-12-06', updated_at: '2026-12-03T16:00:00Z', content: { ...content, publishSchedule: false } },
        ] });
      }
      return route.fulfill({ json: [] });
    });
    await page.goto('/');
    await page.getByRole('tab', { name: 'Año completo', exact: true }).click();
    const years = page.locator('#tab-year');
    const loaded = years.locator('#year-day-2026-12-05');
    const draft = years.locator('#year-day-2026-12-06');
    const empty = years.locator('#year-day-2026-12-12');
    await expect(loaded.locator('.yd-list-status .icon')).toBeVisible();
    await expect(loaded).toHaveAccessibleDescription(/Lista cargada/);
    await expect(draft.locator('.yd-list-status')).toHaveCount(0);
    await expect(empty.locator('.yd-list-status')).toHaveCount(0);
    const december = years.locator('.month-card').filter({ has: page.getByRole('heading', { name: 'Diciembre', exact: true }) });
    const count = await december.locator('.yd-list-status').count();
    await expect(december.locator('.month-card-head span')).toHaveText(new RegExp(`^${count}/\\d+ listas$`, 'i'));
    await loaded.click();
    await expect(page.locator('.service-panel')).toBeVisible();
  });
}
