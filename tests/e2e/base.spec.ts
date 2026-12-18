// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from '@playwright/test';
import { LEGAL_NOTICE, TAKEDOWN_EMAIL, TILES_URL } from '../../src/lib/site';
import { hydrated } from './util';

const PAGES = [
  '/',
  '/dominios',
  '/dominios/doomstadt',
  '/personajes',
  '/personajes/doom',
  '/acerca',
];

for (const path of PAGES) {
  test(`AC-BASE-02 aviso legal literal en ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('footer')).toContainText(LEGAL_NOTICE);
  });

  test(`AC-BASE-04 sin cookies ni peticiones a terceros en ${path}`, async ({ page, baseURL }) => {
    const foreign: string[] = [];
    page.on('request', (req) => {
      const url = req.url();
      // el servidor de teselas local es parte del sitio (ADR 0003)
      if (!url.startsWith(baseURL ?? '') && !url.startsWith(TILES_URL) && !url.startsWith('data:'))
        foreign.push(url);
    });
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    expect(foreign).toEqual([]);
    expect(await page.evaluate(() => document.cookie)).toBe('');
    expect(await page.context().cookies()).toEqual([]);
  });
}

// ADR 0007: solo corre con un build hecho con PUBLIC_GA_ID; sin él no hay aviso y se salta.
test('C-049 Google Analytics solo tras aceptar el aviso', async ({ page }) => {
  const google: string[] = [];
  await page.route(/google/, (r) => {
    google.push(r.request().url());
    return r.abort(); // no enviar visitas de prueba a la propiedad real
  });
  await page.goto('/');
  const aviso = page.getByRole('region', { name: 'Analítica' });
  const shown = await aviso.waitFor({ timeout: 5_000 }).then(
    () => true,
    () => false,
  );
  test.skip(!shown, 'build sin PUBLIC_GA_ID');
  await page.waitForLoadState('networkidle');
  expect(google).toEqual([]);
  expect(await page.evaluate(() => document.cookie)).toBe('');
  await aviso.getByRole('button', { name: 'Aceptar' }).click();
  await expect
    .poll(() => google.some((u) => u.includes('googletagmanager.com/gtag/js')))
    .toBe(true);
});

test('AC-BASE-03 el globo persiste al navegar', async ({ page }) => {
  await page.goto('/');
  await hydrated(page);
  await page.evaluate(() => {
    (document.getElementById('globe-root') as HTMLElement & { _marca?: number })._marca = 42;
  });
  await page.getByRole('navigation').getByRole('link', { name: 'Dominios' }).click();
  await expect(page).toHaveURL(/\/dominios(#.*)?$/, { timeout: 15_000 });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dominios');
  const marca = await page.evaluate(
    () => (document.getElementById('globe-root') as HTMLElement & { _marca?: number })._marca,
  );
  expect(marca).toBe(42);
});

test('AC-BASE-07 "Acerca de" tiene el enlace de retiro', async ({ page }) => {
  await page.goto('/acerca');
  await expect(page.locator(`a[href="mailto:${TAKEDOWN_EMAIL}"]`)).toBeVisible();
});
