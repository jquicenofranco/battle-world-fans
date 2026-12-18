// SPDX-License-Identifier: AGPL-3.0-or-later
// Genera public/planeta.webp: la imagen del planeta que ven los móviles hasta que el 3D arranca
// (ATM-030). Es una captura del propio globo, así que es arte original del proyecto (CC BY-SA 4.0).
// Requiere `pnpm preview` y `pnpm tiles:up`. Uso: node scripts/poster.mjs

import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const base = process.env.BASE_URL ?? 'http://localhost:4321';
const browser = await chromium.launch({ channel: 'chrome', headless: false });
const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
await page.goto(`${base}/acerca?calidad=alto#8,0,15000000,0,0`);
await page.waitForFunction(() => window.__globe, null, { timeout: 30_000 });
await page.evaluate(() => {
  window.__globe.setTime(10.7, 0);
  window.__globe.setLayer('etiquetas', false);
  const st = document.createElement('style');
  st.textContent = 'body * { visibility: hidden } canvas { visibility: visible }';
  document.head.append(st);
});
await page.mouse.move(2, 2); // sin resaltado de dominio bajo el puntero
await page.waitForTimeout(8000);
const png = await page.locator('canvas').screenshot();
// a WebP 720 px con el propio navegador (sin dependencias nuevas)
const webp = await page.evaluate(async (b64) => {
  const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
  const c = new OffscreenCanvas(720, Math.round((720 * img.height) / img.width));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const blob = await c.convertToBlob({ type: 'image/webp', quality: 0.7 });
  return [...new Uint8Array(await blob.arrayBuffer())];
}, png.toString('base64'));
writeFileSync('public/planeta.webp', Buffer.from(webp));
await browser.close();
console.log('public/planeta.webp listo');
