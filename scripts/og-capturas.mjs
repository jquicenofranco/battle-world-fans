// SPDX-License-Identifier: AGPL-3.0-or-later
// CIN-020: capturas del globo propio para el fondo de las tarjetas Open Graph, una por dominio y
// por lugar (los personajes usan la de su dominio). Arte original del proyecto (CC BY-SA 4.0).
// Se guardan en src/assets/og/ y el build las incrusta en cada tarjeta (src/pages/og/).
// Requiere `pnpm preview` y `pnpm tiles:up` y un Chrome con GPU. Uso: node scripts/og-capturas.mjs
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const base = process.env.BASE_URL ?? 'http://localhost:4321';
const out = 'src/assets/og';
mkdirSync(out, { recursive: true });

const layout = JSON.parse(readFileSync('src/data/layout.json', 'utf8')).domains;
const front = (f) =>
  Object.fromEntries([...f.matchAll(/^(\w+): (.+)$/gm)].map((m) => [m[1], m[2]]));
const vistas = [
  ...layout.map((d) => [d.slug, { lat: d.lat - 6, lon: d.lon, alt: 1.4e6, heading: 0, pitch: 35 }]),
  ...readdirSync('src/content/places').map((f) => {
    const p = front(readFileSync(`src/content/places/${f}`, 'utf8'));
    const lat = Number(p.lat);
    const lon = Number(p.lon);
    return [f.replace(/\.md$/, ''), { lat: lat - 0.3, lon, alt: 30_000, heading: 0, pitch: 60 }];
  }),
];

const browser = await chromium.launch({ channel: 'chrome', headless: false });
const page = await browser.newPage({ viewport: { width: 1280, height: 630 } });
await page.goto(`${base}/acerca?calidad=alto`);
await page.waitForFunction(() => window.__globe, null, { timeout: 60_000 });
await page.mouse.move(2, 2);
await page.evaluate(() => {
  window.__globe.setTime(12, 0);
  window.__globe.setLayer('etiquetas', false);
  const st = document.createElement('style');
  st.textContent = 'body * { visibility: hidden } canvas { visibility: visible }';
  document.head.append(st);
});
// SOLO=lugares (o un slug) para repetir parte de las capturas
const solo = process.env.SOLO;
for (const [slug, v] of vistas) {
  if (solo && !(solo === 'lugares' ? v.alt < 1e5 : slug === solo)) continue;
  // mediodía local para que todas salgan de día
  await page.evaluate((v) => {
    window.__globe.setTime((((12 - v.lon / 15) % 24) + 24) % 24, 0);
    window.__globe.jumpTo(v);
  }, v);
  // los lugares cargan teselas de detalle (z12–14): hace falta más tiempo
  await page.waitForTimeout(v.alt < 1e5 ? 12_000 : 4500);
  const png = await page.screenshot({ clip: { x: 320, y: 0, width: 640, height: 630 } });
  const webp = await page.evaluate(async (b64) => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(img.width, img.height);
    c.getContext('2d').drawImage(img, 0, 0);
    const blob = await c.convertToBlob({ type: 'image/webp', quality: 0.6 });
    return [...new Uint8Array(await blob.arrayBuffer())];
  }, png.toString('base64'));
  writeFileSync(`${out}/${slug}.webp`, Buffer.from(webp));
  console.log(slug);
}
await browser.close();
