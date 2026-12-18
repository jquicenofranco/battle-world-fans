// SPDX-License-Identifier: AGPL-3.0-or-later
// Demo interactivo: sin GPU no hay vuelos, así que aquí se prueban la tarjeta y los pasos por ruta;
// la detección de gestos de cámara está en tests/unit/demo.test.ts.
import { expect, test } from '@playwright/test';
import { hydrated } from './util';

test('demo: se lanza desde la ayuda, sigue al navegar y Escape lo cierra', async ({ page }) => {
  test.slow(); // en Firefox sin GPU el globo se dibuja por software mientras el demo lo hace volar
  await page.goto('/acerca?calidad=minimo');
  await hydrated(page);
  const dlg = page.getByRole('dialog', { name: 'Cómo moverse por Battleworld' });
  await expect(async () => {
    await page.getByRole('button', { name: 'Ayuda' }).click();
    await expect(dlg).toBeVisible({ timeout: 1000 });
  }).toPass();
  await dlg.getByRole('button', { name: /Ver el demo interactivo/ }).click();
  const demo = page.locator('.demo');
  await expect(demo).toContainText('paso 1 de 9');
  for (let i = 2; i <= 6; i++) {
    await demo.getByRole('button', { name: /Siguiente|Saltar paso/ }).click();
    await expect(demo).toContainText(`paso ${i} de 9`);
  }
  await expect(demo.getByRole('heading')).toHaveText('Busca un lugar');
  const box = page.getByRole('combobox', { name: /buscar/i });
  await expect(box).toHaveAttribute('data-demo-target', '');
  await box.fill('ciudad');
  // Escape con la lista abierta cierra la lista, no el demo
  await box.press('Escape');
  await expect(demo).toBeVisible();
  await box.fill('ciudad del');
  await page.getByRole('option', { name: /2099/ }).click();
  await expect(page).toHaveURL(/\/lugares\/ciudad-2099(#.*)?$/, { timeout: 15_000 });
  await expect(demo).toContainText('✓ Se abrió «Ciudad del 2099»');
  await demo.getByRole('button', { name: 'Salir del demo' }).focus();
  await page.keyboard.press('Escape');
  await expect(demo).toBeHidden();
  await expect(page.locator('[data-demo-target]')).toHaveCount(0);
});

test.describe('táctil', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 412, height: 915 } });
  test('demo: textos táctiles, sin minimapa y con el globo libre', async ({ page }) => {
    await page.goto('/');
    await hydrated(page);
    await page.locator('[data-demo-start]').click();
    const demo = page.locator('.demo');
    await expect(demo).toContainText('paso 1 de 8');
    await demo.getByRole('button', { name: /Siguiente|Saltar paso/ }).click();
    await expect(demo).toContainText('Desliza un dedo');
    await expect(page.locator('main h1')).toBeHidden();
    // el hueco central sigue siendo del globo (o de su aviso si no hay GPU), no del panel
    expect(
      await page.evaluate(
        () => !document.elementFromPoint(200, 300)?.closest('.panel, .legal, .topbar'),
      ),
    ).toBe(true);
  });
});
