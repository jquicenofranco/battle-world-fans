// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from 'vitest';
import { block, CITIES, fromDeg, toDeg } from '../../src/engine/layers/cities';

const by = (slug: string) => CITIES.find((c) => c.slug === slug) as (typeof CITIES)[number];

test('la cuadrícula girada va y vuelve', () => {
  const c = by('technopolis');
  const [u, v] = fromDeg(c, ...toDeg(c, 12.25, -7.5));
  expect(u).toBeCloseTo(12.25);
  expect(v).toBeCloseTo(-7.5);
});

test('se edifica dentro de la ciudad y no en el parque, el hito ni fuera', () => {
  expect(block(by('reino-de-manhattan'), 0, 0)).toBeNull(); // parque central
  expect(block(by('doomstadt'), 0, 0)).toBeNull(); // castillo
  expect(block(by('dominio-2099'), 500, 500)).toBeNull(); // fuera de la mancha urbana
  const built = [];
  for (let i = -20; i < 20; i++)
    for (let j = -20; j < 20; j++) built.push(block(by('dominio-2099'), i, j));
  expect(built.filter(Boolean).length).toBeGreaterThan(1400); // casi todo el centro (parques: 2 %)
});
