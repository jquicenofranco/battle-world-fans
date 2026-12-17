// SPDX-License-Identifier: AGPL-3.0-or-later
// Fronteras de dominio (F04) y picking por punto-en-polígono.
import type { Ellipsoid } from '3d-tiles-renderer';
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  LineBasicMaterial,
  LineSegments,
  type Scene,
  Vector3,
} from 'three';
import type { DomainInfo } from '../Globe';

type Ring = [number, number][];
export interface DomainFeature {
  properties: { slug: string };
  geometry:
    | { type: 'Polygon'; coordinates: Ring[] }
    | { type: 'MultiPolygon'; coordinates: Ring[][] };
}

const DEG = Math.PI / 180;
const polys = (f: DomainFeature): Ring[][] =>
  f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;

function inRing(ring: Ring, x: number, y: number) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i] as [number, number];
    const [xj, yj] = ring[j] as [number, number];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Slug del dominio que contiene (lon, lat), o null en el océano. */
export function findDomain(features: DomainFeature[], lon: number, lat: number): string | null {
  for (const f of features) {
    for (const p of polys(f)) {
      const [outer, ...holes] = p;
      if (outer && inRing(outer, lon, lat) && !holes.some((h) => inRing(h, lon, lat))) {
        return f.properties.slug;
      }
    }
  }
  return null;
}

/** bbox [oeste, sur, este, norte] de un dominio (CAM-026). */
export function bboxOf(features: DomainFeature[], slug: string) {
  const f = features.find((x) => x.properties.slug === slug);
  if (!f) return null;
  const b: [number, number, number, number] = [180, 90, -180, -90];
  for (const p of polys(f))
    for (const [x, y] of p[0] ?? []) {
      b[0] = Math.min(b[0], x);
      b[1] = Math.min(b[1], y);
      b[2] = Math.max(b[2], x);
      b[3] = Math.max(b[3], y);
    }
  return b;
}

export class Borders {
  private lines: LineSegments;
  private mat: LineBasicMaterial;
  private colors: Float32BufferAttribute;
  private slugs: string[] = [];
  private base: Color[] = [];
  private visible = true;

  constructor(scene: Scene, features: DomainFeature[], domains: DomainInfo[], e: Ellipsoid) {
    const pos: number[] = [];
    const col: number[] = [];
    const v = new Vector3();
    for (const f of features) {
      const d = domains.find((x) => x.slug === f.properties.slug);
      const c = new Color(d?.color ?? '#ffffff');
      for (const p of polys(f))
        for (const ring of p)
          for (let i = 0; i < ring.length - 1; i++) {
            for (const [lon, lat] of [ring[i], ring[i + 1]] as [number, number][]) {
              e.getCartographicToPosition(lat * DEG, lon * DEG, 22_000, v);
              pos.push(v.x, v.y, v.z);
              col.push(c.r, c.g, c.b);
              this.slugs.push(f.properties.slug);
              this.base.push(c);
            }
          }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    this.colors = new Float32BufferAttribute(col, 3);
    g.setAttribute('color', this.colors);
    this.mat = new LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
    this.lines = new LineSegments(g, this.mat);
    this.lines.name = 'fronteras';
    scene.add(this.lines);
  }

  select(slug: string | null) {
    for (let i = 0; i < this.slugs.length; i++) {
      const c = this.base[i] as Color;
      const k = slug === null ? 1 : this.slugs[i] === slug ? 1.6 : 0.45;
      this.colors.setXYZ(i, c.r * k, c.g * k, c.b * k);
    }
    this.colors.needsUpdate = true;
  }

  setVisible(v: boolean) {
    this.visible = v;
  }

  update(alt: number) {
    // Desde órbita se ven; al bajar a nivel de ciudad se desvanecen (flotarían sobre el relieve).
    this.mat.opacity = Math.min(1, Math.max(0, (alt - 150_000) / 600_000)) * 0.9;
    this.lines.visible = this.visible && this.mat.opacity > 0.01;
  }
}
