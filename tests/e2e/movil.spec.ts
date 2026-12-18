// SPDX-License-Identifier: AGPL-3.0-or-later
// ATM-030: en pantallas táctiles se ve la imagen fija y el 3D no arranca hasta el primer gesto.
import { expect, test } from '@playwright/test';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 412, height: 915 } });

test('táctil: imagen fija hasta el primer gesto', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.globe-poster')).toBeVisible();
  await expect(page.getByText('Toca la pantalla para activar el globo 3D.')).toBeVisible();
  expect(await page.evaluate(() => !!(window as { __globe?: unknown }).__globe)).toBe(false);
});
