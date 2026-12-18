// SPDX-License-Identifier: AGPL-3.0-or-later
// ATM-030: en pantallas táctiles se ve la imagen fija y el 3D no arranca hasta el primer gesto.
import { expect, test } from '@playwright/test';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 412, height: 915 } });

test('táctil: imagen fija hasta el primer gesto', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.globe-poster')).toBeVisible();
  await expect(page.getByText('Toca la pantalla para activar el globo 3D.')).toBeVisible();
  expect(await page.evaluate(() => !!(window as { __globe?: unknown }).__globe)).toBe(false);
  // El hueco entre la cabecera y el panel es del globo: el aviso legal lo tapaba y se tragaba los gestos.
  expect(await page.evaluate(() => document.elementFromPoint(200, 300)?.tagName)).toBe('CANVAS');
});

test.describe('ayuda de navegación', () => {
  test.use({ hasTouch: false, isMobile: false, viewport: { width: 1280, height: 720 } });
  test('el botón Ayuda y la tecla ? abren la guía de controles', async ({ page }) => {
    await page.goto('/acerca');
    const dlg = page.getByRole('dialog', { name: 'Cómo moverse por Battleworld' });
    // El botón existe antes de que la isla de Svelte se hidrate: se reintenta el clic.
    await expect(async () => {
      await page.getByRole('button', { name: 'Ayuda' }).click();
      await expect(dlg).toBeVisible({ timeout: 1000 });
    }).toPass();
    await expect(dlg.getByText('acercar y alejar').first()).toBeVisible();
    await dlg.getByRole('button', { name: 'Entendido' }).click();
    await expect(dlg).toBeHidden();
    await page.locator('body').press('?');
    await expect(dlg).toBeVisible();
  });
});
