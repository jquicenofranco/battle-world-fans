// SPDX-License-Identifier: AGPL-3.0-or-later
// Matemática pura de cámara (F02): sin Three.js, probada con Vitest.

export interface CameraView {
  lat: number;
  lon: number;
  alt: number;
  /** Rumbo de brújula: 0 norte, 90 este. */
  heading: number;
  pitch: number;
}

export const R = 6_371_000;
export const RHO = 1.42;
export const MIN_ALT = 50;
export const MAX_ALT = 4e7;
const DEG = Math.PI / 180;

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const smoothstep = (t: number) => t * t * (3 - 2 * t);

/** Distancia de gran círculo en metros (CAM-020: u1). */
export function greatCircle(a: CameraView, b: CameraView) {
  const p1 = a.lat * DEG;
  const p2 = b.lat * DEG;
  const dl = (b.lon - a.lon) * DEG;
  const h = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Ancho de vista en metros a partir de la altitud (fov vertical en grados). */
export const viewWidth = (alt: number, fov = 50) => 2 * alt * Math.tan((fov * DEG) / 2);

/**
 * Curva de zoom óptimo de van Wijk y Nuij (2003), CAM-020; misma forma que d3.interpolateZoom.
 * Devuelve S y una función t∈[0,1] → { f: fracción del camino recorrida, w: ancho de vista }.
 */
export function vanWijk(w0: number, w1: number, u1: number, rho = RHO) {
  const rho2 = rho * rho;
  const rho4 = rho2 * rho2;
  if (u1 < 1e-6 * Math.max(w0, w1)) {
    const S = Math.log(w1 / w0) / rho;
    return { S: Math.abs(S), at: (t: number) => ({ f: t, w: w0 * Math.exp(rho * t * S) }) };
  }
  const b0 = (w1 * w1 - w0 * w0 + rho4 * u1 * u1) / (2 * w0 * rho2 * u1);
  const b1 = (w1 * w1 - w0 * w0 - rho4 * u1 * u1) / (2 * w1 * rho2 * u1);
  const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0);
  const r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
  const S = (r1 - r0) / rho;
  const c0 = Math.cosh(r0);
  return {
    S,
    at: (t: number) => {
      const s = t * S;
      return {
        f: (w0 / (rho2 * u1)) * (c0 * Math.tanh(rho * s + r0) - Math.sinh(r0)),
        w: (w0 * c0) / Math.cosh(rho * s + r0),
      };
    },
  };
}

/** Duración del vuelo en ms (CAM-021): crece con S y con la distancia (antípoda = 6 s), en [1,2 s, 6 s]. */
export const flightDuration = (S: number, u1 = 0) =>
  clamp(Math.max(S * 520, (u1 / (Math.PI * R)) * 6000), 1200, 6000);

/** Inclinación automática (CAM-012): 0° a ≥ 3 000 km, 60° a ≤ 5 km, C¹ en log(alt). */
export function autoPitch(alt: number) {
  const t = clamp((Math.log(alt) - Math.log(5e3)) / (Math.log(3e6) - Math.log(5e3)), 0, 1);
  return 60 * (1 - smoothstep(t));
}

/** Diferencia angular más corta en grados (CAM-022). */
export const shortestDelta = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180;

/** Interpolación esférica de lat/lon (grados). */
export function slerpLatLon(a: CameraView, b: CameraView, f: number) {
  const v = (lat: number, lon: number): [number, number, number] => [
    Math.cos(lat * DEG) * Math.cos(lon * DEG),
    Math.cos(lat * DEG) * Math.sin(lon * DEG),
    Math.sin(lat * DEG),
  ];
  const p = v(a.lat, a.lon);
  const q = v(b.lat, b.lon);
  const dot = clamp(p[0] * q[0] + p[1] * q[1] + p[2] * q[2], -1, 1);
  const om = Math.acos(dot);
  let r: number[];
  if (om < 1e-9) r = p;
  else {
    const s = Math.sin(om);
    const k0 = Math.sin((1 - f) * om) / s;
    const k1 = Math.sin(f * om) / s;
    r = p.map((x, i) => k0 * x + k1 * (q[i] as number));
  }
  const [x, y, z] = r as [number, number, number];
  return { lat: Math.atan2(z, Math.hypot(x, y)) / DEG, lon: Math.atan2(y, x) / DEG };
}

/** Planifica un vuelo: devuelve duración y la vista en t∈[0,1]. */
export function planFlight(from: CameraView, to: CameraView, fov = 50) {
  const u1 = greatCircle(from, to);
  const w0 = viewWidth(from.alt, fov);
  const w1 = viewWidth(to.alt, fov);
  const zoom = vanWijk(w0, w1, u1);
  const duration = flightDuration(zoom.S, u1);
  const dh = shortestDelta(from.heading, to.heading);
  const view = (t: number): CameraView => {
    const e = easeInOutCubic(clamp(t, 0, 1));
    const { f, w } = zoom.at(e);
    const ll = slerpLatLon(from, to, u1 > 0 ? f : e);
    // el pitch final se aplica en el último 30 % (CAM-022)
    const pt = smoothstep(clamp((e - 0.7) / 0.3, 0, 1));
    return {
      ...ll,
      alt: clamp(w / viewWidth(1, fov), MIN_ALT, MAX_ALT),
      heading: from.heading + dh * e,
      // vuelos cortos (teclas, encaje): inclinación directa; solo los largos pasan por la cenital
      pitch: (() => {
        const direct = from.pitch + (to.pitch - from.pitch) * e;
        const viaTop = e < 0.7 ? from.pitch * (1 - e / 0.7) : to.pitch * pt;
        return direct + (viaTop - direct) * clamp(zoom.S - 1, 0, 1);
      })(),
    };
  };
  return { duration, S: zoom.S, view };
}

type LL = { lat: number; lon: number };
/** Punto a `ang` rad de (lat, lon) siguiendo el rumbo `brg` (°). */
const dest = (lat: number, lon: number, brg: number, ang: number): LL => {
  const p = lat * DEG;
  const b = brg * DEG;
  const lat2 = Math.asin(Math.sin(p) * Math.cos(ang) + Math.cos(p) * Math.sin(ang) * Math.cos(b));
  const lon2 =
    lon * DEG +
    Math.atan2(
      Math.sin(b) * Math.sin(ang) * Math.cos(p),
      Math.cos(ang) - Math.sin(p) * Math.sin(lat2),
    );
  return { lat: lat2 / DEG, lon: ((lon2 / DEG + 540) % 360) - 180 };
};
/** Rumbo inicial de a hacia b (°). */
const bearing = (a: LL, b: LL) => {
  const p1 = a.lat * DEG;
  const p2 = b.lat * DEG;
  const dl = (b.lon - a.lon) * DEG;
  return (
    Math.atan2(
      Math.sin(dl) * Math.cos(p2),
      Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl),
    ) / DEG
  );
};

/** Punto (a `ground` m sobre la esfera) que queda en el centro de la vista, y cómo se le mira. */
export function lookTarget(v: CameraView, ground = 0) {
  const rc = R + v.alt;
  const rt = R + ground;
  const p = v.pitch * DEG;
  const s = Math.min(1, (rc * Math.sin(p)) / rt); // rasante: se queda en el horizonte
  const g = Math.asin(s) - p; // ángulo central cámara → objetivo
  const t = dest(v.lat, v.lon, v.heading, g);
  return {
    ...t,
    range: rc * Math.cos(p) - rt * Math.sqrt(1 - s * s),
    heading: g < 1e-9 ? v.heading : bearing(t, v) + 180,
    tilt: v.pitch + g / DEG,
  };
}

/** Cámara que mira a `t` desde `range` m, con rumbo `heading` y `tilt`° desde la vertical del objetivo. */
export function lookAt(t: LL, range: number, heading = 0, tilt = 68, ground = 0): CameraView {
  const rt = R + ground;
  const e = tilt * DEG;
  const x = rt + range * Math.cos(e);
  const y = range * Math.sin(e);
  const g = Math.atan2(y, x);
  const c = dest(t.lat, t.lon, heading + 180, g);
  return {
    ...c,
    alt: clamp(Math.hypot(x, y) - R, MIN_ALT, MAX_ALT),
    heading: (((g < 1e-9 ? heading : bearing(c, t)) % 360) + 360) % 360,
    pitch: clamp(tilt - g / DEG, 0, 85),
  };
}

/** Cómo se ve el punto `t` (a `ground` m) desde la cámara `v`: distancia, rumbo e inclinación reales. */
export function aroundPoint(v: CameraView, t: LL, ground = 0) {
  const p1 = v.lat * DEG;
  const p2 = t.lat * DEG;
  const h =
    Math.sin((p2 - p1) / 2) ** 2 +
    Math.cos(p1) * Math.cos(p2) * Math.sin(((t.lon - v.lon) * DEG) / 2) ** 2;
  const g = 2 * Math.asin(Math.min(1, Math.sqrt(h))); // ángulo central cámara → punto
  const x = (R + v.alt) * Math.cos(g) - (R + ground);
  const y = (R + v.alt) * Math.sin(g);
  return {
    range: Math.hypot(x, y),
    heading: g < 1e-9 ? v.heading : bearing(t, v) + 180,
    tilt: Math.atan2(y, x) / DEG,
  };
}

/** Gira (°), inclina (°) y acerca (factor) alrededor del punto `t` tal como está, sin recalcularlo. */
export function orbitAround(
  v: CameraView,
  t: LL,
  ground: number,
  dHeading: number,
  dPitch = 0,
  zoom = 1,
): CameraView {
  const a = aroundPoint(v, t, ground);
  return lookAt(
    t,
    Math.max(a.range * zoom, 300),
    a.heading + dHeading,
    dPitch ? clamp(a.tilt + dPitch, 0, 80) : a.tilt,
    ground,
  );
}

/** Gira (°), inclina (°) y acerca (factor) alrededor del punto que se mira (o de `to`), sin soltarlo. */
export function orbit(
  v: CameraView,
  dHeading: number,
  dPitch: number,
  zoom = 1,
  ground = 0,
  to?: LL,
): CameraView {
  const t = lookTarget(v, ground);
  return lookAt(
    to ?? t,
    Math.max(t.range * zoom, 300),
    t.heading + dHeading,
    dPitch ? clamp(t.tilt + dPitch, 0, 80) : t.tilt, // 80°: los controles recortan a 81° en el siguiente gesto
    ground,
  );
}

/** Hash de cámara `#lat,lon,alt,heading,pitch` (ARQ-02, CAM-030). */
export function formatHash(v: CameraView) {
  return `#${v.lat.toFixed(4)},${v.lon.toFixed(4)},${Math.round(v.alt)},${v.heading.toFixed(1)},${v.pitch.toFixed(1)}`;
}

export function parseHash(hash: string): CameraView | null {
  const parts = hash.replace(/^#/, '').split(',').map(Number);
  if (parts.length !== 5 || parts.some((n) => !Number.isFinite(n))) return null;
  const [lat, lon, alt, heading, pitch] = parts as [number, number, number, number, number];
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180 || alt < MIN_ALT || alt > MAX_ALT) return null;
  if (pitch < 0 || pitch > 85) return null;
  return { lat, lon, alt, heading: ((heading % 360) + 360) % 360, pitch };
}

/** Vista que encuadra un bbox [oeste, sur, este, norte] con 15 % de margen (CAM-026). */
export function viewForBBox(b: [number, number, number, number], fov = 50): CameraView {
  const lat = (b[1] + b[3]) / 2;
  const lon = (b[0] + b[2]) / 2;
  const spanM = Math.max((b[3] - b[1]) * DEG * R, (b[2] - b[0]) * DEG * R * Math.cos(lat * DEG));
  const alt = clamp((spanM * 1.15) / viewWidth(1, fov), 20_000, 2e7);
  return { lat, lon, alt, heading: 0, pitch: autoPitch(alt) };
}
