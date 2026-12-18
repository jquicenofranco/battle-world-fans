// SPDX-License-Identifier: AGPL-3.0-or-later
// CIN-020: al terminar el build pasa las tarjetas dist/og/**/*.svg a PNG (las redes no leen SVG)
// con el Chromium de Playwright, ya instalado para las pruebas. Sin servicios externos.
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const svgs = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? svgs(join(dir, e.name)) : e.name.endsWith('.svg') ? [join(dir, e.name)] : [],
  );

/** @returns {import('astro').AstroIntegration} */
export default function ogImages() {
  return {
    name: 'og-images',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const files = svgs(join(fileURLToPath(dir), 'og'));
        const require = createRequire(import.meta.url);
        const font = readFileSync(
          require.resolve('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'),
        ).toString('base64');
        const { chromium } = await import('@playwright/test');
        const browser = await chromium.launch();
        const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
        for (const svg of files) {
          await page.setContent(
            `<style>@font-face{font-family:'Inter Variable';font-weight:100 900;src:url(data:font/woff2;base64,${font})}body{margin:0}</style>${readFileSync(svg, 'utf8')}`,
          );
          await page.evaluate(() => document.fonts.ready);
          await page.screenshot({ path: svg.replace(/\.svg$/, '.png') });
          rmSync(svg);
        }
        await browser.close();
        logger.info(`${files.length} imágenes Open Graph`);
      },
    },
  };
}
