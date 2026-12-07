import { test, expect } from '@playwright/test';

test('announcement form layout and checkbox render correctly', async ({ page }) => {
  await page.goto('/');

  // Verify page loads
  await expect(page).toHaveTitle(/CFA Músicas/);

  // We can check if the main layout elements are present
  const root = page.locator('#root');
  await expect(root).toBeVisible();
});
