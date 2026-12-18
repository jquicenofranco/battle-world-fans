// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from 'vitest';
import { FrameGovernor } from '../../src/engine/quality';

/** Empuja `ms` milisegundos de frames con el intervalo que dé `dt(i)`; devuelve los veredictos. */
function run(g: FrameGovernor, t0: number, ms: number, dt: (i: number) => number, moving = true) {
  const out: string[] = [];
  let now = t0;
  for (let i = 0; now - t0 < ms; i++) {
    const d = dt(i);
    now += d;
    const v = g.push(d, now, moving);
    if (v) out.push(v);
  }
  return { out, now };
}

test('un pico de carga de vez en cuando no baja la calidad', () => {
  const g = new FrameGovernor();
  const { out } = run(g, 0, 20_000, (i) => (i % 40 === 39 ? 100 : 16.7));
  expect(out).not.toContain('down');
});

test('lentitud sostenida baja a los ~4 s; con la cámara quieta no se juzga', () => {
  const g = new FrameGovernor();
  expect(run(g, 0, 10_000, () => 33, false).out).toEqual([]);
  const { out } = run(g, 10_000, 5000, () => 33);
  expect(out).toEqual(['down']);
  expect(g.fps).toBe(30);
});

test('muy por debajo de lo debido pide bajar de perfil sin pasar por la resolución', () => {
  expect(run(new FrameGovernor(), 0, 5000, () => 50).out).toEqual(['drop']);
});

test('un navegador limitado a 30 FPS no baja y acaba subiendo', () => {
  const g = new FrameGovernor(33.3);
  const { out } = run(g, 0, 30_000, () => 33.3);
  expect(out).not.toContain('down');
  expect(out).toContain('up');
});

test('una subida que no aguanta dobla la espera de la siguiente', () => {
  const g = new FrameGovernor();
  let r = run(g, 0, 7000, () => 16.7);
  expect(r.out).toEqual(['up']); // 3 ventanas holgadas = 6 s
  g.hold(r.now, 0); // como hace el motor tras cada cambio
  r = run(g, r.now, 5000, () => 30); // la subida fue demasiado
  expect(r.out).toEqual(['down']);
  g.hold(r.now, 0);
  r = run(g, r.now, 7000, () => 16.7);
  expect(r.out).toEqual([]); // ahora hacen falta 6 ventanas
  r = run(g, r.now, 6000, () => 16.7);
  expect(r.out).toEqual(['up']);
});
