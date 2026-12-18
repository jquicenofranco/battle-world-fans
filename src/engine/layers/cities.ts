// SPDX-License-Identifier: AGPL-3.0-or-later
// Ciudades en 3D: edificios instanciados sobre las manzanas que pinta pipeline/world/detail.py.
// Solo se generan alrededor del punto que mira la cámara: lote a lote cerca y una pieza por manzana
// más lejos. Así una ciudad de 190 km cabe en dos InstancedMesh (2 llamadas de dibujo).
import {
  BoxGeometry,
  Color,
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
  ...extra,
});
export const CITIES: City[] = [
  city('doomstadt', 0, 5, 0.21, 0.018, 0.018, [96, 88, 78], [60, 40, 30], 0.07, 1, {
    lots: 8,
    radius: 3.6,
    hole: 0.2,
    doom: true,
  }),
  city('dominio-2099', 54, 2, 0, 0.008, 0.008, [52, 56, 72], [40, 40, 70], 0.02, 3, {
    glow: [70, 220, 240],
  }),
  city('technopolis', 36, 40, 0.785, 0.012, 0.012, [140, 146, 152], [40, 40, 40], 0.04, 2),
  city('metropolitia', -26, -34, 0.35, 0.016, 0.016, [70, 54, 48], [30, 20, 16], 0, 1.5, {
    glow: [255, 120, 40],
  }),
  city('killville', 12, -35, 0.1, 0.02, 0.014, [104, 92, 80], [50, 30, 16], 0, 0.8),
  city('egyptia', 14, 35, 0, 0.007, 0.007, [186, 156, 112], [30, 26, 20], 0.03, 0.6, {
    hole: 0.12,
    fx: 'river',
  }),
  city('reino-de-manhattan', 20, -6, 0.5, 0.006, 0.024, [96, 96, 102], [60, 56, 50], 0, 2.5, {
    fx: 'central',
  }),
  city('utopolis', 12, 22, 0.2, 0.02, 0.02, [206, 202, 188], [30, 30, 30], 0.3, 0.7),
  city('monarquia-de-m', -2, 44, 0, 0.012, 0.012, [150, 104, 80], [40, 30, 20], 0.06, 1, {
    hole: 0.05,
  }),
  city('x-topia', -150, 33, 0.6, 0.014, 0.014, [118, 138, 150], [30, 30, 40], 0.05, 1.2),
  city('the-regency', -26, 10, 0, 0.015, 0.015, [128, 118, 98], [40, 36, 30], 0.08, 1, {
    hole: 0.05,
  }),
];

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

/** Manzana (i, j): densidad y tono de tejado, o null si no se edifica (fuera, parque, río, plaza). */
export function block(c: City, i: number, j: number) {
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
  const park = c.doom ? 1 - hash2(i + 7, j + 3) : hash2(i + c.lon + 7, j + c.lat + 3);
  if (park < c.park) return null;
  if (c.fx === 'central' && Math.abs((i + 0.5) * c.bu) < 0.05 && Math.abs((j + 0.5) * c.bv) < 0.22)
    return null;
  if (c.fx === 'river' && Math.abs(dx - 0.12 * Math.sin(dy * 4)) < 0.09) return null;
  if (c.doom) {
    if (Math.abs(dy - 0.35 * Math.sin(dx * 1.7) + 0.2) < 0.05) return null; // río
    if ([0.55, 1.4, 2.6].some((w) => Math.abs(r - w) < 0.02)) return null; // murallas
  }
  // las afueras se van despoblando, como la pintura del suelo
  if (hash2(i + 3, j + 11) > dens * 2) return null;
  return { dens, roof: c.doom ? hash2(i, j) : hash2(i + c.lon, j + c.lat) };
}

const NEAR_MAX = 17 * 17 * 49;
const FAR_MAX = 49 * 49 * 4;

export class Cities {
  private near: InstancedMesh;
  private far: InstancedMesh;
  private unit = { value: 30 };
  private glow = { value: new Color() };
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
    const geo = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const mat = new MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
    // Ventanas por código en las fachadas (se apagan de lejos para no hacer muaré) y azotea clara.
    mat.onBeforeCompile = (s) => {
      s.uniforms.bwUnit = this.unit;
      s.uniforms.bwGlow = this.glow;
      s.vertexShader = `varying vec3 vBw;\nvarying float vBwTop;\n${s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  vBw = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vBwTop = normal.y;`,
      )}`;
      s.fragmentShader = `varying vec3 vBw;\nvarying float vBwTop;\nuniform float bwUnit;\nuniform vec3 bwGlow;\nfloat bwLit = 0.0;\n${s.fragmentShader
        .replace(
          '#include <emissivemap_fragment>',
          // un poco de luz propia: la cara en sombra no queda negra, y algunas ventanas encendidas
          '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * 0.1 + bwGlow * bwLit;',
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
  if (vBwTop < 0.5) {
    vec2 q = vec2(vBw.x + vBw.z, vBw.y) / bwUnit;
    vec2 f = fract(q);
    float win = step(0.3, f.x) * step(0.35, f.y) * clamp(1.0 - fwidth(q.y) * 2.0, 0.0, 1.0);
    diffuseColor.rgb *= 1.0 - 0.45 * win;
    vec2 cell = floor(q);
    bwLit = win * step(0.72, fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453)) * 0.7;
  } else diffuseColor.rgb *= 1.15;`,
        )}`;
    };
    const make = (n: number, name: string) => {
      const mesh = new InstancedMesh(geo, mat, n);
      mesh.name = name;
      mesh.count = 0;
      mesh.visible = false;
      mesh.frustumCulled = false; // las instancias rodean siempre el punto que mira la cámara
      mesh.setColorAt(0, this.col);
      scene.add(mesh);
      return mesh;
    };
    this.near = make(NEAR_MAX, 'ciudad-lotes');
    this.far = make(FAR_MAX, 'ciudad-manzanas');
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
    const nb = Math.round(3 + 5 * this.density);
    const fb = Math.round(10 + 14 * this.density);
    const blockM = Math.min(c.bu, c.bv) * M;
    if (alt > fb * blockM * 3) return this.hide();
    const nearOn = alt < nb * blockM * 2.5;
    const [u, v] = fromDeg(c, east(c), lat - c.lat);
    const ci = (Math.floor(u) >> 1) * 2 + 1;
    const cj = (Math.floor(v) >> 1) * 2 + 1;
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

  private build(c: City, ci: number, cj: number, nb: number, fb: number) {
    const L = c.lots;
    const lotM = (Math.min(c.bu, c.bv) / L) * M;
    this.unit.value = lotM / 5;
    const gl = c.glow ?? [255, 214, 150];
    this.glow.value.setRGB(gl[0] / 255, gl[1] / 255, gl[2] / 255, SRGBColorSpace);
    const up = new Vector3();
    this.frameAt(c, ci + 0.5, cj + 0.5, up);
    const origin = up.clone().multiplyScalar(R);
    const { ex, ez } = this;
    const kLon = 1 / Math.cos(c.lat * DEG);
    const ground = (u: number, v: number) => {
      const [dx, dy] = toDeg(c, u, v);
      return this.height((c.lat + dy) * DEG, (c.lon + dx * kLon) * DEG) ?? 0;
    };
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
    ) => {
      const g = (g00 * (1 - du) + g10 * du) * (1 - dv) + (g01 * (1 - du) + g11 * du) * dv;
      const a = (du - 0.5) * c.bu * M;
      const b = -(dv - 0.5) * c.bv * M; // ez apunta en contra de v
      const sx = su * c.bu * M;
      const sz = sv * c.bv * M;
      const sink = Math.max(sx, sz) * 0.25 + 100; // enterrado: el relieve no es plano bajo el edificio
      const y = h + sink;
      const base = R + g - sink;
      this.m.set(
        ex.x * sx,
        up.x * y,
        ez.x * sz,
        up.x * base + ex.x * a + ez.x * b - origin.x,
        ex.y * sx,
        up.y * y,
        ez.y * sz,
        up.y * base + ex.y * a + ez.y * b - origin.y,
        ex.z * sx,
        up.z * y,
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
              const hh = hash2(i * L + k + 0.5, j * L + l + 0.5);
              const h = lotM * c.tall * (0.4 + bl.dens * (0.6 + 3 * hh ** 3));
              const shade = 0.85 + 0.3 * hash2(i * L + k, j * L + l);
              put(this.near, n++, (k + 0.56) / L, (l + 0.56) / L, 0.88 / L, 0.88 / L, h, shade);
            }
        } else {
          // lejos, cuatro volúmenes por manzana; el borde del parche baja a cero para que no se note
          const half = (L - 1) / (2 * L);
          const fade = lotM * c.tall * clamp01((fb - ring) / 4);
          for (let k = 0; k < 2; k++)
            for (let l = 0; l < 2; l++) {
              const hh = hash2(i * 2 + k + 0.5, j * 2 + l + 0.5);
              const h = fade * (0.5 + bl.dens * (0.4 + 2.2 * hh * hh));
              const du = 1 / L + (k + 0.5) * half;
              const dv = 1 / L + (l + 0.5) * half;
              put(this.far, f++, du, dv, half * 0.94, half * 0.94, h, 0.9 + 0.2 * hh);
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
    }
  }
}
