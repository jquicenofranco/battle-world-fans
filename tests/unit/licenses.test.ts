// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, test } from 'vitest';
import { findViolations, isAllowed } from '../../scripts/licenses.mjs';

describe('política de licencias', () => {
  test('acepta licencias libres y expresiones OR/AND válidas', () => {
    expect(isAllowed('MIT')).toBe(true);
    expect(isAllowed('MIT OR Apache-2.0')).toBe(true);
    expect(isAllowed('(MIT OR Apache-2.0)')).toBe(true);
    expect(isAllowed('Apache-2.0 AND LGPL-3.0-or-later')).toBe(true);
  });

  test('rechaza licencias no libres o incompatibles', () => {
    expect(isAllowed('SEE LICENSE IN LICENSE.md')).toBe(false);
    expect(isAllowed('UNLICENSED')).toBe(false);
    expect(isAllowed('GPL-2.0-only')).toBe(false);
    expect(isAllowed('MIT AND BUSL-1.1')).toBe(false);
  });

  test('AC-BASE-08: una dependencia no libre aparece como violación', () => {
    const report = {
      MIT: [{ name: 'libre', versions: ['1.0.0'] }],
      'SEE LICENSE IN LICENSE': [{ name: 'gsap', versions: ['3.13.0'] }],
    };
    expect(findViolations(report)).toEqual(['gsap@3.13.0: SEE LICENSE IN LICENSE']);
  });
});
