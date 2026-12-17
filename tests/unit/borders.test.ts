// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, it } from 'vitest';
import { bboxOf, type DomainFeature, findDomain } from '../../src/engine/layers/borders';

const sq = (slug: string, x0: number, y0: number, x1: number, y1: number): DomainFeature => ({
  properties: { slug },
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
        [x0, y0],
      ],
    ],
  },
});

it('picking por punto en polígono y bbox', () => {
  const f = [sq('a', 0, 0, 10, 10), sq('b', 10, 0, 20, 10)];
  expect(findDomain(f, 5, 5)).toBe('a');
  expect(findDomain(f, 15, 5)).toBe('b');
  expect(findDomain(f, 25, 5)).toBeNull();
  expect(bboxOf(f, 'b')).toEqual([10, 0, 20, 10]);
});
