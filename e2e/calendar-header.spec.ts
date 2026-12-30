import { expect, test } from '@playwright/test';

for (const viewport of [{ width: 1920, height: 960 }, { width: 390, height: 820 }]) {
  test(`the calendar header does not shift or flash on reload at ${viewport.width}px`, async ({ page }) => {
    await page.route('https://cfa-test.invalid/**', route =>
      route.fulfill({ json: route.request().url().includes('/rpc/') ? null : [] }),
    );
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.addInitScript(() => {
      localStorage.setItem('cfa-artes:entrada-aa', '1');
      sessionStorage.setItem('cfa-readonly-visitor', 'true');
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

    const anchor = page.locator('header.cfa-holiday-header + .cfa-holiday-anchor');
    await expect(anchor.locator('.cfa-holiday-lights svg')).toBeVisible();
    await expect(page.locator('header .cfa-holiday-lights')).toHaveCount(0);
    const decoration = await anchor.evaluate(el => {
      const svg = el.querySelector('svg')!;
      return {
        height: el.getBoundingClientRect().height,
        clipPath: getComputedStyle(svg).clipPath,
        background: getComputedStyle(el).backgroundColor,
      };
    });
    expect(decoration).toEqual({ height: 0, clipPath: 'none', background: 'rgba(0, 0, 0, 0)' });
    // Force enough real page scroll even when the mocked calendar is short.
    const start = await anchor.evaluate(el => {
      const spacer = document.createElement('div');
      spacer.style.height = '140vh';
      document.body.append(spacer);
      return el.getBoundingClientRect().top;
    });
    await page.evaluate(() => window.scrollTo(0, 380));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(350);
    const after = await anchor.evaluate(el => {
      const shell = el.parentElement!;
      const header = shell.querySelector('header')!;
      const lights = el.querySelector('.cfa-holiday-lights')!;
      const nav = header.querySelector('.section-dock')!;
      return {
        top: el.getBoundingClientRect().top,
        headerBottom: header.getBoundingClientRect().bottom,
        shellTop: shell.getBoundingClientRect().top,
        shellBackground: getComputedStyle(shell).backgroundColor,
        lightsPointerEvents: getComputedStyle(lights).pointerEvents,
        navPosition: getComputedStyle(nav).position,
      };
    });
    expect(Math.abs(after.top - start)).toBeLessThan(1);
    expect(Math.abs(after.top - after.headerBottom)).toBeLessThan(1);
    expect(after.shellTop).toBe(0);
    expect(after.shellBackground).toBe('rgba(0, 0, 0, 0)');
    expect(after.lightsPointerEvents).toBe('none');
    if (viewport.width < 761) expect(after.navPosition).toBe('fixed');
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

    const month = await page.locator('.period-month').textContent();
    await page.getByRole('button', { name: 'Siguiente', exact: true }).click();
    await expect(page.locator('.period-month')).not.toHaveText(month ?? '');
  });
}
