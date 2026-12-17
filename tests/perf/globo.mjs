// SPDX-License-Identifier: AGPL-3.0-or-later
// AC-PLN / AC-CAM-05: 10 vuelos scriptados en Chrome real con GPU; mide frames y guarda capturas.
// Requiere `pnpm preview` (o `pnpm dev`) y `pnpm tiles:up`. Uso: node tests/perf/globo.mjs [salida]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const out = process.argv[2] ?? 'docs/perf/globo';
const base = process.env.BASE_URL ?? 'http://localhost:4321';
mkdirSync(out, { recursive: true });

const vuelos = [
  ['doomstadt', { lat: 5, lon: 0, alt: 2e6, heading: 0, pitch: 0 }],
  ['doomstadt-ciudad', { lat: 5, lon: 0, alt: 8000, heading: 30, pitch: 55 }],
  ['egyptia', { lat: 35, lon: 14, alt: 600_000, heading: 0, pitch: 30 }],
  ['antipoda', { lat: -22, lon: -142, alt: 300_000, heading: 0, pitch: 20 }],
  ['escudo-rasante', { lat: -46.5, lon: 10, alt: 40_000, heading: 0, pitch: 70 }],
  ['deadlands', { lat: -61, lon: -22, alt: 1.5e6, heading: 0, pitch: 10 }],
  ['orbita', { lat: 8, lon: 60, alt: 2.5e7, heading: 0, pitch: 0 }],
  ['kun-lun', { lat: 50, lon: 56, alt: 50_000, heading: 200, pitch: 60 }],
  ['dominio-2099', { lat: 2, lon: 54, alt: 900_000, heading: 0, pitch: 25 }],
  ['vuelta', { lat: 8, lon: 0, alt: 1.5e7, heading: 0, pitch: 0 }],
];

const browser = await chromium.launch({ channel: 'chrome', headless: false });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errores = [];
page.on('pageerror', (e) => errores.push(String(e).slice(0, 200)));
await page.goto(`${base}/acerca`);
await page.waitForFunction(() => window.__globe, null, { timeout: 30_000 });
await page.waitForTimeout(3000);

const resultados = [];
for (const [nombre, vista] of vuelos) {
  const r = await page.evaluate(async (v) => {
    const g = window.__globe;
    const t = [];
    let last = performance.now();
    let on = true;
    const tick = () => {
      const now = performance.now();
      t.push(now - last);
      last = now;
      if (on) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    const start = performance.now();
    const res = await g.flyTo(v);
    const dur = performance.now() - start;
    await new Promise((r) => setTimeout(r, 1500)); // asentamiento: carga de teselas finales
    on = false;
    const s = [...t].sort((a, b) => a - b);
    const p = (q) => s[Math.floor(s.length * q)] ?? 0;
    return {
      res,
      duracionMs: Math.round(dur),
      frames: t.length,
      fpsMedio: +(1000 / (t.reduce((a, b) => a + b, 0) / t.length)).toFixed(1),
      p95ms: +p(0.95).toFixed(1),
      p99ms: +p(0.99).toFixed(1),
      mayor50ms: t.filter((x) => x > 50).length,
      ...g.debugInfo(),
    };
  }, vista);
  await page.screenshot({ path: join(out, `${nombre}.png`) });
  resultados.push({ nombre, ...r });
  console.log(nombre, JSON.stringify(r));
}
writeFileSync(join(out, 'resultados.json'), JSON.stringify({ errores, resultados }, null, 2));
const total = resultados.reduce((a, r) => a + r.mayor50ms, 0);
console.log(`Frames > 50 ms en total: ${total}. Errores de página: ${errores.length}`);
await browser.close();
