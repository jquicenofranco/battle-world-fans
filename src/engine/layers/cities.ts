// SPDX-License-Identifier: AGPL-3.0-or-later
// Ciudades en 3D: edificios instanciados sobre las manzanas que pinta pipeline/world/detail.py.
// Solo se generan alrededor del punto que mira la cámara: lote a lote cerca y una pieza por manzana
// más lejos. Así una ciudad de 190 km cabe en dos InstancedMesh (2 llamadas de dibujo).
// Todos los edificios son la misma malla; un atributo por instancia (Form) la deforma en el shader.
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  type PerspectiveCamera,
  type Scene,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { R } from '../camera/math';

const DEG = Math.PI / 180;
const M = R * DEG; // metros por grado de suelo
type RGB = [number, number, number];

/** Forma de un edificio: [s, n, t, p, r]
 *  s: fracción de la altura a la que arranca el cuerpo alto (debajo, base a huella completa)
 *  n: retranqueo del cuerpo alto · t: estrechamiento hasta el alero (0–1 de la huella)
 *  p: altura del tejado en anchos de alero (0 = azotea) · r: cumbrera (0 pico, 1 cuatro aguas, 2 dos aguas) */
export type Form = readonly [number, number, number, number, number];
const F = {
  caja: [0, 0, 0, 0, 0],
  torre: [0.6, 0.3, 0, 0, 0],
  terraza: [0.5, 0.4, 0, 0, 0],
  antena: [0.8, 0.85, 0.5, 0, 0],
  aguja: [0.7, 0.3, 0.5, 0.8, 0],
  casa: [0, 0, 0, 0.5, 2],
  cuatro: [0, 0, 0, 0.4, 1],
  pico: [0, 0, 0, 1, 0],
  talud: [0, 0, 0.3, 0, 0],
  cupula: [0.5, 0.12, 0.5, 0.4, 0],
  chimenea: [0.3, 0.75, 0.3, 0, 0],
  vigia: [0.2, 0.55, 0.3, 1.2, 0],
} as const satisfies Record<string, Form>;

export interface City {
  slug: string;
  lon: number;
  lat: number;
  /** Giro de la cuadrícula (rad) y tamaño de manzana (grados de suelo). */
  ang: number;
  bu: number;
  bv: number;
  /** Lotes por lado de manzana; el primero es la calle. */
  lots: number;
  /** Radio de la mancha urbana (grados de suelo). */
  radius: number;
  roof: RGB;
  vary: RGB;
  park: number;
  /** Altura de los edificios en anchos de lote. */
  tall: number;
  /** Radio sin edificar en el centro (donde va el hito 3D). */
  hole?: number;
  fx?: 'central' | 'river';
  /** Color de las ventanas encendidas. */
  glow?: RGB;
  doom?: true;
  /** Formas que se sortean por lote; la última es la del hito de barrio. */
  forms: Form[];
  /** Fracción del lote que ocupa la huella [mín, máx] (≤ 0,88: el resto es callejón). */
  fill: [number, number];
  /** Probabilidad de solar vacío y de edificio ancho (dos lotes). */
  gap: number;
  wide: number;
  /** Tinte de tejados y terrazas (multiplica el color del edificio). */
  top: RGB;
  /** Fracción de manzanas con hito (por defecto 0,06). */
  mark?: number;
}

// Mismos valores que CITIES y city() de pipeline/world/detail.py: si cambian allí, cambian aquí.
const city = (
  slug: string,
  lon: number,
  lat: number,
  ang: number,
  bu: number,
  bv: number,
  roof: RGB,
  vary: RGB,
  park: number,
  tall: number,
  extra: Partial<City> = {},
): City => ({
  slug,
  lon,
  lat,
  ang,
  bu,
  bv,
  lots: 6,
  radius: 0.85,
  roof,
  vary,
  park,
  tall,
  forms: [F.caja],
  fill: [0.88, 0.88],
  gap: 0,
  wide: 0,
  top: [1.15, 1.15, 1.15],
  ...extra,
});
export const CITIES: City[] = [
  city('doomstadt', 0, 5, 0.21, 0.018, 0.018, [96, 88, 78], [60, 40, 30], 0.07, 1, {
    lots: 8,
    radius: 3.6,
    hole: 0.2,
    doom: true,
    forms: [F.casa, F.casa, F.cuatro, F.pico],
    fill: [0.6, 0.88],
    gap: 0.06,
    wide: 0.25,
    top: [1.25, 0.85, 0.7],
  }),
  city('dominio-2099', 54, 2, 0, 0.008, 0.008, [52, 56, 72], [40, 40, 70], 0.02, 3, {
    glow: [70, 220, 240],
    forms: [F.torre, F.torre, F.aguja, F.antena],
    fill: [0.5, 0.8],
    gap: 0.04,
    top: [0.7, 0.75, 1],
  }),
  city('technopolis', 36, 40, 0.785, 0.012, 0.012, [140, 146, 152], [40, 40, 40], 0.04, 2, {
    forms: [F.torre, F.torre, F.caja, F.antena],
    fill: [0.7, 0.88],
    wide: 0.35,
    top: [1.15, 1.18, 1.22],
  }),
  city('metropolitia', -26, -34, 0.35, 0.016, 0.016, [70, 54, 48], [30, 20, 16], 0, 1.5, {
    glow: [255, 120, 40],
    forms: [F.casa, F.casa, F.caja, F.chimenea],
    fill: [0.8, 0.88],
    gap: 0.03,
    wide: 0.6,
    top: [0.75, 0.72, 0.72],
  }),
  city('killville', 12, -35, 0.1, 0.02, 0.014, [104, 92, 80], [50, 30, 16], 0, 0.8, {
    forms: [F.caja, F.caja, F.cuatro],
    fill: [0.75, 0.88],
    gap: 0.08,
    wide: 0.7,
    top: [0.85, 0.82, 0.8],
    mark: 0,
  }),
  city('egyptia', 14, 35, 0, 0.007, 0.007, [186, 156, 112], [30, 26, 20], 0.03, 0.6, {
    hole: 0.12,
    fx: 'river',
    forms: [F.talud, F.talud, F.caja, F.terraza],
    fill: [0.55, 0.88],
    gap: 0.1,
    wide: 0.2,
    top: [1.12, 1.1, 1.02],
  }),
  city('reino-de-manhattan', 20, -6, 0.5, 0.006, 0.024, [96, 96, 102], [60, 56, 50], 0, 2.5, {
    fx: 'central',
    forms: [F.torre, F.torre, F.caja, F.aguja],
    fill: [0.5, 0.85],
    gap: 0.02,
    top: [0.85, 0.85, 0.9],
  }),
  city('utopolis', 12, 22, 0.2, 0.02, 0.02, [206, 202, 188], [30, 30, 30], 0.3, 0.7, {
    forms: [F.caja, F.cuatro, F.cupula],
    fill: [0.8, 0.8],
    gap: 0.12,
    wide: 0.3,
    top: [1.15, 1.08, 0.9],
  }),
  city('monarquia-de-m', -2, 44, 0, 0.012, 0.012, [150, 104, 80], [40, 30, 20], 0.06, 1, {
    hole: 0.05,
    forms: [F.cuatro, F.terraza, F.cupula],
    fill: [0.65, 0.88],
    gap: 0.05,
    wide: 0.2,
    top: [1.3, 1, 0.72],
  }),
  city('x-topia', -150, 33, 0.6, 0.014, 0.014, [118, 138, 150], [30, 30, 40], 0.05, 1.2, {
    forms: [F.terraza, F.terraza, F.caja, F.torre],
    fill: [0.65, 0.88],
    gap: 0.06,
    wide: 0.3,
    top: [1.35, 1.3, 1.25],
  }),
  city('the-regency', -26, 10, 0, 0.015, 0.015, [128, 118, 98], [40, 36, 30], 0.08, 1, {
    hole: 0.05,
    forms: [F.caja, F.cuatro, F.cuatro, F.vigia],
    fill: [0.7, 0.85],
    gap: 0.06,
    wide: 0.2,
    top: [0.8, 0.8, 0.85],
  }),
];

// Mismos valores que LEVELS y CITY_LEVELS de pipeline/world/detail.py: [nivel, semiancho en grados].
const DOOM_LEVELS = [
  [14, 0.75],
  [13, 1.5],
  [12, 3],
  [11, 5],
] as const;
const CITY_LEVELS = [
  [12, 1],
  [11, 1.5],
] as const;
/** La malla de 64 segmentos agota el relieve (z6, 256 muestras) dos niveles más abajo. */
const GEOMETRY_MAX = 8;
/** Nivel más profundo con imagen propia bajo la tesela (x, y, z); fuera de las zonas de detalle,
 *  el último en que la malla aún gana relieve. Más abajo solo habría recortes de la misma imagen. */
export function deepestImagery(x: number, y: number, z: number) {
  const n = 2 ** z;
  const lat = (row: number) => Math.atan(Math.sinh(Math.PI * (1 - (2 * row) / n))) / DEG;
  const w = (x / n) * 360 - 180;
  const e = ((x + 1) / n) * 360 - 180;
  const north = lat(y);
  const south = lat(y + 1);
  let best = GEOMETRY_MAX;
  for (const c of CITIES) {
    const k = c.doom ? 1 : 1 / Math.cos(c.lat * DEG); // detail.py: las ciudades miden en grados «de suelo»
    for (const [level, half] of c.doom ? DOOM_LEVELS : CITY_LEVELS) {
      if (level <= best) break;
      if (
        w <= c.lon + half * k &&
        e >= c.lon - half * k &&
        south <= c.lat + half &&
        north >= c.lat - half
      ) {
        best = level;
        break;
      }
    }
  }
  return best;
}

export const hash2 = (a: number, b: number) => {
  const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return h - Math.floor(h);
};
const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);

/** Cuadrícula (u, v en manzanas) → grados de suelo (este, norte) desde el centro. */
export function toDeg(c: City, u: number, v: number): [number, number] {
  const x = u * c.bu;
  const y = v * c.bv;
  const cs = Math.cos(c.ang);
  const sn = Math.sin(c.ang);
  return [x * cs + y * sn, -x * sn + y * cs];
}
export function fromDeg(c: City, dx: number, dy: number): [number, number] {
  const cs = Math.cos(c.ang);
  const sn = Math.sin(c.ang);
  return [(dx * cs - dy * sn) / c.bu, (dx * sn + dy * cs) / c.bv];
}

/** Manzana (i, j): datos si se edifica, 'parque' si es verde (pasto pintado) o null (fuera, río, muralla, plaza, solar). */
export function site(c: City, i: number, j: number) {
  const [dx, dy] = toDeg(c, i + 0.5, j + 0.5);
  const r = Math.hypot(dx, dy);
  const a = Math.atan2(dy, dx);
  let edge = 3.6 + 0.4 * Math.sin(a * 5);
  let dens = clamp01(1.2 - r / 3.6);
  if (!c.doom) {
    const seed = hash2(c.lon, c.lat) * 6.28;
    edge = c.radius * (1 + 0.12 * Math.sin(a * 5 + seed) + 0.06 * Math.sin(a * 11 + 2 * seed));
    dens = clamp01(1.25 - r / edge);
  }
  if (r >= edge || r < (c.hole ?? 0)) return null;
  if (c.fx === 'river' && Math.abs(dx - 0.12 * Math.sin(dy * 4)) < 0.09) return null;
  if (c.doom) {
    if (Math.abs(dy - 0.35 * Math.sin(dx * 1.7) + 0.2) < 0.05) return null; // río
    if ([0.55, 1.4, 2.6].some((w) => Math.abs(r - w) < 0.02)) return null; // murallas
  }
  const park = c.doom ? 1 - hash2(i + 7, j + 3) : hash2(i + c.lon + 7, j + c.lat + 3);
  if (
    park < c.park ||
    (c.fx === 'central' && Math.abs((i + 0.5) * c.bu) < 0.05 && Math.abs((j + 0.5) * c.bv) < 0.22)
  )
    return 'parque' as const;
  // las afueras se van despoblando, como la pintura del suelo
  if (hash2(i + 3, j + 11) > dens * 2) return null;
  return { dens, roof: c.doom ? hash2(i, j) : hash2(i + c.lon, j + c.lat) };
}
/** Manzana edificada (densidad y tono de tejado) o null. */
export function block(c: City, i: number, j: number) {
  const s = site(c, i, j);
  return s === 'parque' ? null : s;
}

const frac = (x: number) => x - Math.floor(x);
/** Manzana con hito de barrio: un edificio que sobresale. */
export const landmark = (c: City, i: number, j: number) =>
  hash2(i + c.lon + 5, j + c.lat + 9) < (c.mark ?? 0.06);
// solo los lotes impares pueden absorber al siguiente: el par sabe si está ocupado sin estado
const wide = (c: City, a: number, b: number, k: number) =>
  c.wide > 0 && (k & 1) === 1 && k + 1 < c.lots && hash2(a + 0.3, b + 0.7) < c.wide;

export interface Lot {
  /** Centro y tamaño de la huella dentro de la manzana (0–1). */
  du: number;
  dv: number;
  su: number;
  sv: number;
  /** Altura total sobre el suelo (m), tejado incluido: el punto más alto es el centro de la huella. */
  h: number;
  form: Form;
}

/** Edificio del lote (k, l) de la manzana (i, j); null si es solar o lo ocupa el vecino ancho.
 *  Pura: la usan build() y quien necesite una azotea sin leer la GPU (avistamientos). */
export function lot(c: City, i: number, j: number, k: number, l: number, dens: number): Lot | null {
  const L = c.lots;
  const a = i * L + k;
  const b = j * L + l;
  if (!(k & 1) && wide(c, a - 1, b, k - 1)) return null;
  const hit = k === ((L >> 1) | 1) && l === k && landmark(c, i, j); // lote impar: nunca absorbido
  const r = hash2(a + 0.25, b + 0.75); // un sorteo, varias cifras
  if (!hit && r < c.gap) return null;
  const w = !hit && wide(c, a, b, k) ? 2 : 1; // el hito no se ensancha: su vecino queda de plaza
  const fu = c.fill[0] + (c.fill[1] - c.fill[0]) * frac(r * 13.7);
  const fv = c.fill[0] + (c.fill[1] - c.fill[0]) * frac(r * 157.3);
  const hh = hash2(a + 0.5, b + 0.5);
  return {
    du: (k + 0.12 + (0.88 - fu) * frac(r * 1931.1) + (w - 1 + fu) / 2) / L,
    dv: (l + 0.12 + (0.88 - fv) * frac(r * 23417.7) + fv / 2) / L,
    su: (w - 1 + fu) / L,
    sv: fv / L,
    h: (Math.min(c.bu, c.bv) / L) * M * c.tall * (0.4 + dens * (hit ? 4.5 : 0.6 + 3 * hh ** 3)),
    form: c.forms[hit ? c.forms.length - 1 : Math.floor(frac(r * 7.1) * c.forms.length)] as Form,
  };
}

/** Edificio unitario para el shader: x, z en ±0,5 y en «y» el NIVEL del vértice (0 cimiento, 1 hombro,
 *  2 arranque del cuerpo alto, 3 alero, 4 cumbrera). La normal solo marca fachada (horizontal, hacia
 *  fuera) o tejado (0,1,0); la luz sale de flatShading. `tiers`: base + cuerpo alto (lotes); sin él, un volumen. */
export function shape(tiers: boolean) {
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const face = (n: number[], ...v: number[][]) => {
    const o = pos.length / 3;
    for (const p of v) {
      pos.push(...p);
      nor.push(...n);
    }
    for (let t = 1; t < v.length - 1; t++) idx.push(o, o + t, o + t + 1);
  };
  const C: [number, number][] = [
    [-0.5, -0.5],
    [0.5, -0.5],
    [0.5, 0.5],
    [-0.5, 0.5],
  ]; // x, z
  const cx = (s: number) => (C[s & 3] as [number, number])[0];
  const cz = (s: number) => (C[s & 3] as [number, number])[1];
  const at = (s: number, y: number) => [cx(s), y, cz(s)];
  const walls = (y0: number, y1: number) => {
    for (let s = 0; s < 4; s++)
      face(
        [cx(s) + cx(s + 1), 0, cz(s) + cz(s + 1)],
        at(s + 1, y0),
        at(s, y0),
        at(s, y1),
        at(s + 1, y1),
      );
  };
  if (tiers) {
    walls(0, 1);
    face([0, 1, 0], at(3, 1), at(2, 1), at(1, 1), at(0, 1)); // hombro
    walls(2, 3);
  } else walls(0, 3);
  const up = [0, 1, 0];
  const r0 = [-0.5, 4, 0]; // cumbrera a lo largo de x
  const r1 = [0.5, 4, 0];
  face(up, at(1, 3), at(0, 3), r0, r1);
  face(up, at(2, 3), at(1, 3), r1);
  face(up, at(3, 3), at(2, 3), r1, r0);
  face(up, at(0, 3), at(3, 3), r0);
  const g = new BufferGeometry();
  g.setIndex(idx);
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  return g;
}

// mismo número de lotes cerca sea cual sea la ciudad (ver nb en update)
const NEAR_MAX = Math.max(
  ...CITIES.map((c) => (2 * Math.round(48 / c.lots) + 1) ** 2 * (c.lots - 1) ** 2),
);
const FAR_MAX = 49 * 49 * 4;

export class Cities {
  private near: InstancedMesh;
  private far: InstancedMesh;
  private unit = { value: 30 };
  private glow = { value: new Color() };
  private top = { value: new Vector3(1.15, 1.15, 1.15) };
  /** Dónde mira la cámara en la ciudad activa (en manzanas); nb < 0 si no hay lotes a la vista. */
  at: { c: City; u: number; v: number; ci: number; cj: number; nb: number } | null = null;
  /** Sube en cada build(): lo que se apoya en los edificios se recoloca. */
  builds = 0;
  private density = 1;
  private key = '';
  private version = -1;
  private frame = 0;
  private built = -1000;
  private dir = new Vector3();
  private target = new Vector3();
  private m = new Matrix4();
  private col = new Color();

  constructor(
    scene: Scene,
    /** Altura del relieve cargado (lat, lon en radianes), o null si aún no hay datos. */
    private height: (lat: number, lon: number) => number | null,
  ) {
    const mat = new MeshStandardMaterial({ roughness: 0.9, metalness: 0, flatShading: true });
    // El vertex shader da forma al edificio unitario; el fragment pinta ventanas por código en las
    // fachadas (se apagan de lejos para no hacer muaré) y tiñe tejados y terrazas.
    mat.onBeforeCompile = (s) => {
      s.uniforms.bwUnit = this.unit;
      s.uniforms.bwGlow = this.glow;
      s.uniforms.bwTop = this.top;
      s.vertexShader = `attribute vec4 bwForm;\nvarying vec2 vBw;\nvarying float vBwTop;\n${s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  // position.y es el nivel del vértice: 0 cimiento, 1 hombro, 2 arranque del cuerpo alto, 3 alero, 4 cumbrera
  // bwForm = (arranque, retranqueo, estrechamiento, cumbrera 0/1/2 + altura del tejado), en fracciones de la altura
  vec3 bwS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  float bwLv = position.y;
  float bwK = (bwLv > 1.5 ? 1.0 - bwForm.y : 1.0) * (bwLv > 2.5 ? 1.0 - bwForm.z : 1.0);
  if (bwLv > 0.5 && bwLv < 1.5 && normal.y > 0.5 && bwForm.y == 0.0) bwK = 0.0; // sin retranqueo no hay hombro que pintar
  transformed.xz = position.xz * bwK;
  if (bwLv > 3.5) transformed.x *= floor(bwForm.w) * 0.5;
  // cimiento enterrado (el relieve no es plano bajo el edificio); el resto, sobre el suelo
  transformed.y = bwLv < 0.5 ? -(max(bwS.x, bwS.z) * 0.25 + 100.0) / max(bwS.y, 1.0)
    : bwLv < 2.5 ? bwForm.x : bwLv < 3.5 ? 1.0 - fract(bwForm.w) : 1.0;
  // metros a lo largo de la fachada y sobre el suelo
  vBw = vec2(dot(transformed.xz * bwS.xz, vec2(-normal.z, normal.x)), transformed.y * bwS.y);
  vBwTop = normal.y;`,
      )}`;
      s.fragmentShader = `varying vec2 vBw;\nvarying float vBwTop;\nuniform float bwUnit;\nuniform vec3 bwGlow;\nuniform vec3 bwTop;\nfloat bwLit = 0.0;\n${s.fragmentShader
        .replace(
          '#include <emissivemap_fragment>',
          // un poco de luz propia: la cara en sombra no queda negra, y algunas ventanas encendidas
          '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * 0.1 + bwGlow * bwLit;',
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
  if (vBwTop < 0.5) {
    vec2 q = vBw / bwUnit;
    vec2 f = fract(q);
    float win = step(0.3, f.x) * step(0.35, f.y) * clamp(1.0 - fwidth(q.y) * 2.0, 0.0, 1.0);
    // base en penumbra: separa los edificios de la calle sin sombras
    diffuseColor.rgb *= (1.0 - 0.45 * win) * mix(0.7, 1.05, clamp(q.y / 10.0, 0.0, 1.0));
    vec2 cell = floor(q);
    bwLit = win * step(0.72, fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453)) * 0.7;
  } else diffuseColor.rgb *= bwTop;`,
        )}`;
    };
    const make = (n: number, name: string, tiers: boolean) => {
      const geo = shape(tiers);
      geo.setAttribute('bwForm', new InstancedBufferAttribute(new Float32Array(n * 4), 4));
      const mesh = new InstancedMesh(geo, mat, n);
      mesh.name = name;
      mesh.count = 0;
      mesh.visible = false;
      // las instancias rodean siempre el punto que mira la cámara (y position.y son niveles, no metros)
      mesh.frustumCulled = false;
      mesh.setColorAt(0, this.col);
      scene.add(mesh);
      return mesh;
    };
    this.near = make(NEAR_MAX, 'ciudad-lotes', true);
    this.far = make(FAR_MAX, 'ciudad-manzanas', false);
  }

  /** Perfil de calidad (1 = alto … 0,15 = mínimo): menos manzanas alrededor. */
  setDensity(d: number) {
    this.density = d;
    this.key = '';
  }

  /** `version` sube cada vez que carga una tesela: los edificios se vuelven a asentar en el relieve. */
  update(camera: PerspectiveCamera, version: number) {
    this.frame++;
    const cam = camera.position;
    const alt = cam.length() - R;
    if (alt > 400_000) return this.hide();
    // punto del suelo al que mira la cámara (acotado: mirando al horizonte no se va lejos)
    camera.getWorldDirection(this.dir);
    const b = cam.dot(this.dir);
    const disc = b * b - (cam.lengthSq() - R * R);
    const reach = alt * 1.8 + 1000; // el parche de lotes cubre el primer plano, no el horizonte
    const t = disc > 0 ? Math.min(-b - Math.sqrt(disc), reach) : reach;
    const p = this.target.copy(cam).addScaledVector(this.dir, t);
    const lat = Math.asin(p.z / p.length()) / DEG;
    const lon = Math.atan2(p.y, p.x) / DEG;
    const east = (c: City) => (((lon - c.lon + 540) % 360) - 180) * Math.cos(c.lat * DEG);
    const c = CITIES.find((x) => Math.hypot(east(x), lat - x.lat) < x.radius * 1.3);
    if (!c) return this.hide();
    // mismo número de lotes cerca sea cual sea la ciudad (Doomstadt tiene 49 por manzana)
    const nb = Math.round(((3 + 5 * this.density) * 6) / c.lots);
    const fb = Math.round(10 + 14 * this.density);
    const blockM = Math.min(c.bu, c.bv) * M;
    if (alt > fb * blockM * 3) return this.hide();
    const nearOn = alt < nb * blockM * 2.5;
    const [u, v] = fromDeg(c, east(c), lat - c.lat);
    const ci = (Math.floor(u) >> 1) * 2 + 1;
    const cj = (Math.floor(v) >> 1) * 2 + 1;
    this.at = { c, u, v, ci, cj, nb: nearOn ? nb : -1 };
    const key = `${c.slug}|${ci}|${cj}|${nearOn}|${nb}`;
    const moved = key !== this.key && this.frame - this.built > 15;
    const refined = version !== this.version && this.frame - this.built > 90;
    if (!moved && !refined) return;
    this.key = key;
    this.version = version;
    this.built = this.frame;
    this.build(c, ci, cj, nearOn ? nb : -1, fb);
  }

  private hide() {
    this.near.visible = this.far.visible = false;
    this.key = '';
    this.at = null;
  }

  private ex = new Vector3();
  private ez = new Vector3();
  /** Vertical en (u, v) y, de paso, los ejes de la cuadrícula sobre el suelo (ex, ez). */
  private frameAt(c: City, u: number, v: number, up: Vector3) {
    const [dx, dy] = toDeg(c, u, v);
    const la = (c.lat + dy) * DEG;
    const lo = (c.lon + dx / Math.cos(c.lat * DEG)) * DEG;
    const cl = Math.cos(la);
    const sl = Math.sin(la);
    const co = Math.cos(lo);
    const so = Math.sin(lo);
    up.set(cl * co, cl * so, sl);
    const cs = Math.cos(c.ang);
    const sn = Math.sin(c.ang);
    // este = (-so, co, 0); norte = (-sl·co, -sl·so, cl)
    this.ex.set(-so * cs + sl * co * sn, co * cs + sl * so * sn, -cl * sn);
    this.ez.set(so * sn + sl * co * cs, -co * sn + sl * so * cs, -cl * cs);
  }

  private groundAt(c: City, u: number, v: number) {
    const [dx, dy] = toDeg(c, u, v);
    return this.height((c.lat + dy) * DEG, (c.lon + dx / Math.cos(c.lat * DEG)) * DEG) ?? 0;
  }
  /** Punto del mundo a h metros sobre el suelo en (i + du, j + dv), con el mismo suelo interpolado que build(). */
  spotAt(c: City, i: number, j: number, du: number, dv: number, h: number, out: Vector3) {
    const g =
      (this.groundAt(c, i, j) * (1 - du) + this.groundAt(c, i + 1, j) * du) * (1 - dv) +
      (this.groundAt(c, i, j + 1) * (1 - du) + this.groundAt(c, i + 1, j + 1) * du) * dv;
    const [dx, dy] = toDeg(c, i + du, j + dv);
    const la = (c.lat + dy) * DEG;
    const lo = (c.lon + dx / Math.cos(c.lat * DEG)) * DEG;
    return out
      .set(Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la))
      .multiplyScalar(R + g + h);
  }

  private build(c: City, ci: number, cj: number, nb: number, fb: number) {
    this.builds++;
    this.top.value.fromArray(c.top);
    const L = c.lots;
    const lotM = (Math.min(c.bu, c.bv) / L) * M;
    this.unit.value = lotM / 5;
    const gl = c.glow ?? [255, 214, 150];
    this.glow.value.setRGB(gl[0] / 255, gl[1] / 255, gl[2] / 255, SRGBColorSpace);
    const up = new Vector3();
    this.frameAt(c, ci + 0.5, cj + 0.5, up);
    const origin = up.clone().multiplyScalar(R);
    const { ex, ez } = this;
    const ground = (u: number, v: number) => this.groundAt(c, u, v);
    // Marco y relieve una vez por manzana (trigonometría y muestreo son lo caro); dentro, el suelo
    // se interpola entre las cuatro esquinas y cada edificio se coloca con sumas.
    let i = 0;
    let j = 0;
    let g00 = 0;
    let g10 = 0;
    let g01 = 0;
    let g11 = 0;
    let roof = 0;
    const put = (
      mesh: InstancedMesh,
      idx: number,
      du: number, // centro y tamaño dentro de la manzana (0–1)
      dv: number,
      su: number,
      sv: number,
      h: number,
      shade: number,
      form: Form,
    ) => {
      const g = (g00 * (1 - du) + g10 * du) * (1 - dv) + (g01 * (1 - du) + g11 * du) * dv;
      const a = (du - 0.5) * c.bu * M;
      const b = -(dv - 0.5) * c.bv * M; // ez apunta en contra de v
      const sx = su * c.bu * M;
      const sz = sv * c.bv * M;
      const base = R + g; // el cimiento enterrado lo pone el shader
      this.m.set(
        ex.x * sx,
        up.x * h,
        ez.x * sz,
        up.x * base + ex.x * a + ez.x * b - origin.x,
        ex.y * sx,
        up.y * h,
        ez.y * sz,
        up.y * base + ex.y * a + ez.y * b - origin.y,
        ex.z * sx,
        up.z * h,
        ez.z * sz,
        up.z * base + ex.z * a + ez.z * b - origin.z,
        0,
        0,
        0,
        1,
      );
      mesh.setMatrixAt(idx, this.m);
      const k = shade / 255;
      this.col.setRGB(
        (c.roof[0] + c.vary[0] * roof) * k,
        (c.roof[1] + c.vary[1] * roof) * k,
        (c.roof[2] + c.vary[2] * roof) * k,
        SRGBColorSpace,
      );
      mesh.setColorAt(idx, this.col);
      let [s, n, t] = form;
      if (mesh === this.far) {
        // un solo volumen: la silueta media del edificio
        n *= 1 - s;
        t *= 1 - s;
        s = 0;
      }
      // con tope: si el alero baja del arranque del cuerpo alto, las paredes se invierten
      const pitch = Math.min((form[3] * Math.min(sx, sz) * (1 - n) * (1 - t)) / h, 0.6 * (1 - s));
      (mesh.geometry.attributes.bwForm as InstancedBufferAttribute).setXYZW(
        idx,
        s,
        n,
        t,
        form[4] + pitch,
      );
    };
    let n = 0;
    let f = 0;
    for (i = ci - fb; i <= ci + fb; i++)
      for (j = cj - fb; j <= cj + fb; j++) {
        const bl = block(c, i, j);
        if (!bl) continue;
        roof = bl.roof;
        this.frameAt(c, i + 0.5, j + 0.5, up);
        g00 = ground(i, j);
        g10 = ground(i + 1, j);
        g01 = ground(i, j + 1);
        g11 = ground(i + 1, j + 1);
        const ring = Math.max(Math.abs(i - ci), Math.abs(j - cj));
        if (ring <= nb) {
          for (let k = 1; k < L; k++)
            for (let l = 1; l < L; l++) {
              const b = lot(c, i, j, k, l, bl.dens);
              if (!b) continue;
              const shade = 0.85 + 0.3 * hash2(i * L + k, j * L + l);
              put(this.near, n++, b.du, b.dv, b.su, b.sv, b.h, shade, b.form);
            }
        } else {
          // lejos, cuatro volúmenes por manzana; el borde del parche baja a cero para que no se note
          const half = (L - 1) / (2 * L);
          const fade = lotM * c.tall * clamp01((fb - ring) / 4);
          if (fade <= 0) continue; // con h = 0 quedaría una tapa a ras de suelo
          const hit = landmark(c, i, j);
          for (let k = 0; k < 2; k++)
            for (let l = 0; l < 2; l++) {
              const hh = hash2(i * 2 + k + 0.5, j * 2 + l + 0.5);
              const top = hit && k + l === 2; // el cuadrante donde cae el lote del hito
              const h = fade * (top ? 0.4 + bl.dens * 4.5 : 0.5 + bl.dens * (0.4 + 2.2 * hh * hh));
              const w = half * (top ? 0.45 : 0.62 + 0.32 * frac(hh * 13.7));
              const fm = c.forms[
                top ? c.forms.length - 1 : Math.floor(frac(hh * 7.1) * c.forms.length)
              ] as Form;
              const du = 1 / L + (k + 0.5) * half;
              const dv = 1 / L + (l + 0.5) * half;
              put(this.far, f++, du, dv, w, w, h, 0.9 + 0.2 * hh, fm);
            }
        }
      }
    for (const [mesh, count] of [
      [this.near, n],
      [this.far, f],
    ] as const) {
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.position.copy(origin);
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      (mesh.geometry.attributes.bwForm as InstancedBufferAttribute).needsUpdate = true;
    }
  }
}
