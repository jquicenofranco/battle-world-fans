// SPDX-License-Identifier: AGPL-3.0-or-later
import svelte from '@astrojs/svelte';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'http://localhost:4321',
  integrations: [svelte()],
  server: { port: 4321 },
});
