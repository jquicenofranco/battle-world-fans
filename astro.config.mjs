// SPDX-License-Identifier: AGPL-3.0-or-later
import svelte from '@astrojs/svelte';
import { defineConfig } from 'astro/config';
import ogImages from './scripts/og.mjs';

export default defineConfig({
  site: 'http://localhost:4321',
  integrations: [svelte(), ogImages()],
  // CIN-021: español sin prefijo; inglés preparado en /en/.
  i18n: { defaultLocale: 'es', locales: ['es', 'en'], routing: { prefixDefaultLocale: false } },
  server: { port: 4321 },
});
