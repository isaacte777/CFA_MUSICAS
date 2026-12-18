import { expect, test } from '@playwright/test';

for (const viewport of [{ width: 1920, height: 960 }, { width: 390, height: 820 }]) {
  test(`the calendar header does not shift or flash on reload at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.addInitScript(() => {
      localStorage.setItem('cfa-artes:entrada-aa', '1');
      const samples: { gap: number; opacity: string; transform: string; label: string }[] = [];
      Object.assign(window, { cfaHeaderSamples: samples });
      function sample() {
        const header = document.querySelector('.app-header.cfa-holiday-header');
        const strip = document.querySelector('.sub-bar');
        const label = document.querySelector('.period-label');
        if (header && strip && label && scrollY === 0) {
          const style = getComputedStyle(strip);
          samples.push({
            gap: strip.getBoundingClientRect().top - header.getBoundingClientRect().bottom,
            opacity: style.opacity,
            transform: style.transform,
            label: getComputedStyle(label).opacity,
          });
        }
        if (samples.length < 20) requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    });

    await page.goto('/');
    await expect(page.locator('.sub-bar')).toBeVisible();
    await page.reload();
    type Sample = { gap: number; opacity: string; transform: string; label: string };
    const readSamples = () => page.evaluate(() =>
      (window as Window & { cfaHeaderSamples: Sample[] }).cfaHeaderSamples);
    await expect.poll(async () => (await readSamples()).length).toBe(20);
    for (const sample of await readSamples()) {
      expect(Math.abs(sample.gap)).toBeLessThan(1);
      expect(sample.opacity).toBe('1');
      expect(sample.transform).toBe('none');
      expect(sample.label).toBe('1');
    }

    await expect(page.locator('.cfa-holiday-lights svg')).toBeVisible();
    const month = await page.locator('.period-month').textContent();
    await page.getByRole('button', { name: 'Siguiente', exact: true }).click();
    await expect(page.locator('.period-month')).not.toHaveText(month ?? '');
  });
}
