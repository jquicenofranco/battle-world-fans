// SPDX-License-Identifier: AGPL-3.0-or-later
// Avistamientos: una silueta genérica (la misma para todos, C-012) y un haz de luz sobre un punto de
// la ciudad. 2 llamadas de dibujo mientras hay uno activo; nada de trabajo por frame cuando no.
import {
  AdditiveBlending,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  type PerspectiveCamera,
  type Scene,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';
import type { Where } from '../../lib/sightings';
import { type CameraView, clamp, R } from '../camera/math';
import { type Cities, type City, lot, site } from './cities';

const DEG = Math.PI / 180;
const M = R * DEG;
const Y = new Vector3(0, 1, 0);
export interface Spot {
  where: Where;
  /** Manzana y posición dentro de ella (0–1). */
  i: number;
  j: number;
  du: number;
  dv: number;
  /** Altura sobre el suelo (0 en calle y parque). */
  h: number;
}

/** Elige el punto: a 2…nb−2 manzanas de la que mira la cámara (bi, bj), siempre dentro del anillo de lotes. */
export function pickSpot(
  c: City,
  bi: number,
  bj: number,
  nb: number,
  rnd: () => number,
): Spot | null {
  const far = Math.max(2, nb - 2);
  const built: [number, number, number][] = [];
  const parks: [number, number][] = [];
  for (let i = bi - far; i <= bi + far; i++)
    for (let j = bj - far; j <= bj + far; j++) {
      if (Math.max(Math.abs(i - bi), Math.abs(j - bj)) < 2) continue; // no delante de las narices
      const s = site(c, i, j);
      if (s === 'parque') parks.push([i, j]);
      else if (s) built.push([i, j, s.dens]);
    }
  const any = <T>(a: T[]) => a[Math.floor(rnd() * a.length)] as T;
  const r = rnd();
  if (r < 0.15 && parks.length) {
    const [i, j] = any(parks);
    return { where: 'parque', i, j, du: 0.5, dv: 0.5, h: 0 };
  }
  if (!built.length) return null;
  const [i, j, dens] = any(built);
  if (r < 0.4) return { where: 'calle', i, j, du: 0.06, dv: 0.06, h: 0 }; // el cruce: se ve por dos calles
  const L = c.lots;
  let best: Spot | null = null;
  // el edificio más alto de cuatro lotes al azar: que destaque (los solares no cuentan)
  for (let n = 0; n < 4; n++) {
    const b = lot(c, i, j, 1 + Math.floor(rnd() * (L - 1)), 1 + Math.floor(rnd() * (L - 1)), dens);
    if (b && (!best || b.h > best.h))
      best = { where: b.form[3] ? 'tejado' : 'azotea', i, j, du: b.du, dv: b.dv, h: b.h };
  }
  return best ?? { where: 'calle', i, j, du: 0.06, dv: 0.06, h: 0 };
}

/** Distancia (m) a la que cuenta como encontrado. Se suma la altura del edificio (h; 0 = a ras de
 *  suelo, donde se suma la de las torres de alrededor): basta con llegar al pie del haz. */
export function findRadius(c: City, h: number) {
  const lot = (Math.min(c.bu, c.bv) / c.lots) * M;
  return clamp(lot * 10, 1800, 3500) + (h || lot * c.tall * 2);
}
/** Encontrado: cerca, delante y dentro de la pantalla (x, y, z en coordenadas de recorte). */
export const isFound = (dist: number, x: number, y: number, z: number, near: number) =>
  dist < near && z < 1 && Math.abs(x) < 0.9 && Math.abs(y) < 0.9;
/** Vista a d metros del punto, por detrás según el rumbo y mirándolo desde arriba (50°). */
export function approachView(
  lat: number,
  lon: number,
  alt: number,
  d: number,
  heading: number,
): CameraView {
  const off = (d * Math.sin(50 * DEG)) / M;
  return {
    lat: lat - off * Math.cos(heading * DEG),
    lon: lon - (off * Math.sin(heading * DEG)) / Math.cos(lat * DEG),
    alt: alt + d * Math.cos(50 * DEG),
    heading,
    pitch: 50,
  };
}

/** Pictograma humano genérico (cabeza redonda y trazos), negro con borde claro. El mismo para todos. */
function pictogram() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.shadowColor = '#ffe9b0'; // borde claro: se lee sobre tejados oscuros y de noche
  g.shadowBlur = 6;
  g.lineCap = 'round';
  const line = (w: number, x: number, y1: number, y2: number) => {
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, y1);
    g.lineTo(x, y2);
    g.stroke();
  };
  // tres pasadas: el borde queda marcado
  for (let n = 0; n < 3; n++) {
    g.beginPath();
    g.arc(32, 22, 13, 0, 7);
    g.fill();
    line(30, 32, 54, 78);
    line(13, 25, 86, 116);
    line(13, 39, 86, 116);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Segundos de cada salida. */
const FLEE = { vuela: 1.6, corre: 1.4, funde: 0.5 };

export class Sightings {
  private sprite: Sprite;
  private beam: Mesh<CylinderGeometry, MeshBasicMaterial>;
  private spot: Spot | null = null;
  private c: City | null = null;
  private pos = new Vector3();
  private up = new Vector3();
  private side = new Vector3();
  private v = new Vector3();
  private size = 1;
  private near = 0;
  private builds = -1;
  private t = -1; // segundos de huida; −1 = quieto
  private mode: keyof typeof FLEE = 'funde';
  private d0 = 0;
  private km = '';

  constructor(
    scene: Scene,
    private cities: Cities,
    /** Marcador HTML (flecha + distancia); su padre es la caja de la que no sale (CSS). */
    private mark: HTMLElement,
    private reduced: boolean,
    private onFound: () => void,
  ) {
    this.sprite = new Sprite(
      new SpriteMaterial({ map: pictogram(), transparent: true, depthWrite: false }),
    );
    this.sprite.center.set(0.5, 0); // los pies en el punto
    const geo = new CylinderGeometry(1, 1, 1, 8, 1, true).translate(0, 0.5, 0);
    // de ámbar abajo a negro arriba: con mezcla aditiva el haz se desvanece hacia el cielo
    const p = geo.getAttribute('position');
    const col: number[] = [];
    for (let n = 0; n < p.count; n++) {
      const k = 1 - p.getY(n);
      col.push(k, 0.82 * k, 0.4 * k);
    }
    geo.setAttribute('color', new Float32BufferAttribute(col, 3));
    this.beam = new Mesh(
      geo,
      new MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      }),
    );
    this.beam.renderOrder = 4;
    this.sprite.renderOrder = 5;
    this.sprite.visible = this.beam.visible = false;
    scene.add(this.beam, this.sprite);
  }

  /** Coloca uno cerca de donde mira la cámara; null si ahora no hay lotes a la vista o no hay sitio. */
  spawn(rnd: () => number): Where | null {
    const a = this.cities.at;
    const spot = a && a.nb >= 0 ? pickSpot(a.c, Math.floor(a.u), Math.floor(a.v), a.nb, rnd) : null;
    if (!a || !spot) return null;
    this.spot = spot;
    this.c = a.c;
    this.t = -1;
    this.km = '';
    this.size = ((Math.min(a.c.bu, a.c.bv) / a.c.lots) * M) / 2;
    this.near = findRadius(a.c, spot.h);
    this.beam.scale.y = this.size * 2 * a.c.tall * 5 + 400; // más alto que cualquier torre
    this.sprite.material.depthTest = true;
    this.sprite.material.rotation = 0;
    this.settle();
    this.beam.visible = true;
    this.mark.hidden = false;
    return spot.where;
  }

  /** Se asienta donde estén ahora los edificios (cambian con el relieve y al moverse el anillo de lotes). */
  private settle() {
    const s = this.spot as Spot;
    const c = this.c as City;
    const a = this.cities.at;
    this.builds = this.cities.builds;
    this.cities.spotAt(c, s.i, s.j, s.du, s.dv, s.h || this.size * 0.1, this.pos);
    this.up.copy(this.pos).normalize();
    this.beam.position.copy(this.pos);
    this.beam.quaternion.setFromUnitVectors(Y, this.up);
    // fuera del anillo de lotes la azotea es otro volumen: se oculta la silueta y queda el haz
    this.sprite.visible =
      !s.h || (a?.c === c && Math.max(Math.abs(s.i - a.ci), Math.abs(s.j - a.cj)) <= a.nb);
  }

  /** Fin: huida si lo encontraron ('vuela' desde la azotea, 'corre' en el suelo) o fundido. */
  end(found: boolean, camera: PerspectiveCamera) {
    if (!this.spot || this.t >= 0) return;
    this.mode = this.reduced || !found ? 'funde' : this.spot.h ? 'vuela' : 'corre';
    this.t = 0;
    this.d0 = camera.position.distanceTo(this.pos);
    // hacia la derecha de la pantalla: la huida se ve a cualquier zoom y se aleja del panel
    this.side.crossVectors(this.up, this.v.copy(camera.position).sub(this.pos)).normalize();
    this.sprite.material.depthTest = false; // se ve aunque haya torres delante
    this.sprite.visible = true;
    this.mark.hidden = true;
  }

  /** Vista para «Llévame cerca»: primero a 1,5 veces la distancia de hallazgo (acerca sin resolver);
   *  si ya se está por ahí, entra: quien no puede volar entre torres (teclado) también lo encuentra. */
  approach(heading: number, camera: PerspectiveCamera) {
    const u = this.up;
    const k = camera.position.distanceTo(this.pos) > this.near * 1.6 ? 1.5 : 0.8;
    return approachView(
      Math.asin(u.z) / DEG,
      Math.atan2(u.y, u.x) / DEG,
      this.pos.length() - R,
      this.near * k,
      heading,
    );
  }

  update(camera: PerspectiveCamera, dt: number, canvas: HTMLCanvasElement) {
    if (!this.spot) return;
    if (this.builds !== this.cities.builds && this.t < 0) this.settle();
    const dist = camera.position.distanceTo(this.pos);
    const size = Math.max(this.size, dist * 0.07); // nunca menos de ~7 % del alto de pantalla
    const sp = this.sprite;
    sp.position.copy(this.pos);
    let o = 1;
    if (this.t >= 0) {
      this.t += dt;
      const t = Math.min(this.t / FLEE[this.mode], 1);
      const d = this.d0;
      if (this.mode === 'vuela') {
        sp.position
          .addScaledVector(this.up, 0.45 * d * t * t)
          .addScaledVector(this.side, 0.3 * d * t);
        sp.material.rotation = -0.6 * t;
      } else if (this.mode === 'corre')
        sp.position
          .addScaledVector(this.side, 0.7 * d * t * t)
          .addScaledVector(this.up, 0.06 * size * Math.abs(Math.sin(t * 20)));
      o = this.mode === 'funde' ? 1 - t : 1 - clamp(t * 2 - 1, 0, 1) ** 2;
      if (t >= 1) {
        this.spot = null;
        sp.visible = this.beam.visible = false;
        return;
      }
    }
    sp.scale.set(size / 2, size, 1);
    sp.material.opacity = o;
    const r = Math.max(this.size * 0.25, dist * 0.004);
    this.beam.scale.x = this.beam.scale.z = r;
    this.beam.material.opacity =
      o * (this.reduced ? 0.5 : 0.45 + 0.12 * Math.sin(performance.now() / 250));
    if (this.t >= 0) return;
    // marcador: sobre la cabeza si se ve; si no, pegado al borde de la caja en su dirección
    const v = this.v
      .copy(this.pos)
      .addScaledVector(this.up, size * 1.2)
      .project(camera);
    if (isFound(dist, v.x, v.y, v.z, this.near)) {
      this.end(true, camera);
      this.onFound();
      return;
    }
    if (v.z > 1) v.multiplyScalar(-2 / Math.max(Math.abs(v.x), Math.abs(v.y), 1e-6)); // detrás: al borde contrario
    const box = this.mark.parentElement as HTMLElement;
    const px = ((v.x + 1) / 2) * canvas.clientWidth - box.offsetLeft;
    const py = ((1 - v.y) / 2) * canvas.clientHeight - box.offsetTop;
    const x = clamp(px, 0, box.clientWidth);
    const y = clamp(py, 0, box.clientHeight);
    const off = x !== px || y !== py;
    this.mark.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    this.mark.style.setProperty('--a', off ? `${Math.atan2(py - y, px - x)}rad` : '1.5708rad');
    const km = (dist / 1000).toFixed(1).replace('.', ',');
    if (km !== this.km) {
      this.km = km;
      (this.mark.firstElementChild as HTMLElement).textContent = `${km} km`;
    }
  }
}
