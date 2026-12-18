// SPDX-License-Identifier: AGPL-3.0-or-later

// F06: los 7 hitos 3D (MUN-030), modelados por código con primitivas (diseño original).
// Cada hito carga al acercarse su malla glTF (Higgsfield, H1) y la procedural queda de respaldo y para
// el impostor lejano. El tramo del Escudo es solo procedural: 24° de muro no caben en una malla.
import {
  AmbientLight,
  Box3,
  BoxGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  type Group as GroupT,
  IcosahedronGeometry,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  OrthographicCamera,
  Quaternion,
  type Ray,
  Raycaster,
  type Scene,
  Scene as SceneC,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector2,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { href } from '../../lib/site';
import { R } from '../camera/math';
import type { DomainInfo } from '../Globe';
import { ecef } from './life';

const KM = 1000;
const mat = (
  color: string,
  o: Partial<{ emissive: string; e: number; metal: number; rough: number }> = {},
) =>
  new MeshStandardMaterial({
    color,
    emissive: new Color(o.emissive ?? '#000000'),
    emissiveIntensity: o.e ?? 1,
    metalness: o.metal ?? 0.1,
    roughness: o.rough ?? 0.85,
  });

/** Añade una malla a `g` en (x, y, z) km. */
function put(g: GroupT, geo: Mesh['geometry'], m: Mesh['material'], x = 0, y = 0, z = 0) {
  const mesh = new Mesh(geo, m);
  mesh.position.set(x * KM, y * KM, z * KM);
  g.add(mesh);
  return mesh;
}

// ——— modelos (eje Y hacia arriba, unidades en metros) ———

function castilloYArbol() {
  const g = new Group();
  const stone = mat('#5a5f66');
  const dark = mat('#2f3338');
  const green = mat('#2f5a3a', { metal: 0.4, rough: 0.5 });
  // muralla circular y torres de la muralla
  const wall = put(
    g,
    new CylinderGeometry(9 * KM, 9 * KM, 2.4 * KM, 64, 1, true),
    stone,
    0,
    0.2,
    0,
  );
  (wall.material as MeshStandardMaterial).side = DoubleSide;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    put(
      g,
      new CylinderGeometry(0.6 * KM, 0.7 * KM, 3.6 * KM, 10),
      dark,
      Math.cos(a) * 9,
      0.8,
      Math.sin(a) * 9,
    );
  }
  // torre del homenaje con techos verdes
  put(g, new BoxGeometry(5 * KM, 4 * KM, 5 * KM), stone, 0, 1, 0);
  put(g, new CylinderGeometry(1.4 * KM, 1.8 * KM, 9 * KM, 12), dark, 0, 4.5, 0);
  put(g, new ConeGeometry(1.9 * KM, 3.2 * KM, 12), green, 0, 10.6, 0);
  for (const [x, z] of [
    [2.5, 2.5],
    [-2.5, 2.5],
    [2.5, -2.5],
    [-2.5, -2.5],
  ] as const) {
    put(g, new CylinderGeometry(0.7 * KM, 0.8 * KM, 6 * KM, 10), dark, x, 2, z);
    put(g, new ConeGeometry(0.9 * KM, 1.8 * KM, 10), green, x, 5.9, z);
  }
  // árbol cósmico: tronco, ramas y copa luminosa (VID-021)
  const bark = mat('#3b2c22');
  const glowM = mat('#204060', { emissive: '#7fd6ff', e: 1.6, rough: 0.4 });
  put(g, new CylinderGeometry(0.5 * KM, 1.3 * KM, 12 * KM, 10), bark, 5.5, 5, -4);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const b = put(
      g,
      new CylinderGeometry(0.15 * KM, 0.4 * KM, 6 * KM, 6),
      bark,
      5.5 + Math.cos(a) * 2,
      12,
      -4 + Math.sin(a) * 2,
    );
    b.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9);
    put(
      g,
      new IcosahedronGeometry(1.4 * KM, 1),
      glowM,
      5.5 + Math.cos(a) * 4,
      14,
      -4 + Math.sin(a) * 4,
    );
  }
  put(g, new IcosahedronGeometry(2.6 * KM, 2), glowM, 5.5, 15.5, -4);
  return g;
}

function fortalezaDoomgard() {
  const g = new Group();
  const iron = mat('#24282c', { metal: 0.6, rough: 0.45 });
  const ice = mat('#9fb6c8');
  put(g, new CylinderGeometry(7 * KM, 9 * KM, 3 * KM, 8), ice, 0, 0.5, 0);
  put(g, new CylinderGeometry(1.6 * KM, 2.6 * KM, 14 * KM, 8), iron, 0, 8, 0);
  put(g, new ConeGeometry(1.6 * KM, 4 * KM, 8), iron, 0, 17, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const s = put(
      g,
      new ConeGeometry(0.9 * KM, 8 * KM, 6),
      iron,
      Math.cos(a) * 5.5,
      5,
      Math.sin(a) * 5.5,
    );
    s.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25);
  }
  return g;
}

function newAttilan() {
  const g = new Group();
  const rock = mat('#6b6158');
  const white = mat('#e6e2d8', { metal: 0.2, rough: 0.5 });
  const lights = mat('#203040', { emissive: '#9fe8ff', e: 2 });
  const under = put(g, new ConeGeometry(8 * KM, 9 * KM, 24), rock, 0, -4.5, 0);
  under.rotation.x = Math.PI;
  put(g, new CylinderGeometry(8.5 * KM, 8 * KM, 1 * KM, 32), white, 0, 0.5, 0);
  const rnd = (i: number) => Math.abs(Math.sin(i * 91.7)) % 1;
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4;
    const r = 1.5 + rnd(i) * 5.5;
    const h = 1.5 + rnd(i + 7) * 5;
    put(
      g,
      new CylinderGeometry(0.4 * KM, 0.6 * KM, h * KM, 8),
      white,
      Math.cos(a) * r,
      1 + h / 2,
      Math.sin(a) * r,
    );
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    put(
      g,
      new CylinderGeometry(0.9 * KM, 0.9 * KM, 0.15 * KM, 16),
      lights,
      Math.cos(a) * 7.6,
      1.1,
      Math.sin(a) * 7.6,
    );
  }
  return g;
}

function killiseum() {
  const g = new Group();
  const concrete = mat('#8d8a85');
  const track = mat('#2b2b2e');
  const neon = mat('#200010', { emissive: '#ff3df0', e: 2 });
  // gradas: perfil torneado y escalado a óvalo
  const prof = [
    new Vector2(5.5 * KM, -0.5 * KM),
    new Vector2(9 * KM, -0.5 * KM),
    new Vector2(9 * KM, 3.2 * KM),
    new Vector2(8.6 * KM, 3.2 * KM),
    new Vector2(5.8 * KM, 0.6 * KM),
  ];
  const stands = put(g, new LatheGeometry(prof, 64), concrete);
  stands.scale.set(1.5, 1, 1);
  const tr = put(g, new TorusGeometry(4.6 * KM, 0.5 * KM, 6, 64), track, 0, 0.1, 0);
  tr.rotation.x = Math.PI / 2;
  tr.scale.set(1.5, 1, 0.12);
  const ring = put(g, new TorusGeometry(9 * KM, 0.12 * KM, 4, 96), neon, 0, 3.25, 0);
  ring.rotation.x = Math.PI / 2;
  ring.scale.set(1.5, 1, 1);
  return g;
}

function islaWeirdworld() {
  const g = new Group();
  const rock = mat('#5d5146');
  const jungle = mat('#2e6b34');
  const water = mat('#bfe7ff', { emissive: '#7fc8ff', e: 0.6, rough: 0.2 });
  const under = put(g, new ConeGeometry(10 * KM, 13 * KM, 18, 3), rock, 0, -6.5, 0);
  under.rotation.x = Math.PI;
  put(g, new CylinderGeometry(10.2 * KM, 10 * KM, 1.2 * KM, 18), jungle, 0, 0.6, 0);
  put(g, new ConeGeometry(4 * KM, 5 * KM, 9), jungle, -2, 3.5, 1);
  // cascadas que caen del borde (VID-027)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4;
    const w = put(
      g,
      new BoxGeometry(0.9 * KM, 16 * KM, 0.05 * KM),
      water,
      Math.cos(a) * 9.6,
      -8,
      Math.sin(a) * 9.6,
    );
    w.rotation.y = -a + Math.PI / 2;
    (w.material as MeshStandardMaterial).transparent = true;
    (w.material as MeshStandardMaterial).opacity = 0.55;
  }
  return g;
}

function piramides() {
  const g = new Group();
  const sand = mat('#d2b178');
  const gold = mat('#806020', { emissive: '#ffcf4a', e: 1.4, metal: 0.8, rough: 0.3 });
  for (const [x, z, h] of [
    [0, 0, 7],
    [-9, 5, 5],
    [7, 8, 4],
  ] as const) {
    const p = put(g, new ConeGeometry(h * 0.95 * KM, h * KM, 4), sand, x, h / 2 - 0.3, z);
    p.rotation.y = Math.PI / 4;
    const cap = put(
      g,
      new ConeGeometry(h * 0.1 * KM, h * 0.105 * KM, 4),
      gold,
      x,
      h - 0.3 - h * 0.05,
      z,
    );
    cap.rotation.y = Math.PI / 4;
  }
  return g;
}

/** Tramo físico del Escudo sobre la cresta del relieve: muro con torres (InstancedMesh), relativo a `c`. */
function tramoEscudo(lonMin: number, lonMax: number, c: Vector3) {
  const g = new Group();
  const seg = 0.25;
  const n = Math.round((lonMax - lonMin) / seg);
  const stone = mat('#4b4f57', { metal: 0.3, rough: 0.6 });
  const wall = new InstancedMesh(new BoxGeometry(1, 1, 1), stone, n);
  const towers = new InstancedMesh(
    new CylinderGeometry(1.4 * KM, 1.8 * KM, 9 * KM, 8),
    stone,
    n + 1,
  );
  const m = new Matrix4();
  const q = new Quaternion();
  const Y = new Vector3(0, 1, 0);
  const frame = (lon: number) => new Vector3(...ecef(-45, lon)).normalize();
  for (let i = 0; i <= n; i++) {
    const lon = lonMin + i * seg;
    const up = frame(lon);
    q.setFromUnitVectors(Y, up);
    m.compose(
      up
        .clone()
        .multiplyScalar(R + 3 * KM)
        .sub(c),
      q,
      new Vector3(1, 1, 1),
    );
    towers.setMatrixAt(i, m);
    if (i === n) break;
    const a = new Vector3(...ecef(-45, lon));
    const b = new Vector3(...ecef(-45, lon + seg));
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const upM = mid.clone().normalize();
    // orienta el bloque: X a lo largo del muro, Y hacia arriba
    const xAxis = b.clone().sub(a).normalize();
    const zAxis = xAxis.clone().cross(upM).normalize();
    const rot = new Matrix4().makeBasis(xAxis, upM, zAxis);
    q.setFromRotationMatrix(rot);
    m.compose(
      upM.multiplyScalar(R + 2 * KM).sub(c),
      q,
      new Vector3(a.distanceTo(b), 7 * KM, 2.5 * KM),
    );
    wall.setMatrixAt(i, m);
  }
  g.add(wall, towers);
  return g;
}

interface Landmark {
  slug: string;
  obj: Object3D;
  up: Vector3;
  /** Altura sobre el suelo del origen del modelo (islas y ciudades flotantes). */
  float: number;
  ground: number;
  nextGround: number;
  /** Impostor (MUN-031): sprite con una foto del modelo, creado la primera vez que hace falta. */
  sprite?: Sprite;
  /** Sin impostor: el tramo del Escudo es demasiado largo para una foto. */
  noImpostor?: boolean;
  /** Malla glTF que sustituye a la procedural al acercarse (se descarga una sola vez). */
  glb?: { url: string; width: number; loading?: boolean };
}

export class Landmarks {
  private items: Landmark[] = [];
  private ray = new Raycaster();
  private shadow: Mesh;
  private visible = true;
  private frame = 0;

  constructor(
    scene: Scene,
    domains: DomainInfo[],
    private terrain: Object3D,
    private renderer: WebGLRenderer,
  ) {
    const bySlug = new Map(domains.map((d) => [d.slug, d]));
    const add = (slug: string, obj: Object3D, float = 0, dLat = 0, dLon = 0, model?: string) => {
      const d = bySlug.get(slug);
      if (!d) return;
      // la malla glTF ocupa la mitad del ancho del modelo procedural (las mallas son más altas)
      const size = new Box3().setFromObject(obj).getSize(new Vector3());
      const glb = model
        ? {
            url: href(`/models/${model}.glb`),
            width: Math.max(size.x, size.z) * 0.5,
          }
        : undefined;
      const up = new Vector3(...ecef(d.lat + dLat, d.lon + dLon)).normalize();
      obj.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), up);
      obj.position.copy(up).multiplyScalar(R + float);
      obj.name = `hito-${slug}`;
      obj.visible = false;
      scene.add(obj);
      // LOD medio: las piezas pequeñas (< 1,5 km) se ocultan a media distancia
      obj.traverse((m) => {
        if (!(m as Mesh).isMesh) return;
        const g = (m as Mesh).geometry;
        g.computeBoundingSphere();
        const sc = Math.max(m.scale.x, m.scale.y, m.scale.z);
        if ((g.boundingSphere?.radius ?? 0) * sc < 1.5 * KM) m.userData.detail = true;
      });
      this.items.push({ slug, obj, up, float, ground: 0, nextGround: 0, ...(glb && { glb }) });
    };
    add('doomstadt', castilloYArbol(), 0, 0, 0, 'castillo');
    add('doomgard', fortalezaDoomgard(), 0, 0, 0, 'doomgard');
    add('reino-de-manhattan', newAttilan(), 14 * KM, 0, 0, 'attilan');
    add('killiseum', killiseum(), 0, 0, 0, 'killiseum');
    add('weirdworld', islaWeirdworld(), 18 * KM, 0, 0, 'weirdworld');
    add('egyptia', piramides(), 0, 0, 0, 'piramides');
    // el tramo del Escudo va en coordenadas del mundo, relativo a su centro
    const up0 = new Vector3(...ecef(-45, 0)).normalize();
    const wall = tramoEscudo(-12, 12, up0.clone().multiplyScalar(R));
    wall.name = 'hito-el-escudo';
    wall.visible = false;
    wall.position.copy(up0).multiplyScalar(R);
    scene.add(wall);
    this.items.push({
      slug: 'el-escudo',
      obj: wall,
      up: up0,
      float: 0,
      ground: 0,
      nextGround: 0,
      noImpostor: true,
    });

    // VID-027: sombra de la isla de Weirdworld sobre el mar
    this.shadow = new Mesh(
      new CircleGeometry(11 * KM, 32),
      new MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      }),
    );
    const ww = this.items.find((i) => i.slug === 'weirdworld');
    if (ww) {
      this.shadow.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), ww.up);
      this.shadow.position.copy(ww.up).multiplyScalar(R + 200);
      this.shadow.visible = false;
      scene.add(this.shadow);
    }
  }

  setVisible(v: boolean) {
    this.visible = v;
  }

  /** Centro del hito (suelo + flotación + ~media altura). */
  private center(it: Landmark) {
    return it.up.clone().multiplyScalar(R + it.ground + it.float + (it.glb?.width ?? 0) * 0.3);
  }
  /** Hito con malla al que apunta el rayo (pasa a menos de su ancho): el mejor eje para rodearlo. */
  pivot(ray: Ray) {
    const it = this.items.find(
      (i) => i.glb && i.obj.visible && ray.distanceToPoint(this.center(i)) < i.glb.width,
    );
    return it ? this.center(it) : null;
  }
  /** Hito con malla situado en (lat, lon), para encuadrarlo. */
  at(lat: number, lon: number) {
    const p = new Vector3(...ecef(lat, lon)).normalize();
    const it = this.items.find((i) => i.glb && i.up.angleTo(p) < 1e-3);
    return it?.glb
      ? { width: it.glb.width, ground: it.ground, lift: it.float + it.glb.width * 0.3 }
      : null;
  }

  /**
   * MUN-031: tres niveles por distancia. Cerca, el modelo completo; a media distancia, sin las
   * piezas pequeñas; lejos, el impostor. Asienta los modelos sobre el relieve (raycast ocasional).
   */
  update(camPos: Vector3) {
    this.frame++;
    const camAlt = camPos.length() - R;
    for (const it of this.items) {
      const dist = camPos.distanceTo(it.up.clone().multiplyScalar(R));
      const on = this.visible && camAlt < 3_000 * KM;
      const level = !on ? 3 : dist < 250 * KM ? 0 : dist < 900 * KM ? 1 : dist < 2_500 * KM ? 2 : 3;
      const model = level <= 1 || (level === 2 && !!it.noImpostor && dist < 1_800 * KM);
      it.obj.visible = model;
      if (model)
        it.obj.traverse((m) => {
          if (m.userData.detail) m.visible = level === 0;
        });
      if (it.glb && !it.glb.loading && on && dist < 600 * KM) this.loadGlb(it);
      if (level === 2 && !it.noImpostor && !it.sprite) it.sprite = this.impostor(it);
      if (it.sprite) it.sprite.visible = level === 2;
      if (it.slug === 'weirdworld') this.shadow.visible = level <= 1;
      if (level > 1 || this.frame < it.nextGround) continue;
      // reintenta cada ~1 s: el relieve se refina al acercarse
      it.nextGround = this.frame + 60;
      this.ray.set(it.up.clone().multiplyScalar(R + 60 * KM), it.up.clone().negate());
      (this.ray as unknown as { firstHitOnly: boolean }).firstHitOnly = true;
      const hit = this.ray.intersectObject(this.terrain, true)[0];
      if (!hit) continue;
      const g = hit.point.length() - R;
      it.ground = g;
      it.obj.position.copy(it.up).multiplyScalar(R + g + it.float);
      if (it.slug === 'weirdworld') this.shadow.position.copy(it.up).multiplyScalar(R + g + 150);
    }
  }

  /** Foto del modelo con cámara ortográfica (una vez por hito) para usarla de lejos. */
  /** Cambia el modelo procedural por la malla glTF; si falla, se queda el procedural. */
  private async loadGlb(it: Landmark) {
    const glb = it.glb;
    if (!glb) return;
    glb.loading = true;
    try {
      const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
        import('three/examples/jsm/loaders/GLTFLoader.js'),
        import('three/examples/jsm/libs/meshopt_decoder.module.js'),
      ]);
      const m = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(glb.url)).scene;
      const box = new Box3().setFromObject(m);
      const size = box.getSize(new Vector3());
      const k = glb.width / Math.max(size.x, size.z);
      m.scale.setScalar(k);
      m.position.set(
        (-(box.min.x + box.max.x) / 2) * k,
        -box.min.y * k,
        (-(box.min.z + box.max.z) / 2) * k,
      );
      it.obj.traverse((o) => (o as Mesh).geometry?.dispose());
      it.obj.clear();
      it.obj.add(m);
      if (it.sprite) {
        it.sprite.removeFromParent();
        it.sprite.material.map?.dispose();
        it.sprite.material.dispose();
        delete it.sprite;
      }
    } catch (e) {
      console.warn('No se pudo cargar el hito glTF', e);
    }
  }

  private impostor(it: Landmark) {
    const { obj } = it;
    const parent = obj.parent;
    const pos = obj.position.clone();
    const quat = obj.quaternion.clone();
    obj.position.set(0, 0, 0);
    obj.quaternion.identity();
    obj.visible = true;
    obj.traverse((m) => {
      if (m.userData.detail) m.visible = true;
    });
    obj.updateMatrixWorld(true);
    const box = new Box3().setFromObject(obj);
    const size = box.getSize(new Vector3());
    const c = box.getCenter(new Vector3());
    const w = Math.max(size.x, size.z) * 1.1;
    const h = size.y * 1.1 + w * 0.3;
    const cam = new OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 1, w * 10);
    cam.position.set(c.x, c.y + w * 0.35, c.z + w * 2);
    cam.lookAt(c);
    const tmp = new SceneC();
    const light = new DirectionalLight(0xfff4e0, 3);
    light.position.set(1, 1.2, 1.5);
    tmp.add(obj, light, new AmbientLight(0x8090b0, 0.8));
    const rt = new WebGLRenderTarget(256, Math.round((256 * h) / w));
    const r = this.renderer;
    const prevTarget = r.getRenderTarget();
    const prevAlpha = r.getClearAlpha();
    r.setRenderTarget(rt);
    r.setClearAlpha(0);
    r.clear();
    r.render(tmp, cam);
    r.setRenderTarget(prevTarget);
    r.setClearAlpha(prevAlpha);
    parent?.add(obj);
    obj.position.copy(pos);
    obj.quaternion.copy(quat);
    const sprite = new Sprite(
      new SpriteMaterial({ map: rt.texture, transparent: true, depthWrite: false }),
    );
    sprite.scale.set(w, h, 1);
    sprite.position.copy(it.up).multiplyScalar(R + it.ground + it.float + c.y);
    sprite.name = `impostor-${it.slug}`;
    parent?.add(sprite);
    return sprite;
  }
}
