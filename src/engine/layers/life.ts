// SPDX-License-Identifier: AGPL-3.0-or-later
// F05: el Escudo, rutas con tráfico, luces de ciudad y brillos de dominio. Todo en shaders (VID-*).
import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  type DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  type PerspectiveCamera,
  Points,
  type Scene,
  ShaderMaterial,
} from 'three';
import { R } from '../camera/math';
import type { DomainInfo } from '../Globe';
import { rng } from './atmosphere';

const DEG = Math.PI / 180;
export const ecef = (lat: number, lon: number, h = 0) => {
  const r = R + h;
  return [
    r * Math.cos(lat * DEG) * Math.cos(lon * DEG),
    r * Math.cos(lat * DEG) * Math.sin(lon * DEG),
    r * Math.sin(lat * DEG),
  ] as const;
};

export const LOGDEPTH_V = '#include <common>\n#include <logdepthbuf_pars_vertex>';
export const LOGDEPTH_F = '#include <logdepthbuf_pars_fragment>';

/** Colores de los brillos por efecto de dominio (VID-010..). */
const FX_COLOR: Record<string, string> = {
  gamma: '#7dff5a',
  lava: '#ff6a1a',
  neon: '#ff3df0',
  energia: '#66e0ff',
  colmenas: '#d9a33a',
  rayos: '#bcd8ff',
  cupula: '#ff3030',
};

export class Life {
  readonly shield: Mesh;
  private shieldMat: ShaderMaterial;
  private routes: Points;
  private routeMat: ShaderMaterial;
  private lights: Points;
  private lightMat: ShaderMaterial;
  private visible = true;
  private density = 1;

  constructor(
    scene: Scene,
    domains: DomainInfo[],
    private sun: DirectionalLight,
  ) {
    // ——— El Escudo: muro de energía de costa a costa a 45°S (VID-020) ———
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const N = 400;
    for (let i = 0; i <= N; i++) {
      const lon = -95 + (190 * i) / N;
      const lat = -45 + Math.sin(lon * 0.09) * 0.4;
      pos.push(...ecef(lat, lon, 10_000), ...ecef(lat, lon, 95_000));
      uv.push(i / N, 0, i / N, 1);
      if (i < N) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
    }
    const sg = new BufferGeometry();
    sg.setAttribute('position', new Float32BufferAttribute(pos, 3));
    sg.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    sg.setIndex(idx);
    this.shieldMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      uniforms: { time: { value: 0 }, fade: { value: 1 } },
      vertexShader: `${LOGDEPTH_V}
        varying vec2 vUv;
        void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `${LOGDEPTH_F}
        uniform float time; uniform float fade; varying vec2 vUv;
        void main(){
          #include <logdepthbuf_fragment>
          float band = sin(vUv.x*900.0 - time*2.0)*0.5+0.5;
          float pulse = sin(vUv.y*14.0 - time*3.0)*0.5+0.5;
          float edge = smoothstep(1.0,0.0,vUv.y);
          float a = edge*(0.25 + 0.35*band*pulse) * fade;
          gl_FragColor = vec4(vec3(0.35,0.85,1.0)*a*1.6, a);
        }`,
    });
    this.shield = new Mesh(sg, this.shieldMat);
    this.shield.name = 'escudo';

    // ——— Rutas: partículas entre dominios cercanos, animadas en el shader (VID-001) ———
    const rand = rng(99);
    const surf = domains.filter((d) => d.layer === 'superficie');
    const a: number[] = [];
    const b: number[] = [];
    const ph: number[] = [];
    const kind: number[] = [];
    for (const d of surf) {
      const near = surf
        .filter((o) => o !== d)
        .map((o) => ({
          o,
          dist: Math.hypot(o.lat - d.lat, (o.lon - d.lon) * Math.cos(d.lat * DEG)),
        }))
        .sort((x, y) => x.dist - y.dist)
        .slice(0, 3);
      for (const { o, dist } of near) {
        if (dist > 40) continue;
        const crossesShield = (d.lat + 45) * (o.lat + 45) < 0;
        if (crossesShield) continue; // nadie cruza el Escudo
        const n = Math.round(30 + d.lifeDensity * 90);
        const k = dist > 25 ? 2 : rand() < 0.5 ? 0 : 1; // 0 caravana, 1 barco/río, 2 nave
        for (let i = 0; i < n; i++) {
          a.push(...ecef(d.lat, d.lon));
          b.push(...ecef(o.lat, o.lon));
          ph.push(rand(), 0.004 + rand() * 0.01);
          kind.push(k);
        }
      }
    }
    const rg = new BufferGeometry();
    rg.setAttribute('position', new Float32BufferAttribute(a, 3));
    rg.setAttribute('b', new Float32BufferAttribute(b, 3));
    rg.setAttribute('phase', new Float32BufferAttribute(ph, 2));
    rg.setAttribute('kind', new Float32BufferAttribute(kind, 1));
    this.routeMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { time: { value: 0 }, fade: { value: 1 }, sunDir: { value: sun.position } },
      vertexShader: `${LOGDEPTH_V}
        attribute vec3 b; attribute vec2 phase; attribute float kind;
        uniform float time; varying float vK; varying float vNight;
        uniform vec3 sunDir;
        void main(){
          float f = fract(phase.x + time*phase.y);
          vec3 p = normalize(mix(position, b, f));
          float lift = kind > 1.5 ? 60000.0 + 90000.0*sin(3.14159*f) : 16000.0;
          vec3 w = p * (${R.toFixed(1)} + lift);
          vK = kind; vNight = smoothstep(0.15, -0.2, dot(p, normalize(sunDir)));
          vec4 mv = modelViewMatrix*vec4(w,1.);
          gl_Position = projectionMatrix*mv;
          gl_PointSize = kind > 1.5 ? 3.0 : 2.2;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `${LOGDEPTH_F}
        uniform float fade; varying float vK; varying float vNight;
        void main(){
          #include <logdepthbuf_fragment>
          vec2 c = gl_PointCoord-0.5; float d = 1.0 - smoothstep(0.2,0.5,length(c));
          vec3 col = vK > 1.5 ? vec3(0.7,0.9,1.0) : vK > 0.5 ? vec3(0.4,0.8,1.0) : vec3(1.0,0.75,0.4);
          float a = d * fade * (0.45 + 0.55*vNight);
          gl_FragColor = vec4(col*a, a);
        }`,
    });
    this.routes = new Points(rg, this.routeMat);
    this.routes.frustumCulled = false;

    // ——— Luces de ciudad y brillos de dominio, solo en el lado nocturno (ATM-020, VID-010) ———
    const lp: number[] = [];
    const lc: number[] = [];
    const ls: number[] = [];
    for (const d of domains) {
      if (d.layer === 'orbita' || d.layer === 'cielo') continue;
      const urbano = ['urbano', 'metal', 'ruinas'].includes(d.bioma);
      const n = Math.round((urbano ? 900 : 220) * (0.3 + d.lifeDensity));
      const fx = d.fx.find((f) => FX_COLOR[f]);
      const c = new Color(fx ? FX_COLOR[fx] : urbano ? '#ffcf8a' : '#ffb870');
      const spread = urbano ? 3 : 4.5;
      for (let i = 0; i < n; i++) {
        // racimos: la mitad cerca del centro, el resto disperso
        const rr = spread * (i % 2 ? rand() ** 2 * 0.35 : rand());
        const th = rand() * Math.PI * 2;
        const lat = d.lat + rr * Math.sin(th);
        const lon = d.lon + (rr * Math.cos(th)) / Math.max(Math.cos(d.lat * DEG), 0.2);
        lp.push(...ecef(lat, lon, 14_000));
        lc.push(c.r, c.g, c.b);
        ls.push(1 + rand() * 2.2);
      }
    }
    const lg = new BufferGeometry();
    lg.setAttribute('position', new Float32BufferAttribute(lp, 3));
    lg.setAttribute('color', new Float32BufferAttribute(lc, 3));
    lg.setAttribute('size', new Float32BufferAttribute(ls, 1));
    this.lightMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { sunDir: { value: sun.position }, fade: { value: 1 }, night: { value: 1 } },
      vertexShader: `${LOGDEPTH_V}
        attribute vec3 color; attribute float size; uniform vec3 sunDir; uniform float night;
        varying vec3 vC; varying float vA;
        void main(){
          vec3 n = normalize(position);
          vA = mix(0.12, 1.0, smoothstep(0.1, -0.25, dot(n, normalize(sunDir))) * night);
          vC = color;
          vec4 mv = modelViewMatrix*vec4(position,1.);
          gl_Position = projectionMatrix*mv;
          gl_PointSize = size;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `${LOGDEPTH_F}
        uniform float fade; varying vec3 vC; varying float vA;
        void main(){
          #include <logdepthbuf_fragment>
          float d = 1.0 - smoothstep(0.1,0.5,length(gl_PointCoord-0.5));
          float a = d*vA*fade;
          gl_FragColor = vec4(vC*a, a);
        }`,
    });
    this.lights = new Points(lg, this.lightMat);
    this.lights.frustumCulled = false;

    scene.add(this.shield, this.routes, this.lights);
  }

  setVisible(v: boolean) {
    this.visible = v;
  }

  setNight(v: boolean) {
    (this.lightMat.uniforms.night as { value: number }).value = v ? 1 : 0;
  }

  setDensity(k: number) {
    this.density = k;
    const g = this.routes.geometry;
    g.setDrawRange(0, Math.floor((g.attributes.position?.count ?? 0) * k));
  }

  update(t: number, alt: number, _camera: PerspectiveCamera) {
    (this.shieldMat.uniforms.time as { value: number }).value = t;
    (this.routeMat.uniforms.time as { value: number }).value = t;
    // Rutas y luces: visibles desde la órbita media; se apagan al acercarse mucho (flotan sobre el relieve).
    const fade = Math.min(1, Math.max(0, (alt - 60_000) / 300_000));
    (this.routeMat.uniforms.fade as { value: number }).value = fade;
    (this.lightMat.uniforms.fade as { value: number }).value = Math.min(
      1,
      Math.max(0, (alt - 30_000) / 150_000),
    );
    (this.shieldMat.uniforms.fade as { value: number }).value = 1;
    this.routes.visible = this.visible && fade > 0.01 && this.density > 0;
    this.lights.visible = this.visible;
    void this.sun;
  }
}
