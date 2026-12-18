// SPDX-License-Identifier: AGPL-3.0-or-later
// Presupuesto de JS inicial (NFR-006, BASE-009): por página, scripts e islas del HTML más sus
// imports estáticos, en gzip. Los import() dinámicos se excluyen: cargan después.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const DIST = resolve('dist');
const BUDGET = 80 * 1024; // lo que bloquea la primera pantalla (hoy ~46 KB)
const TOTAL = 450 * 1024; // NFR-006: sitio + motor (los import() también)

const htmlFiles = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? htmlFiles(p) : p.endsWith('.html') ? [p] : [];
  });

const urlToPath = (url, fromFile) =>
  url.startsWith('/') ? join(DIST, url) : resolve(dirname(fromFile), url);

function collect(file, seen) {
  if (seen.has(file)) return;
  seen.add(file);
  const code = readFileSync(file, 'utf8');
  const statics = /(?:\bfrom\s*|\bimport\s*)["']([^"']+\.m?js)["']/g;
  for (const [, spec] of code.matchAll(statics)) collect(urlToPath(spec, file), seen);
}

let worst = 0;
let failed = false;
for (const html of htmlFiles(DIST)) {
  const text = readFileSync(html, 'utf8');
  const entry = /(?:src|href|component-url|renderer-url|before-hydration-url)="([^"]+\.m?js)"/g;
  const seen = new Set();
  for (const [, url] of text.matchAll(entry)) collect(urlToPath(url, html), seen);
  // Scripts en línea también cuentan.
  const inline = [...text.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)]
    .map((m) => m[1])
    .join('');
  let bytes = gzipSync(inline).length;
  for (const f of seen) bytes += gzipSync(readFileSync(f)).length;
  worst = Math.max(worst, bytes);
  const kb = (bytes / 1024).toFixed(1);
  const over = bytes > BUDGET;
  failed ||= over;
  console.log(`${over ? '✗' : '✓'} ${relative(DIST, html)}: ${kb} KB gzip`);
}

console.log(`Máximo inicial: ${(worst / 1024).toFixed(1)} KB de ${BUDGET / 1024} KB`);
const astro = join(DIST, '_astro');
const total = readdirSync(astro)
  .filter((f) => f.endsWith('.js'))
  .reduce((sum, f) => sum + gzipSync(readFileSync(join(astro, f))).length, 0);
console.log(`Todo el JS (con el motor): ${(total / 1024).toFixed(1)} KB de ${TOTAL / 1024} KB`);
failed ||= total > TOTAL;
if (failed) {
  console.error('JS por encima del presupuesto (NFR-006).');
  process.exit(1);
}
