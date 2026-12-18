// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from 'vitest';
import { R } from '../../src/engine/camera/math';
import { block, CITIES, type City, lot, site } from '../../src/engine/layers/cities';
import { approachView, findRadius, isFound, pickSpot } from '../../src/engine/layers/sightings';
import { SightClock, T } from '../../src/lib/sightings';

const by = (slug: string) => CITIES.find((c) => c.slug === slug) as City;
// generador sembrado (LCG): las tiradas se repiten
const seeded =
  (s = 1) =>
  () => {
    s = (s * 1664525 + 1013904223) % 2 ** 32;
    return s / 2 ** 32;
  };

test('el punto cae en el anillo de lotes y sobre lo que dice ser', () => {
  const c = by('dominio-2099');
  const rnd = seeded();
  const seen = new Set<string>();
  for (let n = 0; n < 500; n++) {
    const s = pickSpot(c, 3, -2, 8, rnd);
    if (!s) throw new Error('sin sitio en el centro de 2099');
    seen.add(s.where);
    const ring = Math.max(Math.abs(s.i - 3), Math.abs(s.j + 2));
    expect(ring).toBeGreaterThanOrEqual(2);
    expect(ring).toBeLessThanOrEqual(6);
    if (s.where === 'parque') expect(site(c, s.i, s.j)).toBe('parque');
    else {
      const b = block(c, s.i, s.j);
      if (!b) throw new Error('manzana sin edificar');
      if (s.where === 'calle') expect(s.h).toBe(0);
      else {
        const k = Math.floor(s.du * c.lots);
        const l = Math.floor(s.dv * c.lots);
        expect(k).toBeGreaterThanOrEqual(1); // el lote 0 es la calle
        expect(s.h).toBe(lot(c, s.i, s.j, k, l, b.dens)?.h);
      }
    }
  }
  expect([...seen].sort()).toEqual(['azotea', 'calle', 'parque', 'tejado']);
  // calidad mínima: el anillo es estrecho; ciudad sin parques; fuera de la ciudad
  expect(
    Math.max(
      ...[1, 2, 3]
        .map(() => pickSpot(c, 0, 0, 4, rnd))
        .map((s) => Math.max(Math.abs(s?.i ?? 9), Math.abs(s?.j ?? 9))),
    ),
  ).toBe(2);
  const m = by('metropolitia');
  for (let n = 0; n < 200; n++) expect(pickSpot(m, 0, 0, 8, rnd)?.where).not.toBe('parque');
  expect(pickSpot(c, 5000, 5000, 8, rnd)).toBeNull();
});

test('encontrado solo cerca, delante y dentro de la pantalla', () => {
  expect(isFound(1000, 0, 0, 0.9, 1800)).toBe(true);
  expect(isFound(2000, 0, 0, 0.9, 1800)).toBe(false);
  expect(isFound(1000, 0, 0, 1.1, 1800)).toBe(false);
  expect(isFound(1000, 0.95, 0, 0.9, 1800)).toBe(false);
  // desde el pie de un edificio de 1 km su azotea ya cuenta como cerca
  expect(findRadius(by('dominio-2099'), 1000)).toBe(2800);
  expect(findRadius(by('dominio-2099'), 0)).toBeGreaterThan(1800);
});

test('«Llévame cerca» deja la cámara a la distancia pedida, al sur con rumbo norte', () => {
  const v = approachView(2, 54, 300, 3000, 0);
  expect(v.lat).toBeLessThan(2);
  expect(v.lon).toBeCloseTo(54);
  const ground = (2 - v.lat) * ((R * Math.PI) / 180);
  expect(Math.hypot(ground, v.alt - 300)).toBeCloseTo(3000, -1);
});

test('reloj: espera, minuto, escape, hallazgo y cierre', () => {
  const cast = { a: [{ name: 'Uno', slug: 'uno' }, { name: 'Dos' }], vacia: [] };
  const k = new SightClock(cast, () => 0);
  // sin ciudad, o en una sin personajes, el tiempo no corre
  expect(k.tick(100, null)).toBeNull();
  expect(k.tick(100, 'vacia')).toBeNull();
  expect(k.tick(T.first[0] - 1, 'a')).toBeNull();
  expect(k.tick(1, 'a')).toBe('spawn');
  // sin sitio: se reintenta a los 10 s
  k.start('a', null);
  expect(k.sight).toBeNull();
  expect(k.tick(T.retry - 1, 'a')).toBeNull();
  expect(k.tick(1, 'a')).toBe('spawn');
  k.start('a', 'azotea');
  expect(k.sight).toMatchObject({ name: 'Uno', left: 60, phase: 'buscando' });
  expect(k.tick(59, 'a')).toBeNull();
  expect(k.tick(1, 'a')).toBe('expire');
  expect(k.sight?.phase).toBe('escapo');
  k.tick(T.missed, 'a');
  expect(k.sight).toBeNull();
  // el que escapó puede volver; el encontrado no, hasta que se acaben
  expect(k.tick(T.next[0], 'a')).toBe('spawn');
  k.start('a', 'calle');
  k.found();
  expect(k.sight?.phase).toBe('encontrado');
  expect(k.pool('a')).toEqual([{ name: 'Dos' }]);
  k.tick(T.found, 'a');
  expect(k.sight).toBeNull();
  k.tick(T.next[0], 'a');
  k.start('a', 'parque');
  expect(k.sight?.name).toBe('Dos');
  // un recorrido o el demo lo cancelan
  expect(k.tick(1, 'a', true)).toBe('cancel');
  expect(k.sight).toBeNull();
  // cerrarlo con × retira la silueta y triplica la espera
  k.tick(T.next[0], 'a');
  k.start('a', 'azotea');
  expect(k.dismiss()).toBe(true);
  expect(k.tick(T.next[0] * 3 - 1, 'a')).toBeNull();
  expect(k.tick(1, 'a')).toBe('spawn');
  k.start('a', 'azotea');
  k.found();
  // encontrados todos: vuelven a salir
  expect(k.pool('a')).toHaveLength(2);
});
