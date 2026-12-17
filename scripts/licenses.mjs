// SPDX-License-Identifier: AGPL-3.0-or-later
// Política de licencias (C-040, C-043, C-047): solo licencias libres compatibles con GPLv3.

export const ALLOWED = new Set([
  '0BSD',
  'AGPL-3.0',
  'AGPL-3.0-only',
  'AGPL-3.0-or-later',
  'Apache-2.0',
  'BlueOak-1.0.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'CC-BY-4.0',
  'CC0-1.0',
  'GPL-3.0',
  'GPL-3.0-only',
  'GPL-3.0-or-later',
  'ISC',
  'LGPL-2.1-or-later',
  'LGPL-3.0',
  'LGPL-3.0-only',
  'LGPL-3.0-or-later',
  'MIT',
  'MIT-0',
  'MPL-2.0',
  'OFL-1.1',
  'Python-2.0',
  'Unlicense',
  'Zlib',
]);

/**
 * Evalúa una expresión SPDX sencilla: "A OR B" basta con una; "A AND B" exige ambas.
 * Sin paréntesis anidados (no aparecen en el árbol actual); un paréntesis desconocido falla.
 */
export function isAllowed(expression) {
  const expr = expression.trim().replace(/^\((.*)\)$/, '$1');
  if (/[()]/.test(expr)) return false;
  return expr
    .split(/\s+OR\s+/)
    .some((alt) => alt.split(/\s+AND\s+/).every((id) => ALLOWED.has(id.trim())));
}

/** @param {Record<string, {name: string, versions: string[]}[]>} report salida de `pnpm licenses list --json` */
export function findViolations(report) {
  return Object.entries(report).flatMap(([license, pkgs]) =>
    isAllowed(license) ? [] : pkgs.map((p) => `${p.name}@${p.versions.join(',')}: ${license}`),
  );
}
