import { expect, test } from '@playwright/test';

for (const viewport of [{ width: 1440, height: 900 }, { width: 320, height: 568 }]) {
  test(`the calendar opens the CFA double panel at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route('https://cfa-test.invalid/**', route =>
      route.fulfill({ json: route.request().url().includes('/rpc/') ? null : [] }),
    );
    await page.addInitScript(() => { localStorage.setItem('cfa-artes:entrada-aa', '1'); sessionStorage.setItem('cfa-readonly-visitor', 'true'); });
    await page.goto('/');
    const entry = page.getByRole('link', { name: 'Ingresar', exact: true }).filter({ visible: true }).first();
    await entry.click();
    const modal = page.getByRole('dialog', { name: 'Acceso de administrador' });
    await expect(modal.getByRole('heading', { name: 'Acceso a CFA Músicas' })).toBeVisible();
    const brandPanel = modal.locator('.admin-access-brand');
    await expect(brandPanel.getByRole('img', { name: 'CFA Artes' })).toBeVisible();
    await expect(brandPanel).toHaveText('');
    await expect(brandPanel.locator('.admin-brand-staff')).toBeVisible();
    const layout = await modal.locator('.admin-access-grid').evaluate(grid => {
      const panel = grid.querySelector('.admin-access-brand')!;
      const brand = panel.getBoundingClientRect();
      const logo = grid.querySelector('.admin-brand-logo')!.getBoundingClientRect();
      const swatch = document.createElement('span');
      swatch.style.backgroundColor = 'var(--brand)';
      panel.append(swatch);
      const brandColor = getComputedStyle(panel).backgroundColor === getComputedStyle(swatch).backgroundColor;
      swatch.remove();
      const form = grid.querySelector('.admin-access-content')!.getBoundingClientRect();
      const bounds = grid.getBoundingClientRect();
      const decoration = grid.querySelector('.admin-staff-motion')!;
      return {
        nextTo: form.left > brand.left,
        centered: Math.abs(logo.left + logo.width / 2 - (brand.left + brand.width / 2)) < 1
          && Math.abs(logo.top + logo.height / 2 - (brand.top + brand.height / 2)) < 1,
        brandColor,
        gradient: getComputedStyle(panel).backgroundImage.startsWith('radial-gradient('),
        below: form.top > brand.top + 8,
        fits: bounds.left >= 0 && bounds.right <= innerWidth,
        moving: getComputedStyle(decoration).display !== 'none',
      };
    });
    const wide = viewport.width > 565;
    expect(layout).toEqual({ nextTo: wide, below: !wide, fits: true, moving: false, centered: true, brandColor: true, gradient: true });

    const password = modal.getByLabel('Contraseña', { exact: true });
    await expect(password).toHaveAttribute('type', 'password');
    await modal.getByRole('button', { name: 'Mostrar contraseña' }).click();
    await expect(password).toHaveAttribute('type', 'text');
    await modal.getByRole('button', { name: 'Ocultar contraseña' }).click();
    await expect(password).toHaveAttribute('type', 'password');
    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);
    await expect(entry).toBeFocused();
  });
}

test('the direct access page still submits only through the existing sign-in flow', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await page.route('https://cfa-test.invalid/**', route => {
    const url = route.request().url();
    if (url.includes('/auth/v1/token')) {
      expect(route.request().postDataJSON()).toMatchObject({
        email: 'equipo@ejemplo.com',
        password: 'valor-de-prueba',
      });
      return route.fulfill({ status: 400, json: { error_code: 'invalid_credentials', msg: 'Invalid login credentials' } });
    }
    return route.fulfill({ json: url.includes('/rpc/') ? null : [] });
  });
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Acceso a CFA Músicas' })).toBeVisible();
  await page.getByLabel('Correo electrónico', { exact: true }).fill('equipo@ejemplo.com');
  await page.getByLabel('Contraseña', { exact: true }).fill('valor-de-prueba');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page.getByRole('alert')).toContainText('No se pudo iniciar sesión');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(740);
});
