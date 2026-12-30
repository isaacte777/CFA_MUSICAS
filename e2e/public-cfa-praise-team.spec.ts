import { expect, test } from '@playwright/test';

for (const width of [1440, 390]) {
  test(`a visitor sees the CFA praise team without edit access at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.addInitScript(() => { localStorage.setItem('cfa-artes:entrada-aa', '1'); sessionStorage.setItem('cfa-readonly-visitor', 'true'); });
    const calls: string[] = [];
    await page.route('https://cfa-test.invalid/**', route => {
      const { pathname } = new URL(route.request().url());
      calls.push(pathname);
      if (pathname.endsWith('/rpc/list_public_cfa_praise_team')) {
        return route.fulfill({ json: [
          { name: 'María Ejemplo', functions: ['Voz'] },
          { name: 'Pablo Ejemplo', functions: ['Batería'] },
        ] });
      }
      return route.fulfill({ json: [] });
    });

    await page.goto(width === 390 ? '/' : '/repertorio');
    if (width === 390) await page.getByRole('tab', { name: 'Repertorio', exact: true }).filter({ visible: true }).click();
    await expect(page.getByRole('tab', { name: 'Convocados' })).toBeVisible();
    expect(calls.some(path => path.endsWith('/rpc/list_public_cfa_praise_team'))).toBe(false);
    await page.getByRole('tab', { name: 'Convocados' }).click();
    const panel = page.getByRole('region', { name: 'Personas', exact: true });
    await expect(panel.getByText('María Ejemplo')).toBeVisible();
    await expect(panel.getByText('Batería')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Convocados 2' })).toBeVisible();
    const rolePanel = page.getByRole('region', { name: 'Roles e instrumentos', exact: true });
    if (width === 390) await page.getByRole('button', { name: 'Roles 2' }).click();
    await expect(rolePanel.getByText('Batería')).toBeVisible();
    await expect(rolePanel.getByText('Voz', { exact: true })).toBeVisible();
    await expect(rolePanel.getByRole('button', { name: 'Agregar rol' })).toHaveCount(0);
    if (width === 390) await page.getByRole('button', { name: 'Personas 2' }).click();
    await expect(page.getByRole('button', { name: /Agregar persona|Acciones para|Copiar funciones/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Voces', exact: true }).click();
    await expect(panel.getByText('María Ejemplo')).toBeVisible();
    await expect(panel.getByText('Pablo Ejemplo')).toHaveCount(0);
    expect(calls.some(path => /\/church_roster_people$|\/church_roles$|\/church_memberships$/.test(path))).toBe(false);
  });
}

test('a missing public feed displays an honest status without using local or private rows', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('cfa-readonly-visitor', 'true'));
  await page.route('https://cfa-test.invalid/**', route => route.request().url().endsWith('/rpc/list_public_cfa_praise_team')
    ? route.fulfill({ status: 404, json: { code: 'PGRST202' } })
    : route.fulfill({ json: [] }));
  await page.goto('/repertorio');
  await page.getByRole('tab', { name: 'Convocados' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'No se pudo cargar el equipo de alabanza' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Personas del directorio' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Roles e instrumentos' })).toBeVisible();
  await expect(page.getByText('Roles de referencia', { exact: false })).toBeVisible();
});
