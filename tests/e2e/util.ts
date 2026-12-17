// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Page } from '@playwright/test';

/** Espera a que las islas de Astro estén hidratadas (client:idle tarda un poco). */
export async function hydrated(page: Page) {
  await page.waitForLoadState('load');
  await page.waitForFunction(
    () => document.querySelectorAll('astro-island[ssr]').length === 0,
    null,
    {
      timeout: 20_000,
    },
  );
}
