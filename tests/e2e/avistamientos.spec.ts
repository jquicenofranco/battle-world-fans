// SPDX-License-Identifier: AGPL-3.0-or-later
// Avistamientos: el reloj, la elección del punto y la distancia están en tests/unit/sightings.test.ts;
// aquí, que el aviso sale de verdad sobre una ciudad y que se puede apagar.
import { expect, test } from '@playwright/test';
import { hydrated } from './util';

test('avistamientos: la capa existe y sin estar sobre una ciudad no sale ningún aviso', async ({
  page,
}) => {
  await page.goto('/');
  await hydrated(page);
  await expect(async () => {
    await page.getByRole('button', { name: 'Capas' }).click();
    await expect(page.getByLabel('Avistamientos')).toBeChecked({ timeout: 1000 });
  }).toPass();
  await expect(page.locator('.sight .msg:not(:empty)')).toHaveCount(0);
});

test('avistamientos: sobre una ciudad sale el aviso, sin robar el foco, y se cierra', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'globo por software: basta un navegador');
  test.slow();
  // ?avistar: el primero sale a los 2 s de ver los edificios
  await page.goto(
    '/lugares/ciudad-2099?3d=forzar&calidad=minimo&avistar#1.8270,54.0000,7000,0.0,70.0',
  );
  const msg = page.locator('.sight .msg');
  await expect(msg).toHaveText(
    /^Se ha visto a Miguel Stone en (una azotea|lo alto de un tejado|un cruce de calles|un parque) de 2099\. Tienes un minuto para acercarte\.$/,
    { timeout: 60_000 },
  );
  await expect(msg).toHaveAttribute('role', 'status');
  expect(await page.evaluate(() => document.activeElement?.closest('.sight'))).toBeNull();
  await expect(page.getByRole('button', { name: 'Llévame cerca' })).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar avistamiento' }).click();
  await expect(msg).toBeEmpty();
});
