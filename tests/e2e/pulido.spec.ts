// SPDX-License-Identifier: AGPL-3.0-or-later
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { hydrated } from './util';

const PAGES = [
  '/',
  '/en/',
  '/dominios',
  '/dominios/doomstadt',
  '/personajes',
  '/personajes/doom',
  '/acerca',
];

for (const path of PAGES) {
  test(`AC-CIN-06 og:image propia que existe en ${path}`, async ({ page, request }) => {
    await page.goto(path);
    const og = await page.locator('meta[property="og:image"]').getAttribute('content');
    const expected = /^\/(dominios|personajes|lugares)\/./.test(path)
      ? `/og${path}.png`
      : '/og/default.png';
    expect(new URL(og ?? '').pathname).toBe(expected);
    const res = await request.get(expected);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('image/png');
  });

  for (const scheme of ['dark', 'light'] as const) {
    test(`AC-CIN-05 / AC-CNT-10 axe sin violaciones AA (${scheme}) en ${path}`, async ({
      page,
      browserName,
    }) => {
      test.skip(browserName !== 'chromium', 'axe una vez basta; el DOM es el mismo');
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(path);
      await hydrated(page);
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual(
        [],
      );
    });
  }
}

test('CIN-021: /en/ en inglés, enlazada con hreflang desde la portada', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute(
    'href',
    /\/en\/$/,
  );
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL(/\/en\/?(#.*)?$/, { timeout: 15_000 });
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
});
