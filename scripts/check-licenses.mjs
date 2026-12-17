// SPDX-License-Identifier: AGPL-3.0-or-later
import { execSync } from 'node:child_process';
import { findViolations } from './licenses.mjs';

const json = execSync('pnpm licenses list --json', {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
});
const violations = findViolations(JSON.parse(json));

if (violations.length > 0) {
  console.error('Dependencias con licencia fuera de la allowlist (C-040):');
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}
console.log('Licencias: todas las dependencias están en la allowlist.');
