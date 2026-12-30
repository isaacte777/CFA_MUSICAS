import { expect, test } from '@playwright/test';
for (const width of [320, 390, 1366]) {
  test(`principal access and explicit visitor at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:900});
    await page.route('https://cfa-test.invalid/**',route=>route.fulfill({
      json: route.request().url().includes('legacy_public_church_id')?null:[],
    }));
    await page.addInitScript(()=>localStorage.setItem('cfa-artes:entrada-aa','1'));
    await page.goto('/');
    await expect(page.getByLabel('Código personal')).toBeVisible();
    await expect(page.getByRole('button',{name:'Iniciar sesión'})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    await page.getByRole('button',{name:/continuar como visitante/i}).click();
    await expect(page.getByRole('tab',{name:'Calendario'})).toBeVisible();
    await expect(page.getByRole('button',{name:'Acceso de músicos'})).toHaveCount(0);
  });
}
