// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from 'vitest';
import { block, CITIES, fromDeg, lot, shape, toDeg } from '../../src/engine/layers/cities';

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

test('cada edificio cae en su lote, no pisa al vecino y es determinista', () => {
  for (const c of CITIES) {
    const L = c.lots;
    for (let i = 3; i < 9; i++)
      for (let j = 3; j < 9; j++)
        for (let l = 1; l < L; l++) {
          let end = 0;
          for (let k = 1; k < L; k++) {
            const b = lot(c, i, j, k, l, 0.8);
            if (!b) continue;
            expect(b).toEqual(lot(c, i, j, k, l, 0.8));
            // empieza tras la calle o el callejón (12 % del lote) y tras el edificio anterior
            expect(b.du - b.su / 2).toBeGreaterThanOrEqual(Math.max(end, (k + 0.12) / L) - 1e-9);
            end = b.du + b.su / 2;
            expect(end).toBeLessThanOrEqual((k + (b.su * L > 1 ? 2 : 1)) / L + 1e-9);
            expect(Math.abs(b.dv - (l + 0.56) / L) + b.sv / 2).toBeLessThanOrEqual(0.44 / L + 1e-9);
            expect(b.h).toBeGreaterThan(0);
            expect(b.form).toHaveLength(5);
          }
        }
  }
});

test('la malla del edificio: 24 triángulos con cuerpo alto, 14 sin él', () => {
  expect(shape(true).index?.count).toBe(72);
  expect(shape(false).index?.count).toBe(42);
});
