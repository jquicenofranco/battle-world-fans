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
