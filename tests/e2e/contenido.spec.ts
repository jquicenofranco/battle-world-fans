// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from '@playwright/test';
import { hydrated } from './util';

test('AC-CNT: la lista tiene los 55 dominios y cada ficha se lee sin 3D', async ({ page }) => {
  await page.goto('/dominios');
  await expect(page.locator('main li a[href^="/dominios/"]')).toHaveCount(55);
  await page.goto('/dominios/el-escudo');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('El Escudo');
  await expect(page.locator('main')).toContainText('Estado');
});

test('AC-CNT: el buscador lleva a la ficha con teclado', async ({ page }) => {
  await page.goto('/acerca');
  await hydrated(page);
  const box = page.getByRole('combobox', { name: /buscar/i });
  await box.fill('egyp');
  await box.press('Enter');
  await expect(page).toHaveURL(/\/dominios\/egyptia(#.*)?$/, { timeout: 15_000 });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Egyptia');
});

test('CNT-040: el buscador encuentra texto de las fichas con Pagefind', async ({ page }) => {
  await page.goto('/acerca');
  await hydrated(page);
  const box = page.getByRole('combobox', { name: 'Buscar dominio, lugar o personaje' });
  // «palmerales» solo aparece en el texto de Egyptia, no en ningún nombre.
  await box.fill('palmerales');
  const option = page.getByRole('option', { name: /Egyptia/ });
  await expect(option).toBeVisible({ timeout: 15_000 });
  await expect(option.locator('mark')).toHaveText(/palmerales/i);
  await expect(option.getByRole('link')).toHaveAttribute('href', '/dominios/egyptia');
});

test('CIN-011: los spoilers están ocultos por defecto y se pueden mostrar', async ({ page }) => {
  await page.goto('/dominios/el-escudo');
  await hydrated(page);
  const sp = page.locator('details.spoiler').first();
  await expect(sp).toBeHidden();
  await page.getByRole('button', { name: 'Capas' }).click();
  await page.getByLabel('Mostrar spoilers').check();
  await expect(sp).toBeVisible();
});

test('NFR-005: sin GPU el globo se apaga y el atlas sigue usable', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'solo Chromium headless corre sin GPU (SwiftShader)');
  await page.goto('/');
  await expect(page.getByRole('status')).toContainText(/aceleración gráfica|WebGL|globo/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Battleworld Atlas');
});

test('C-048: cada ficha cita Wikipedia como fuente', async ({ page }) => {
  for (const path of ['/dominios/doomstadt', '/personajes/doom', '/acerca']) {
    await page.goto(path);
    await expect(
      page.locator('a[href="https://en.wikipedia.org/wiki/Battleworld"]').first(),
    ).toBeVisible();
  }
});

test('ciudades: están en su lista y el buscador las encuentra por «ciudad»', async ({ page }) => {
  await page.goto('/lugares');
  await expect(page.locator('main section').first().locator('a')).toHaveCount(12); // 11 con edificios + New Attilan
  await hydrated(page);
  await page.getByRole('combobox', { name: /buscar/i }).fill('ciudad');
  // X-City no lleva «ciudad» en el nombre: sale por su tipo
  await page.getByRole('option', { name: /X-City/ }).click();
  await expect(page).toHaveURL(/\/lugares\/ciudad-de-x-topia(#.*)?$/, { timeout: 15_000 });
  await expect(page.locator('[data-fly]')).toHaveAttribute('data-fly', /^32\.753/);
});
