// SPDX-License-Identifier: AGPL-3.0-or-later
// Etiquetas HTML de dominio y de lugar (F04); las de lugar solo por debajo de 400 km (2500 km las ciudades). Son decorativas: el acceso por teclado está en el buscador y las páginas.
import type { Ellipsoid } from '3d-tiles-renderer';
import { type PerspectiveCamera, Vector3 } from 'three';
import type { DomainInfo, PlaceInfo } from '../Globe';

const DEG = Math.PI / 180;

export class Labels {
  private items: {
    d: Pick<DomainInfo, 'slug' | 'lat' | 'lon' | 'importance' | 'layer'>;
    el: HTMLButtonElement;
    p: Vector3;
    n: Vector3;
    place?: true;
    /** Altitud máxima a la que se ve la etiqueta de un lugar. */
    maxAlt?: number;
  }[] = [];
  private visible = true;
  private selected: string | null = null;
  private tmp = new Vector3();

  constructor(
    private root: HTMLElement,
    domains: DomainInfo[],
    onPick: (slug: string) => void,
    places: PlaceInfo[] = [],
    onPickPlace: (slug: string) => void = () => {},
  ) {
    for (const d of domains) {
      if (d.layer === 'orbita') continue;
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `globe-label imp-${d.importance}`;
      el.textContent = d.name;
      el.tabIndex = -1;
      el.style.setProperty('--c', d.color);
      el.addEventListener('click', () => onPick(d.slug));
      root.append(el);
      this.items.push({ d, el, p: new Vector3(), n: new Vector3() });
    }
    for (const p of places) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'globe-label place';
      el.textContent = p.name;
      el.tabIndex = -1;
      el.style.setProperty('--c', domains.find((d) => d.slug === p.domain)?.color ?? '#fff');
      el.addEventListener('click', () => onPickPlace(p.slug));
      root.append(el);
      const d = { slug: p.slug, lat: p.lat, lon: p.lon, importance: 0, layer: 'lugar' };
      const maxAlt = p.kind === 'ciudad' ? 2_500_000 : 400_000;
      this.items.push({ d, el, p: new Vector3(), n: new Vector3(), place: true, maxAlt });
    }
  }

  private placed = false;
  select(slug: string | null) {
    this.selected = slug;
  }

  setVisible(v: boolean) {
    this.visible = v;
    this.root.hidden = !v;
  }

  update(camera: PerspectiveCamera, e: Ellipsoid, alt: number, canvas: HTMLCanvasElement) {
    if (!this.visible) return;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!this.placed) {
      for (const it of this.items) {
        const height = it.place ? 4_000 : it.d.layer === 'cielo' ? 60_000 : 25_000;
        e.getCartographicToPosition(it.d.lat * DEG, it.d.lon * DEG, height, it.p);
        e.getCartographicToNormal(it.d.lat * DEG, it.d.lon * DEG, it.n);
      }
      this.placed = true;
    }
    // A más altitud, solo los dominios más importantes (5 = máxima).
    const minImp = alt > 1.2e7 ? 4 : alt > 5e6 ? 3 : alt > 1.5e6 ? 2 : 1;
    for (const it of this.items) {
      const toCam = this.tmp.copy(camera.position).sub(it.p);
      const facing = toCam.normalize().dot(it.n);
      const sel = it.d.slug === this.selected;
      const show = it.place
        ? facing > 0.08 && alt < (it.maxAlt ?? 0)
        : (facing > 0.08 && it.d.importance >= minImp) || (sel && facing > 0);
      if (!show) {
        it.el.style.visibility = 'hidden';
        continue;
      }
      this.tmp.copy(it.p).project(camera);
      if (this.tmp.z > 1) {
        it.el.style.visibility = 'hidden';
        continue;
      }
      const x = ((this.tmp.x + 1) / 2) * w;
      const y = ((1 - this.tmp.y) / 2) * h;
      it.el.style.visibility = 'visible';
      it.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
      it.el.classList.toggle('sel', sel);
    }
  }

  dispose() {
    for (const it of this.items) it.el.remove();
  }
}
