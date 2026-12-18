// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
  aroundPoint,
  autoPitch,
  formatHash,
  lookAt,
  lookTarget,
  orbit,
  orbitAround,
  parseHash,
  planFlight,
  shortestDelta,
  vanWijk,
  viewForBBox,
} from '../../src/engine/camera/math';

describe('van Wijk (AC-CAM-01)', () => {
  it('empieza y acaba en los extremos', () => {
    const z = vanWijk(1000, 50, 20000);
    expect(z.at(0).f).toBeCloseTo(0, 6);
    expect(z.at(0).w).toBeCloseTo(1000, 6);
    expect(z.at(1).f).toBeCloseTo(1, 6);
    expect(z.at(1).w).toBeCloseTo(50, 6);
  });
  it('coincide con d3.interpolateZoom en un caso de referencia', () => {
    // w0=w1=u1=1, ρ=√2: b0=1, b1=-1, S = 2·asinh(1)/√2 (forma cerrada del artículo y de d3)
    const z = vanWijk(1, 1, 1, Math.SQRT2);
    expect(z.S).toBeCloseTo((2 * Math.asinh(1)) / Math.SQRT2, 9);
  });
  it('zoom puro cuando u1≈0', () => {
    const z = vanWijk(100, 10, 0);
    expect(z.at(1).w).toBeCloseTo(10, 6);
  });
});

describe('duración (AC-CAM-02)', () => {
  const base = { heading: 0, pitch: 0 };
  it('antípoda dura 6 s', () => {
    const p = planFlight(
      { lat: 0, lon: 0, alt: 2e7, ...base },
      { lat: 0, lon: 180, alt: 2e7, ...base },
    );
    expect(p.duration).toBe(6000);
  });
  it('vuelo de 10 km dura ≥ 1,2 s', () => {
    const p = planFlight(
      { lat: 0, lon: 0, alt: 5000, ...base },
      { lat: 0, lon: 0.09, alt: 5000, ...base },
    );
    expect(p.duration).toBeGreaterThanOrEqual(1200);
  });
  it('termina exactamente en el destino', () => {
    const to = { lat: 10, lon: 20, alt: 30000, heading: 90, pitch: 45 };
    const v = planFlight({ lat: -30, lon: -40, alt: 1e7, heading: 350, pitch: 0 }, to).view(1);
    expect(v.lat).toBeCloseTo(10, 6);
    expect(v.lon).toBeCloseTo(20, 6);
    expect(v.alt).toBeCloseTo(30000, 0);
    expect(v.pitch).toBeCloseTo(45, 6);
    expect(((v.heading % 360) + 360) % 360).toBeCloseTo(90, 6);
  });
});

describe('inclinación automática (AC-CAM-04)', () => {
  it('nadir arriba, 60° abajo y derivada continua', () => {
    expect(autoPitch(4e6)).toBe(0);
    expect(autoPitch(1000)).toBe(60);
    for (const a of [3e5, 3e6]) {
      const h = a * 1e-4;
      const d1 = (autoPitch(a) - autoPitch(a - h)) / h;
      const d2 = (autoPitch(a + h) - autoPitch(a)) / h;
      expect(Math.abs(d1 - d2)).toBeLessThan(1e-6);
    }
  });
});

describe('utilidades', () => {
  it('camino angular más corto', () => {
    expect(shortestDelta(350, 10)).toBe(20);
    expect(shortestDelta(10, 350)).toBe(-20);
  });
  it('hash ida y vuelta, e inválidos ignorados (CAM-031)', () => {
    const v = { lat: 5.12345, lon: -0.5, alt: 1234.6, heading: 12.34, pitch: 30 };
    expect(formatHash(v)).toBe('#5.1235,-0.5000,1235,12.3,30.0');
    expect(parseHash(formatHash(v))?.alt).toBe(1235);
    expect(parseHash('#hola')).toBeNull();
    expect(parseHash('#95,0,1000,0,0')).toBeNull();
    expect(parseHash('#0,0,1000,0,90')).toBeNull();
  });
  it('encuadre por bbox', () => {
    const v = viewForBBox([-10, -5, 10, 5]);
    expect(v.lat).toBe(0);
    expect(v.alt).toBeGreaterThan(1e6);
  });
});

describe('órbita alrededor de lo que se mira', () => {
  const top = { lat: 15, lon: -8, alt: 40000, heading: 0, pitch: 0 };
  const a = orbit(top, 0, 60);
  it('inclinar desde cenital baja la cámara al sur sin soltar el objetivo', () => {
    expect(a.lat).toBeLessThan(15);
    expect(a.pitch).toBeCloseTo(59.69, 1);
    const t = lookTarget(a);
    expect(t.lat).toBeCloseTo(15, 6);
    expect(t.lon).toBeCloseTo(-8, 6);
    expect(t.range).toBeCloseTo(40000, 3);
  });
  it('girar 90° lleva la cámara al oeste mirando al este, con el mismo objetivo', () => {
    const b = orbit(a, 90, 0);
    expect(b.lon).toBeLessThan(-8);
    expect(b.heading).toBeCloseTo(90, 0);
    const t = lookTarget(b);
    expect(t.lat).toBeCloseTo(15, 6);
    expect(t.lon).toBeCloseTo(-8, 6);
  });
  it('24 pasos de 15° vuelven al punto de partida', () => {
    let v = a;
    for (let i = 0; i < 24; i++) v = orbit(v, 15, 0);
    expect(v.lat).toBeCloseTo(a.lat, 5);
    expect(v.lon).toBeCloseTo(a.lon, 5);
  });
  it('acercar ×0,5 deja la mitad de distancia al mismo objetivo', () => {
    expect(lookTarget(orbit(a, 0, 0, 0.5)).range).toBeCloseTo(20000, 1);
  });
  it('lookAt con suelo elevado mira al punto elevado', () => {
    const v = lookAt({ lat: 15, lon: -8 }, 26000, 0, 68, 5000);
    const t = lookTarget(v, 5000);
    expect(t.lat).toBeCloseTo(15, 6);
    expect(t.range).toBeCloseTo(26000, 2);
    expect(t.tilt).toBeCloseTo(68, 4);
  });
  it('un salto corto ya no cabecea', () => {
    const f = { lat: 4.1, lon: 0, alt: 12000, heading: 0, pitch: 72 };
    expect(planFlight(f, { ...f, heading: 15 }).view(0.5).pitch).toBeCloseTo(72, 6);
  });
});

describe('giro alrededor del punto que de verdad se mira', () => {
  // cámara a 1,5 km mirando al horizonte; delante, a ~5 km, relieve más alto que ella (2 km)
  const cam = { lat: 4.5, lon: 0, alt: 1500, heading: 0, pitch: 84 };
  const hill = { lat: 4.545, lon: 0 };
  it('sin girar, la cámara no se mueve de sitio aunque el punto esté más alto que ella', () => {
    const v = orbitAround(cam, hill, 2000, 0);
    expect(v.lat).toBeCloseTo(cam.lat, 6);
    expect(v.lon).toBeCloseTo(cam.lon, 6);
    expect(v.alt).toBeCloseTo(cam.alt, 1);
    expect(aroundPoint(cam, hill, 2000).range).toBeGreaterThan(4000);
  });
  it('girar mantiene distancia e inclinación respecto al punto', () => {
    const a = aroundPoint(cam, hill, 2000);
    const b = aroundPoint(orbitAround(cam, hill, 2000, 15), hill, 2000);
    expect(b.range).toBeCloseTo(a.range, 1);
    expect(b.tilt).toBeCloseTo(a.tilt, 4);
    expect(shortestDelta(a.heading, b.heading)).toBeCloseTo(15, 3);
  });
  it('24 pasos de 15° vuelven al punto de partida', () => {
    let v: typeof cam = cam;
    for (let i = 0; i < 24; i++) v = orbitAround(v, hill, 2000, 15);
    expect(v.lat).toBeCloseTo(cam.lat, 5);
    expect(v.lon).toBeCloseTo(cam.lon, 5);
    expect(v.alt).toBeCloseTo(cam.alt, 0);
  });
});
