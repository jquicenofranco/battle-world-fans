// SPDX-License-Identifier: AGPL-3.0-or-later
import svelte from '@astrojs/svelte';
import { defineConfig } from 'astro/config';
import ogImages from './scripts/og.mjs';

export default defineConfig({
  // GitHub Pages: SITE_URL y BASE_PATH llegan desde el flujo de despliegue.
  site: process.env.SITE_URL ?? 'http://localhost:4321',
  base: process.env.BASE_PATH ?? '/',
  integrations: [svelte(), ogImages()],
  // CIN-021: español sin prefijo; inglés preparado en /en/.
  i18n: { defaultLocale: 'es', locales: ['es', 'en'], routing: { prefixDefaultLocale: false } },
  server: { port: 4321 },
});
