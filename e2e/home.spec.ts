import { test, expect } from '@playwright/test';

test('homepage has correct title and loads app', async ({ page }) => {
  await page.goto('/');

  // Expect a title "to contain" a substring.
  await expect(page).toHaveTitle(/CFA Músicas/);

  // Check that root element or header is rendered
  const root = page.locator('#root');
  await expect(root).toBeVisible();
});
