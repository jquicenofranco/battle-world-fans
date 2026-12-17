// SPDX-License-Identifier: AGPL-3.0-or-later
// Mide la prueba de motores (F00) en Chrome real con GPU. Requiere `pnpm preview` y `pnpm tiles:up`.
// Uso: node tests/perf/motor.mjs [carpeta-salida]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const out = process.argv[2] ?? 'docs/perf/motor';
const filtro = process.argv[3] ?? '';
mkdirSync(out, { recursive: true });

const casos = [];
for (const motor of ['webgl', 'webgpu'])
  for (const modo of ['directo', 'plugin'])
    for (const fade of ['1', '0']) casos.push({ motor, modo, fade });

const browser = await chromium.launch({ channel: 'chrome', headless: false });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const resultados = [];

for (const c of casos.filter((x) => `${x.motor}-${x.modo}-fade${x.fade}`.includes(filtro))) {
  const nombre = `${c.motor}-${c.modo}-fade${c.fade}`;
  const consola = [];
  const onMsg = (m) => {
    if (m.type() === 'error' || m.type() === 'warning') consola.push(m.text().slice(0, 200));
  };
  page.on('console', onMsg);
  page.on('response', (r) => r.status() >= 400 && consola.push(`${r.status()} ${r.url()}`));
  await page.goto(
    `http://localhost:4321/lab/motor?motor=${c.motor}&modo=${c.modo}&fade=${c.fade}&auto=1`,
  );
  const res = await page
    .waitForFunction(() => window.__resultado, null, { timeout: 45_000 })
    .then((h) => h.jsonValue())
    .catch(() => ({ ...c, fallo: 'sin resultado en 45 s' }));
  await page.screenshot({ path: join(out, `${nombre}.png`) });
  page.off('console', onMsg);
  res.consola = [...new Set(consola)].slice(0, 8);
  resultados.push(res);
  console.log(JSON.stringify(res));
}

writeFileSync(
  join(out, filtro ? `resultados-${filtro}.json` : 'resultados.json'),
  JSON.stringify(resultados, null, 2),
);
await browser.close();
