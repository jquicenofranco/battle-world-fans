// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from 'vitest';
import { moved, STEPS, turned, zoomed } from '../../src/data/demo';

const v = { lat: 0, lon: 0, alt: 1e6, heading: 0, pitch: 0 };

test('los gestos se detectan con una sola pulsación y no con ruido', () => {
  expect(moved(12)({ ...v, lon: 28 }, v)).toBe(true);
  expect(moved(12)({ ...v, lon: 5 }, v)).toBe(false);
  // cruzar el antimeridiano son 11°, no 349°
  expect(moved(12)({ ...v, lon: -170 }, { ...v, lon: 179 })).toBe(false);
  expect(zoomed({ ...v, alt: 1e6 / 1.6 }, v)).toBe(true);
  expect(zoomed({ ...v, alt: 2e6 }, v)).toBe(false);
  expect(turned({ ...v, heading: 15 }, v)).toBe(true);
  expect(turned({ ...v, heading: 5 }, { ...v, heading: 350 })).toBe(true);
  expect(turned({ ...v, heading: 5 }, v)).toBe(false);
});

test('el guion es corto, con texto para ratón y táctil y vistas válidas', () => {
  expect(STEPS.length).toBeLessThanOrEqual(12);
  for (const s of STEPS) {
    expect(s.mouse.length).toBeGreaterThan(20);
    if (!s.mouseOnly) expect(s.touch.length).toBeGreaterThan(20);
    if (s.view) {
      expect(s.view.alt).toBeGreaterThanOrEqual(50);
      expect(s.view.alt).toBeLessThanOrEqual(4e7);
      expect(s.view.pitch).toBeLessThanOrEqual(85);
    }
  }
});
