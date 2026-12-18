// SPDX-License-Identifier: AGPL-3.0-or-later
// F05: humo, clima y efectos propios de cada dominio (VID-004, VID-005, VID-020..031).
// Un solo sistema de partículas animado en el shader de vértices; dos materiales:
// aditivo para lo que brilla y normal para la materia (humo, polvo, nieve, niebla).
import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  type DirectionalLight,
  Float32BufferAttribute,
  FrontSide,
  Mesh,
  NormalBlending,
  Points,
  Quaternion,
  type Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import type { DomainInfo } from '../Globe';
import { rng } from './atmosphere';
import { ecef, LOGDEPTH_F, LOGDEPTH_V } from './life';

const DEG = Math.PI / 180;
const KM = 1000;
// Tipos de movimiento (deben coincidir con el shader).
const RISE = 0;
const FALL = 1;
const FLASH = 2;
const DRIFT = 3;
const PULSE = 4;

interface Fx {
  /** Requisito al que responde, para medir su coste (VID-040). */
  id: string;
  at: string | [number, number];
  n: number;
  kind: number;
  glow: boolean;
  color: string;
  /** Tamaño (m), rango aleatorio. */
  size: [number, number];
  /** Altura base y amplitud del movimiento (m). */
  base: number;
  amp: number;
  speed: number;
  /** Radio de dispersión en grados, o forma especial. */
  spread: number | 'escudo' | 'polos' | 'rejilla' | 'anillo' | 'rios';
  /** Visible entre estas altitudes de cámara (m) (VID-007). */
  near?: number;
  far: number;
}

const FX: Fx[] = [
  // VID-004: humo y vapor industrial
  ...['metropolitia', 'technopolis', 'killville'].map(
    (at): Fx => ({
      id: 'VID-004',
      at,
      n: 1400,
      kind: RISE,
      glow: false,
      color: '#8a8580',
      size: [3 * KM, 7 * KM],
      base: 2 * KM,
      amp: 22 * KM,
      speed: 0.04,
      spread: 2.5,
      far: 2500 * KM,
    }),
  ),
  // VID-005: tormentas eléctricas sobre Doomgard, polvo en desiertos, nieve en los polos
  {
    id: 'VID-005',
    at: 'doomgard',
    n: 250,
    kind: FLASH,
    glow: true,
    color: '#cfe0ff',
    size: [25 * KM, 60 * KM],
    base: 12 * KM,
    amp: 0,
    speed: 1.6,
    spread: 4,
    far: 9000 * KM,
  },
  ...['egyptia', 'warzone'].map(
    (at): Fx => ({
      id: 'VID-005',
      at,
      n: 1000,
      kind: DRIFT,
      glow: false,
      color: '#c9a66b',
      size: [6 * KM, 14 * KM],
      base: 3 * KM,
      amp: 25 * KM,
      speed: 0.15,
      spread: 5,
      far: 3000 * KM,
    }),
  ),
  {
    id: 'VID-005',
    at: [0, 0],
    n: 3000,
    kind: FALL,
    glow: false,
    color: '#f4f8ff',
    size: [2 * KM, 4 * KM],
    base: 1 * KM,
    amp: 15 * KM,
    speed: 0.05,
    spread: 'polos',
    far: 2500 * KM,
  },
  // VID-020: chispas en las fisuras del Escudo
  {
    id: 'VID-020',
    at: [-45, 0],
    n: 1500,
    kind: FLASH,
    glow: true,
    color: '#7fe8ff',
    size: [6 * KM, 15 * KM],
    base: 12 * KM,
    amp: 50 * KM,
    speed: 2,
    spread: 'escudo',
    far: 7000 * KM,
  },
  // VID-021: luz que cae del árbol cósmico y luces ceremoniales del castillo
  {
    id: 'VID-021',
    at: 'doomstadt',
    n: 1500,
    kind: FALL,
    glow: true,
    color: '#ffd36b',
    size: [300, 700],
    base: 1.5 * KM,
    amp: 9 * KM,
    speed: 0.08,
    spread: 0.06,
    far: 400 * KM,
  },
  {
    id: 'VID-021',
    at: 'doomstadt',
    n: 400,
    kind: PULSE,
    glow: true,
    color: '#ffb347',
    size: [200, 400],
    base: 600,
    amp: 0,
    speed: 2,
    spread: 0.15,
    far: 500 * KM,
  },
  // VID-022: niebla gris verdosa de Deadlands
  {
    id: 'VID-022',
    at: 'deadlands',
    n: 450,
    kind: DRIFT,
    glow: false,
    color: '#6f7d68',
    size: [40 * KM, 90 * KM],
    base: 4 * KM,
    amp: 30 * KM,
    speed: 0.05,
    spread: 9,
    far: 30000 * KM,
  },
  // VID-023: patrón geométrico de luces frías en Perfection
  {
    id: 'VID-023',
    at: 'perfection',
    n: 1400,
    kind: PULSE,
    glow: true,
    color: '#9fd8ff',
    size: [4 * KM, 8 * KM],
    base: 1 * KM,
    amp: 0,
    speed: 0.8,
    spread: 'rejilla',
    far: 30000 * KM,
  },
  // VID-024: colmenas bioluminiscentes y enjambres oscuros de New Xandar
  {
    id: 'VID-024',
    at: 'new-xandar',
    n: 900,
    kind: PULSE,
    glow: true,
    color: '#ffb020',
    size: [3 * KM, 6 * KM],
    base: 1 * KM,
    amp: 0,
    speed: 1.2,
    spread: 6,
    far: 20000 * KM,
  },
  {
    id: 'VID-024',
    at: 'new-xandar',
    n: 1500,
    kind: DRIFT,
    glow: false,
    color: '#1a1410',
    size: [1 * KM, 2 * KM],
    base: 5 * KM,
    amp: 15 * KM,
    speed: 0.6,
    spread: 5,
    far: 1500 * KM,
  },
  // VID-025: brillo gamma de Greenland (más intenso de noche)
  {
    id: 'VID-025',
    at: 'greenland',
    n: 220,
    kind: PULSE,
    glow: true,
    color: '#5dff6a',
    size: [50 * KM, 110 * KM],
    base: 5 * KM,
    amp: 0,
    speed: 0.4,
    spread: 8,
    far: 30000 * KM,
  },
  // VID-026: destellos de fuego bajo la cúpula de Limbo (la cúpula es una malla, abajo)
  {
    id: 'VID-026',
    at: 'limbo',
    n: 600,
    kind: FLASH,
    glow: true,
    color: '#ff5a20',
    size: [8 * KM, 20 * KM],
    base: 3 * KM,
    amp: 0,
    speed: 1.2,
    spread: 3.5,
    far: 8000 * KM,
  },
  // VID-028: destellos en la tierra de nadie de Warzone
  {
    id: 'VID-028',
    at: 'warzone',
    n: 800,
    kind: FLASH,
    glow: true,
    color: '#ffd9a0',
    size: [3 * KM, 8 * KM],
    base: 1 * KM,
    amp: 0,
    speed: 2.5,
    spread: 4,
    far: 3000 * KM,
  },
  // VID-029: ríos de metal fundido de Metropolitia, visibles desde la órbita
  {
    id: 'VID-029',
    at: 'metropolitia',
    n: 1000,
    kind: PULSE,
    glow: true,
    color: '#ff6a10',
    size: [8 * KM, 15 * KM],
    base: 500,
    amp: 0,
    speed: 0.7,
    spread: 'rios',
    far: 30000 * KM,
  },
  // VID-030: niebla de la Isla de Agamotto, que solo se disipa por debajo de 50 km
  {
    id: 'VID-030',
    at: 'isla-de-agamotto',
    n: 300,
    kind: DRIFT,
    glow: false,
    color: '#e8ecf2',
    size: [30 * KM, 60 * KM],
    base: 12 * KM,
    amp: 15 * KM,
    speed: 0.05,
    spread: 2.5,
    near: 50 * KM,
    far: 30000 * KM,
  },
  // VID-031: agua turquesa luminosa alrededor de Arcadia
  {
    id: 'VID-031',
    at: 'arcadia',
    n: 1500,
    kind: PULSE,
    glow: true,
    color: '#30ffe0',
    size: [6 * KM, 12 * KM],
    base: 200,
    amp: 0,
    speed: 0.6,
    spread: 'anillo',
    far: 30000 * KM,
  },
];

const VERT = `${LOGDEPTH_V}
  attribute vec3 color; attribute vec4 p1; attribute vec4 p2;
  uniform float time; uniform float alt; uniform float scale; uniform vec3 sunDir; uniform float glow;
  varying vec3 vC; varying float vA;
  void main(){
    float kind = p1.x, ph = p1.y, size = p1.z, speed = p1.w;
    float base = p2.x, amp = p2.y, near = p2.z, far = p2.w;
    vec3 up = normalize(position);
    vec3 east = normalize(cross(vec3(0.,0.,1.), up) + vec3(1e-6));
    vec3 north = cross(up, east);
    float h = base; vec3 off = vec3(0.); float a = 1.;
    float f = fract(ph + time*speed);
    if (kind < 0.5) { h += amp*f; size *= 0.5 + 1.5*f; a = sin(3.1416*f)*0.6; off = east*f*amp*0.4; }
    else if (kind < 1.5) { h += amp*(1.-f); a = sin(3.1416*f); off = east*sin(ph*40.+time*0.3)*amp*0.05; }
    else if (kind < 2.5) {
      float k = floor(time*speed + ph*57.);
      float r = fract(sin(k*12.9898 + ph*78.233)*43758.5453);
      a = r > 0.9 ? 1. - fract(time*speed + ph*57.) : 0.;
    }
    else if (kind < 3.5) {
      float w = time*speed + ph*6.2832;
      h += amp*0.1*sin(w);
      off = (east*sin(w*0.7 + ph*20.) + north*cos(w*0.5 + ph*31.))*amp;
      a = 0.55;
    }
    else { a = 0.55 + 0.45*sin(time*speed + ph*6.2832); }
    float light = max(dot(up, normalize(sunDir)), 0.);
    // Lo que brilla se ve más de noche; la materia toma la luz del sol.
    vC = glow > 0.5 ? color * (0.6 + 0.9*smoothstep(0.2, -0.2, dot(up, normalize(sunDir)))) : color*(0.18 + 0.82*light);
    a *= smoothstep(near*0.6, max(near, 1.), alt) * (1. - smoothstep(far, far*2., alt));
    vec3 w = position + up*h + off;
    vec4 mv = modelViewMatrix*vec4(w, 1.);
    gl_Position = projectionMatrix*mv;
    float ps = size*scale / max(-mv.z, 1.);
    a *= clamp(ps, 0., 1.);
    vA = a;
    gl_PointSize = clamp(ps, 1., 48.); // tope: las partículas grandes multiplican el coste de relleno
    #include <logdepthbuf_vertex>
  }`;

const FRAG = `${LOGDEPTH_F}
  uniform float fade; uniform float glow; varying vec3 vC; varying float vA;
  void main(){
    #include <logdepthbuf_fragment>
    float d = 1. - smoothstep(0., 0.5, length(gl_PointCoord - 0.5));
    float a = d*d*vA*fade;
    if (a < 0.003) discard;
    gl_FragColor = glow > 0.5 ? vec4(vC*a*2.4, a) : vec4(vC, a*0.7);
  }`;

export class Effects {
  private sets: { points: Points; mat: ShaderMaterial }[] = [];
  private dome: Mesh | null = null;
  private domeMat: ShaderMaterial | null = null;
  private visible = true;
  /** Partículas por requisito, para medir el coste de cada efecto (VID-040). */
  readonly counts: Record<string, number> = {};

  constructor(scene: Scene, domains: DomainInfo[], sun: DirectionalLight) {
    const bySlug = new Map(domains.map((d) => [d.slug, d]));
    const rand = rng(2015);
    const recs: { glow: boolean; v: number[] }[] = [];
    for (const fx of FX) {
      const d = typeof fx.at === 'string' ? bySlug.get(fx.at) : null;
      if (typeof fx.at === 'string' && !d) continue;
      const [lat0, lon0] = d ? [d.lat, d.lon] : (fx.at as [number, number]);
      const c = new Color(fx.color);
      this.counts[fx.id] = (this.counts[fx.id] ?? 0) + fx.n;
      for (let i = 0; i < fx.n; i++) {
        const [lat, lon] = place(fx, lat0, lon0, i, rand);
        const [x, y, z] = ecef(lat, lon);
        const size = fx.size[0] + rand() * (fx.size[1] - fx.size[0]);
        const speed = fx.speed * (0.6 + rand() * 0.8);
        recs.push({
          glow: fx.glow,
          // biome-ignore format: posición, color, p1 (tipo, fase, tamaño, velocidad), p2 (base, amplitud, near, far)
          v: [x, y, z, c.r, c.g, c.b, fx.kind, rand(), size, speed, fx.base, fx.amp, fx.near ?? 0, fx.far],
        });
      }
    }
    // Mezcla aleatoria: así setDensity (drawRange) recorta todos los efectos por igual.
    for (let i = recs.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [recs[i], recs[j]] = [recs[j] as (typeof recs)[0], recs[i] as (typeof recs)[0]];
    }
    for (const glow of [false, true]) {
      const list = recs.filter((r) => r.glow === glow);
      const g = new BufferGeometry();
      // columnas en Float32Array (sin arrays intermedios: esto corre al arrancar)
      const col = (a: number, b: number) => {
        const k = b - a;
        const out = new Float32Array(list.length * k);
        list.forEach((r, i) => {
          for (let j = 0; j < k; j++) out[i * k + j] = r.v[a + j] as number;
        });
        return out;
      };
      g.setAttribute('position', new Float32BufferAttribute(col(0, 3), 3));
      g.setAttribute('color', new Float32BufferAttribute(col(3, 6), 3));
      g.setAttribute('p1', new Float32BufferAttribute(col(6, 10), 4));
      g.setAttribute('p2', new Float32BufferAttribute(col(10, 14), 4));
      const mat = new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: glow ? AdditiveBlending : NormalBlending,
        uniforms: {
          time: { value: 0 },
          alt: { value: 1e7 },
          scale: { value: 800 },
          fade: { value: 1 },
          glow: { value: glow ? 1 : 0 },
          sunDir: { value: sun.position },
        },
        vertexShader: VERT,
        fragmentShader: FRAG,
      });
      const points = new Points(g, mat);
      points.frustumCulled = false;
      points.name = glow ? 'efectos-brillo' : 'efectos-materia';
      // la materia (humo, niebla) antes que los brillos
      points.renderOrder = glow ? 3 : 2;
      scene.add(points);
      this.sets.push({ points, mat });
    }

    // VID-026: cúpula de fuerza roja sobre Limbo
    const limbo = bySlug.get('limbo');
    if (limbo) {
      this.domeMat = new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: FrontSide,
        blending: AdditiveBlending,
        uniforms: { time: { value: 0 }, fade: { value: 1 } },
        vertexShader: `${LOGDEPTH_V}
          varying vec3 vN; varying vec3 vV; varying float vY;
          void main(){
            vN = normalize(normalMatrix*normal); vY = position.y;
            vec4 mv = modelViewMatrix*vec4(position,1.); vV = normalize(-mv.xyz);
            gl_Position = projectionMatrix*mv;
            #include <logdepthbuf_vertex>
          }`,
        fragmentShader: `${LOGDEPTH_F}
          uniform float time; uniform float fade; varying vec3 vN; varying vec3 vV; varying float vY;
          void main(){
            #include <logdepthbuf_fragment>
            float fr = pow(1. - abs(dot(vN, vV)), 2.5);
            float bands = 0.7 + 0.3*sin(vY*0.00004 - time*1.5);
            float a = (0.08 + 0.9*fr)*bands*fade;
            gl_FragColor = vec4(vec3(1., 0.22, 0.12)*a, a);
          }`,
      });
      const r = 520 * KM;
      this.dome = new Mesh(
        new SphereGeometry(r, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2),
        this.domeMat,
      );
      const up = new Vector3(...ecef(limbo.lat, limbo.lon)).normalize();
      this.dome.position.copy(up).multiplyScalar(6_371_000 - 25 * KM);
      this.dome.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), up));
      this.dome.name = 'cupula-limbo';
      scene.add(this.dome);
    }
  }

  setVisible(v: boolean) {
    this.visible = v;
  }

  setDensity(k: number) {
    for (const { points } of this.sets) {
      const g = points.geometry;
      g.setDrawRange(0, Math.floor((g.attributes.position?.count ?? 0) * k));
    }
  }

  /** `pxPerRad`: alto del lienzo en píxeles / (2·tan(fov/2)). */
  update(t: number, alt: number, pxPerRad: number) {
    for (const { points, mat } of this.sets) {
      const u = mat.uniforms as Record<string, { value: number }>;
      (u.time as { value: number }).value = t;
      (u.alt as { value: number }).value = alt;
      (u.scale as { value: number }).value = pxPerRad;
      points.visible = this.visible && (points.geometry.drawRange.count ?? 1) > 0;
    }
    if (this.dome && this.domeMat) {
      (this.domeMat.uniforms.time as { value: number }).value = t;
      this.dome.visible = this.visible;
    }
  }
}

/** Posición de la partícula i según la forma del efecto. */
function place(
  fx: Fx,
  lat0: number,
  lon0: number,
  i: number,
  rand: () => number,
): [number, number] {
  const disk = (r: number): [number, number] => {
    const rr = r * Math.sqrt(rand());
    const th = rand() * Math.PI * 2;
    const lat = lat0 + rr * Math.sin(th);
    return [lat, lon0 + (rr * Math.cos(th)) / Math.max(Math.cos(lat * DEG), 0.15)];
  };
  switch (fx.spread) {
    case 'escudo':
      return [-45 + (rand() - 0.5) * 0.3, -95 + rand() * 190] as [number, number];
    case 'polos': {
      const s = i % 2 ? 1 : -1;
      return [s * (72 + 17 * Math.sqrt(rand())), rand() * 360 - 180] as [number, number];
    }
    case 'rejilla': {
      const [lat, lon] = disk(7);
      const snap = (v: number) => Math.round(v / 0.6) * 0.6;
      return rand() < 0.5 ? [snap(lat), lon] : ([lat, snap(lon)] as [number, number]);
    }
    case 'anillo': {
      const th = rand() * Math.PI * 2;
      const rr = 4.5 + rand() * 1.6;
      return [lat0 + rr * Math.sin(th), lon0 + (rr * Math.cos(th)) / Math.cos(lat0 * DEG)] as [
        number,
        number,
      ];
    }
    case 'rios': {
      // 6 ríos: caminatas desde el centro hacia fuera
      const k = i % 6;
      const s = (i / fx.n) * 6;
      const th = k * 1.05 + Math.sin(s * 3 + k) * 0.35;
      const rr = s * 0.9;
      return [lat0 + rr * Math.sin(th), lon0 + (rr * Math.cos(th)) / Math.cos(lat0 * DEG)] as [
        number,
        number,
      ];
    }
    default:
      return disk(fx.spread);
  }
}
