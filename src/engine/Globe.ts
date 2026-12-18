// SPDX-License-Identifier: AGPL-3.0-or-later
// Única API pública del motor (specs/architecture.md §3). WebGL 2 (ADR 0006).
import { TilesRenderer } from '3d-tiles-renderer';
import { TilesFadePlugin, UpdateOnChangePlugin } from '3d-tiles-renderer/plugins';
import { GlobeControls } from '3d-tiles-renderer/three';
import { PMTiles } from 'pmtiles';
import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
  SMAAEffect,
  ToneMappingEffect,
  ToneMappingMode,
} from 'postprocessing';
import {
  ACESFilmicToneMapping,
  AmbientLight,
  DataTexture,
  DirectionalLight,
  Group,
  HalfFloatType,
  InstancedMesh,
  Matrix4,
  Mesh,
  NoToneMapping,
  type Object3D,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Sprite,
  SpriteMaterial,
  Timer,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { LayerId, Quality } from '../stores';
import {
  type CameraView,
  clamp,
  lookAt,
  MAX_ALT,
  MIN_ALT,
  orbitAround,
  planFlight,
  R,
  shortestDelta,
} from './camera/math';
import { Atmosphere } from './layers/atmosphere';
import { Borders, type DomainFeature, findDomain } from './layers/borders';
import { Cities } from './layers/cities';
import { Effects } from './layers/effects';
import { addGroundDetail, loadSuelos } from './layers/groundDetail';
import { Labels } from './layers/labels';
import { Landmarks } from './layers/landmarks';
import { Life } from './layers/life';
import { Ocean } from './layers/ocean';
import { Sightings } from './layers/sightings';
import { PMTerrainPlugin, pmImageryOverlay } from './pmtiles';
import { FrameGovernor } from './quality';

// Safari < 16.4 no tiene OffscreenCanvas y 3d-tiles-renderer lo usa (solo 2D) para leer el relieve.
if (typeof OffscreenCanvas === 'undefined')
  (globalThis as Record<string, unknown>).OffscreenCanvas = (w: number, h: number) =>
    Object.assign(document.createElement('canvas'), { width: w, height: h });

export type { CameraView };
export interface DomainInfo {
  slug: string;
  name: string;
  lat: number;
  lon: number;
  color: string;
  bioma: string;
  importance: number;
  layer: string;
  fx: string[];
  lifeDensity: number;
}
/** Lugar destacado (colección places) con etiqueta propia a poca altura (F04). */
export interface PlaceInfo {
  slug: string;
  name: string;
  domain: string;
  lat: number;
  lon: number;
  /** Las ciudades se rotulan desde más lejos que los hitos. */
  kind?: string;
}
export interface GlobeOptions {
  canvas: HTMLCanvasElement;
  labelsRoot: HTMLElement;
  tilesBaseUrl: string;
  domains: DomainInfo[];
  places?: PlaceInfo[];
  quality?: Quality;
  reducedMotion: boolean;
  /** Arrancar aunque no haya GPU (el usuario lo pidió con el botón). */
  allowSoftware?: boolean;
  onCamera?: (v: CameraView) => void;
  onHover?: (slug: string | null) => void;
  onPick?: (slug: string | null) => void;
  onPickPlace?: (slug: string) => void;
  onQuality?: (applied: Exclude<Quality, 'auto'>, fps: number) => void;
  /** ms por frame de la pantalla, medido antes de arrancar (ver measurePeriod). */
  framePeriod?: number;
  onFlightEnd?: (v: CameraView) => void;
  onTime?: (hour: number) => void;
  /** Marcador del avistamiento (su padre es la caja de la que no sale, definida en CSS). */
  sightMark: HTMLElement;
  onSightFound?: () => void;
}

const DEG = Math.PI / 180;
// Ellipsoid.CAMERA_FRAME (no se exporta en los tipos públicos de 0.5.5).
const CAMERA_FRAME = 1 as never;
type Stats = { downloading: number; parsing: number; queued: number };
const stats = (t: TilesRenderer) => (t as unknown as { stats: Stats }).stats;
const HEIGHT_SCALE = 3; // exageración vertical: el relieve se lee desde la órbita
const QUALITY = {
  alto: { pixelRatio: 2, errorTarget: 4 },
  medio: { pixelRatio: 1.5, errorTarget: 8 },
  bajo: { pixelRatio: 1, errorTarget: 16 },
  minimo: { pixelRatio: 0.75, errorTarget: 24 },
} as const;
/** Escalones de resolución que la calidad automática cede antes de bajar de perfil. */
const RES_STEPS = [1, 0.85, 0.7];

/** Eje de giro del mando: un punto (con su altura) o la propia cámara. */
type Pivot = { lat: number; lon: number; ground: number } | 'self';

export class Globe {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera: PerspectiveCamera;
  readonly tiles = new TilesRenderer();
  private controls: GlobeControls;
  private clock = new Timer();
  private sun = new DirectionalLight(0xfff4e0, 3.2);
  private atmosphere!: Atmosphere;
  private borders: Borders | null = null;
  private labels!: Labels;
  private life!: Life;
  private ocean!: Ocean;
  private effects!: Effects;
  private landmarks!: Landmarks;
  private cities!: Cities;
  private sightings!: Sightings;
  private terrain: PMTerrainPlugin;
  /** Sube con cada tesela cargada: las ciudades se reasientan sobre el relieve nuevo. */
  private terrainVersion = 0;
  private composer!: EffectComposer;
  private post = true;
  private features: DomainFeature[] = [];
  private flight: { cancel: (r: 'done' | 'interrupted') => void } | null = null;
  private frame = 0;
  private disposed = false;
  private lastEmit = 0;
  private quality: Exclude<Quality, 'auto'> = 'alto';
  private governor: FrameGovernor;
  private shownFps = 0;
  private resScale = 1;
  /** Techo del perfil automático: el elegido al arrancar según el equipo. */
  private topQuality: Exclude<Quality, 'auto'> = 'alto';
  private autoQuality: boolean;
  private tmpM = new Matrix4();
  private tmpV = new Vector3();
  private tmpS = new Vector3();
  private ghost: PerspectiveCamera | null = null;
  private ghostTimer = 0;
  private onResize = () => this.resize();
  private idleSince = performance.now();
  /** Hora en el meridiano 0; el sol da la vuelta en 10 min a velocidad 1 (ATM-012). */
  private hour = 10.7;
  private daySpeed = 1;
  private keyHandler?: (e: KeyboardEvent) => void;
  private lastCam = new Matrix4();
  private stillSince = 0;
  private lastRender = 0;
  private ray = new Raycaster();
  /** Hueco del lienzo (px CSS) que no tapan cabecera ni panel: ahí se centra la vista. */
  private free: { x: number; y: number; w: number; h: number } | null = null;
  /** Eje de giro mientras se encadenan pasos del mando. */
  private pivot: Pivot | null = null;
  /** Paso del mando en curso: si otra pulsación lo corta, lo que faltaba se suma al siguiente. */
  private stepLeft: { dh: number; dp: number; zoom: number; t: number } | null = null;
  /** Hito que la cámara sigue encuadrando (se asienta al refinarse el relieve) hasta que el usuario toca algo. */
  private focus: { lat: number; lon: number } | null = null;
  private touch = () => {
    this.idleSince = performance.now();
    this.pivot = this.focus = null;
  };

  private constructor(
    private opts: GlobeOptions,
    context: WebGL2RenderingContext,
  ) {
    const { canvas } = opts;
    this.renderer = new WebGLRenderer({
      canvas,
      context, // el mismo contexto de la prueba de GPU: crear otro costaba ~450 ms
      antialias: true,
      logarithmicDepthBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.info.autoReset = false; // se reinicia a mano antes de cada dibujado (ver loop)
    this.renderer.toneMapping = ACESFilmicToneMapping; // AgX desaturaba demasiado el placeholder
    this.renderer.toneMappingExposure = 1.1;
    this.camera = new PerspectiveCamera(50, 1, 1, 1e9);
    this.autoQuality = (opts.quality ?? 'auto') === 'auto';
    this.governor = new FrameGovernor(opts.framePeriod);
    this.quality = opts.quality && opts.quality !== 'auto' ? opts.quality : 'alto';

    const base = opts.tilesBaseUrl.replace(/\/$/, '');
    const terrain = new PMTiles(`${base}/world/terrain.pmtiles`);
    const imagery = new PMTiles(`${base}/world/imagery.pmtiles`);
    const detail = new PMTiles(`${base}/world/imagery-detail.pmtiles`);
    this.terrain = new PMTerrainPlugin(terrain, {
      maxZoom: 6,
      heightScale: HEIGHT_SCALE,
      overlay: pmImageryOverlay([detail, imagery], 15, 7),
      applyOverlayTexture: true,
    });
    this.tiles.registerPlugin(this.terrain as never);
    this.tiles.registerPlugin(new TilesFadePlugin());
    this.tiles.registerPlugin(new UpdateOnChangePlugin());
    this.tiles.ellipsoid.radius.set(R, R, R);
    this.tiles.errorTarget = QUALITY[this.quality].errorTarget;
    // Con 1 trabajo, afinar una vista tardaba ~5 s (cada tesela espera a su descarga); con 6, ~0,6 s
    // y sin frames lentos (medido en la página publicada).
    this.tiles.parseQueue.maxJobs = 6;
    this.tiles.processNodeQueue.maxJobs = 8;
    // El mínimo debe ir por debajo del máximo: con el de fábrica (0,3 GiB) el caché se llenaba
    // sin poder vaciarse y el relieve dejaba de cargar detalle tras unos minutos de exploración.
    // En táctiles, menos: la memoria de GPU de un móvil es la que más aprieta (estimado, NFR-008).
    const mobile = matchMedia('(pointer: coarse)').matches;
    this.tiles.lruCache.minBytesSize = (mobile ? 0.1 : 0.15) * 2 ** 30;
    this.tiles.lruCache.maxBytesSize = (mobile ? 0.16 : 0.25) * 2 ** 30;
    this.scene.add(this.tiles.group);
    // MUN-011: detalle de suelo procedural al acercarse
    this.tiles.addEventListener('load-model', (e) => {
      this.terrainVersion++;
      addGroundDetail((e as unknown as { scene: Object3D }).scene);
    });
    this.tiles.setCamera(this.camera);

    // Solo el relieve: si los controles ven toda la escena, lanzan rayos contra fronteras y partículas cada frame.
    this.controls = new GlobeControls(this.tiles.group, this.camera, canvas);
    this.controls.setEllipsoid(this.tiles.ellipsoid, this.tiles.group);
    this.controls.enableDamping = true;
    this.controls.minAltitude = 0;
    this.controls.minDistance = MIN_ALT;
    this.controls.maxDistance = MAX_ALT + R;
    // cualquier gesto interrumpe un vuelo (CAM-025)
    this.controls.addEventListener('start', () => {
      this.touch();
      this.stepLeft = null; // un gesto descarta lo que faltaba del mando
      this.flight?.cancel('interrupted');
    });
    for (const ev of ['pointerdown', 'wheel', 'keydown'] as const)
      canvas.addEventListener(ev, this.touch);
    // El pellizco de la librería es lento en pantalla (abrir de 80 a 240 px daba ×1,4).
    canvas.addEventListener('pointerdown', (e) => {
      this.controls.zoomSpeed = e.pointerType === 'touch' ? 2.5 : 1;
    });

    this.daySpeed = opts.reducedMotion ? 0 : 1;
    this.placeSun();
    this.scene.add(this.sun, new AmbientLight(0x8090b0, 0.35));
  }

  /** Capas en tareas separadas: la página sigue respondiendo mientras arranca el globo (NFR-001). */
  private async build() {
    const opts = this.opts;
    const base = opts.tilesBaseUrl.replace(/\/$/, '');
    const pause = () => new Promise<void>((r) => setTimeout(r, 0));
    this.atmosphere = new Atmosphere(this.scene, this.sun);
    await pause();
    this.ocean = new Ocean(this.scene, this.sun);
    await pause();
    this.labels = new Labels(
      opts.labelsRoot,
      opts.domains,
      (slug) => opts.onPick?.(slug),
      opts.places,
      (slug) => opts.onPickPlace?.(slug),
    );
    this.life = new Life(this.scene, opts.domains, this.sun);
    await pause();
    this.effects = new Effects(this.scene, opts.domains, this.sun);
    await pause();
    this.landmarks = new Landmarks(this.scene, opts.domains, this.tiles.group, this.renderer);
    this.cities = new Cities(this.scene, (lat, lon) => this.elevation(lat, lon));
    this.sightings = new Sightings(
      this.scene,
      this.cities,
      opts.sightMark,
      opts.reducedMotion,
      () => opts.onSightFound?.(),
    );
    await pause();
    // ATM-030: bloom solo en lo muy brillante (emisivos) + SMAA, tone mapping al final de la cadena.
    this.composer = new EffectComposer(this.renderer, { frameBufferType: HalfFloatType });
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(
      new EffectPass(
        this.camera,
        new BloomEffect({
          luminanceThreshold: 1.4,
          luminanceSmoothing: 0.3,
          intensity: 1,
          mipmapBlur: true,
          radius: 0.7,
        }),
        new SMAAEffect(),
        new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
      ),
    );
    this.loadBorders(`${base}/world/domains.geojson`);
    this.bindPointer(opts.canvas);
    addEventListener('resize', this.onResize);
    this.resize();
  }

  static async init(opts: GlobeOptions): Promise<Globe> {
    // Mismos atributos que usaría WebGLRenderer, para entregarle este contexto.
    const gl = opts.canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('unsupported');
    // Sin GPU (SwiftShader, llvmpipe) el globo bloquea la página: mejor el atlas sin 3D (NFR-005).
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    const software = /swiftshader|llvmpipe|software/i.test(name);
    if (software && !opts.allowSoftware) throw new Error('software');
    // Perfil inicial: sin GPU, el mínimo; en táctiles (móviles), medio; si no, alto. Luego se ajusta por FPS.
    const coarse = matchMedia('(pointer: coarse)').matches;
    const g = new Globe(opts, gl);
    await g.build();
    if (g.disposed) return g;
    const q = opts.quality ?? 'auto';
    g.topQuality = q !== 'auto' ? q : software ? 'minimo' : coarse ? 'medio' : 'alto';
    g.applyQuality(g.topQuality);
    g.jumpTo({ lat: 8, lon: 0, alt: 1.5e7, heading: 0, pitch: 0 });
    // Compila los shaders en paralelo (KHR_parallel_shader_compile) en vez de en el primer frame.
    await g.renderer.compileAsync(g.scene, g.camera);
    // Lo oculto (hitos, impostores) se compila después, sin bloquear el arranque.
    setTimeout(() => g.precompileHidden(), 2500);
    // primer frame en su propia tarea
    if (!g.disposed) g.frame = requestAnimationFrame(g.loop);
    return g;
  }

  /** Compila los shaders de lo que aún no se ve (hitos, cúpula, impostores) en una escena aparte. */
  private async precompileHidden() {
    if (this.disposed) return;
    const tmp = new Group();
    const seen = new Set<unknown>();
    this.scene.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh || seen.has(m.material)) return;
      seen.add(m.material);
      const copy = (o as InstancedMesh).isInstancedMesh
        ? new InstancedMesh(m.geometry, m.material, 1)
        : new Mesh(m.geometry, m.material);
      tmp.add(copy);
    });
    tmp.add(new Sprite(new SpriteMaterial({ map: new DataTexture(new Uint8Array(4), 1, 1) })));
    await this.renderer.compileAsync(tmp, this.camera, this.scene);
  }

  private async loadBorders(url: string) {
    const res = await fetch(url);
    const gj = (await res.json()) as { features: DomainFeature[] };
    if (this.disposed) return;
    this.features = gj.features;
    this.borders = new Borders(this.scene, gj.features, this.opts.domains, this.tiles.ellipsoid);
  }

  // ——— cámara ———
  private setView(v: CameraView, cam = this.camera) {
    const e = this.tiles.ellipsoid;
    e.getObjectFrame(
      v.lat * DEG,
      v.lon * DEG,
      clamp(v.alt, MIN_ALT, MAX_ALT),
      v.heading * DEG, // acimut de brújula, como el rumbo
      (v.pitch - 90) * DEG,
      0,
      this.tmpM,
      CAMERA_FRAME,
    );
    this.tmpM.decompose(cam.position, cam.quaternion, this.tmpS);
    cam.updateMatrixWorld();
  }

  getView(): CameraView {
    const c = this.tiles.ellipsoid.getCartographicFromObjectFrame(
      this.camera.matrixWorld,
      {},
      CAMERA_FRAME,
    );
    return {
      lat: c.lat / DEG,
      lon: c.lon / DEG,
      alt: c.height,
      heading: (((c.azimuth / DEG) % 360) + 360) % 360 || 0,
      pitch: clamp(c.elevation / DEG + 90, 0, 85),
    };
  }

  /** Detiene gestos e inercia de los controles (antes y después de vuelos y saltos). */
  private stopControls() {
    const c = this.controls as unknown as {
      resetState(): void;
      dragInertia: Vector3;
      rotationInertia: Vector2;
      zoomDelta: number;
    };
    c.resetState();
    c.dragInertia.set(0, 0, 0);
    c.rotationInertia.set(0, 0);
    c.zoomDelta = 0;
  }

  /**
   * Tras un vuelo o salto, el «arriba» de los controles sigue siendo el del punto de partida y su
   * rayo contra el relieve sale torcido: subía la cámara decenas de km al llegar. Lo recalcula aquí.
   */
  private syncControlsFrame() {
    const c = this.controls as unknown as {
      getUpDirection(p: Vector3, out: Vector3): void;
      _setFrame(up: Vector3): void;
    };
    const up = new Vector3();
    c.getUpDirection(this.camera.position, up);
    c._setFrame(up);
  }

  /** Ciudad cuyos edificios se ven ahora lote a lote (null si ninguna o si hay un vuelo en curso). */
  cityInView() {
    const a = this.cities.at;
    return !this.flight && a && a.nb >= 0 ? a.c.slug : null;
  }
  /** Avistamientos: coloca la silueta cerca de donde mira la cámara (dónde quedó, o null si no hay sitio). */
  sightSpawn() {
    return this.sightings.spawn(Math.random);
  }
  sightEnd(found = false) {
    this.sightings.end(found, this.camera);
  }
  /** Vista para «Llévame cerca». */
  sightView() {
    return this.sightings.approach(this.getView().heading, this.camera);
  }

  /** Marca actividad del usuario (reinicia el temporizador del modo órbita). */
  poke() {
    this.touch();
  }

  jumpTo(view: CameraView) {
    this.flight?.cancel('interrupted');
    this.pivot = this.focus = this.stepLeft = null;
    this.stopControls();
    this.setView(view);
    this.syncControlsFrame();
  }

  /** El panel y la cabecera tapan parte del lienzo: la vista se centra en lo que queda libre. */
  setFree(x: number, y: number, w: number, h: number) {
    this.free = { x, y, w, h };
    this.resize();
  }

  /** Altura del relieve (lat y lon en radianes); null si esa tesela aún no ha cargado. */
  private elevation(lat: number, lon: number) {
    // sampleCartographicElevation existe en 0.5.5 pero no en sus tipos públicos
    const t = this.terrain as unknown as {
      sampleCartographicElevation(lat: number, lon: number): number | null;
    };
    return t.sampleCartographicElevation(lat, lon);
  }

  /** Centro del hito con malla de (lat, lon): ancho y altura sobre la esfera; null si ahí no hay. */
  private centerOf(lat: number, lon: number) {
    const m = this.landmarks.at(lat, lon);
    // mientras el hito no se ha asentado (ground 0), vale la altura del relieve ya descargado
    const ground = m && (m.ground || (this.elevation(lat * DEG, lon * DEG) ?? 0));
    return m && { width: m.width, ground: (ground as number) + m.lift };
  }

  /** Vista de frente del hito de (lat, lon) llenando el hueco libre; null si ahí no hay hito con malla. */
  private frameOf(lat: number, lon: number): CameraView | null {
    const m = this.centerOf(lat, lon);
    if (!m) return null;
    const c = this.opts.canvas;
    const f = this.free ?? { w: c.clientWidth, h: c.clientHeight };
    const px = c.clientHeight / 2 / Math.tan((this.camera.fov * DEG) / 2); // píxeles por radián
    return lookAt({ lat, lon }, (1.9 * m.width * px) / Math.min(f.w, f.h), 0, 68, m.ground);
  }

  /** Vuela a ver de frente el hito de (lat, lon); false si ahí no hay hito con malla. */
  flyToPlace(lat: number, lon: number) {
    const v = this.frameOf(lat, lon);
    if (!v) return false;
    void this.flyTo(v).then((r) => {
      if (r === 'done') this.focus = { lat, lon };
    });
    return true;
  }

  /**
   * Eje para girar: el hito o el relieve que se mira, si está cerca. Lejos (vista de horizonte) o
   * si el centro es cielo, 'self': la cámara gira sobre sí misma, como quien mueve la cabeza. Girar
   * alrededor de un punto a decenas de km desplazaba la cámara kilómetros por paso, y con relieve
   * más alto que la cámara la cuenta daba una distancia negativa y la dejaba mirando al suelo.
   */
  private findPivot(): Pivot {
    const cam = this.camera.position;
    this.ray.set(cam, this.camera.getWorldDirection(new Vector3()));
    (this.ray as unknown as { firstHitOnly: boolean }).firstHitOnly = true;
    const v = this.getView();
    const under = this.elevation(v.lat * DEG, v.lon * DEG) ?? 0;
    const near = Math.max(3000, 4 * (v.alt - under));
    const at = (p: Vector3) => {
      const c = this.tiles.ellipsoid.getPositionToCartographic(p, {}) as {
        lat: number;
        lon: number;
        height: number;
      };
      return { lat: c.lat / DEG, lon: c.lon / DEG, ground: c.height };
    };
    const lm = this.landmarks.pivot(this.ray.ray);
    if (lm && lm.distanceTo(cam) < near) return at(lm);
    const hit = this.ray.intersectObject(this.tiles.group, true)[0];
    return hit && hit.distance < near ? at(hit.point) : 'self';
  }

  /** Mando y teclas: gira (°), inclina (°) y acerca (factor) alrededor de lo que se mira, en `ms`. */
  orbitBy(dh: number, dp: number, zoom = 1, ms = 250): Promise<'done' | 'interrupted'> {
    // recién llegado a un hito, el eje es ese hito (aunque aún no se haya asentado sobre el relieve)
    const f = this.focus;
    const p =
      this.pivot ??
      (f && { ...f, ground: this.centerOf(f.lat, f.lon)?.ground ?? 0 }) ??
      this.findPivot();
    const left = this.stepLeft; // pulsaciones rápidas: no se pierde el giro que faltaba
    if (left) {
      dh += left.dh * (1 - left.t);
      dp += left.dp * (1 - left.t);
      zoom *= left.zoom ** (1 - left.t);
    }
    this.flight?.cancel('interrupted');
    const me = { dh, dp, zoom, t: 0 };
    this.stepLeft = me;
    this.stopControls();
    this.idleSince = performance.now();
    this.focus = null;
    this.pivot = p;
    const from = this.getView();
    const arc = (t: number): CameraView =>
      p === 'self'
        ? {
            ...from,
            alt: clamp(from.alt * zoom ** t, MIN_ALT, MAX_ALT),
            heading: from.heading + dh * t,
            pitch: clamp(from.pitch + dp * t, 0, 85),
          }
        : orbitAround(from, p, p.ground, dh * t, dp * t, zoom ** t);
    // Un hito que no está justo en el centro: la cámara no se mueve de sitio al empezar, y la
    // orientación se va ajustando hacia él durante el paso en lugar de saltar.
    const a0 = arc(0);
    const dH = shortestDelta(from.heading, a0.heading);
    const dP = from.pitch - a0.pitch;
    const view = (t: number) => {
      const v = arc(t);
      return { ...v, heading: v.heading + dH * (1 - t), pitch: v.pitch + dP * (1 - t) };
    };
    return new Promise((resolve) => {
      if (this.opts.reducedMotion) {
        // sin animación: salto, y la pausa marca el ritmo al mantener pulsado
        this.setView(view(1));
        this.syncControlsFrame();
        me.t = 1;
        return void setTimeout(() => resolve('done'), ms);
      }
      const start = performance.now();
      let raf = 0;
      const finish = (r: 'done' | 'interrupted') => {
        cancelAnimationFrame(raf);
        this.flight = null;
        if (r === 'done') {
          this.syncControlsFrame();
          if (this.stepLeft === me) this.stepLeft = null;
        }
        resolve(r);
      };
      const step = () => {
        const t = Math.min((performance.now() - start) / ms, 1); // lineal: los pasos encadenan sin tirones
        me.t = t;
        this.setView(view(t));
        if (t >= 1) return finish('done');
        raf = requestAnimationFrame(step);
      };
      this.flight = { cancel: finish };
      raf = requestAnimationFrame(step);
    });
  }

  flyTo(to: CameraView, o: { duration?: number } = {}): Promise<'done' | 'interrupted'> {
    this.flight?.cancel('interrupted');
    this.pivot = this.focus = this.stepLeft = null;
    if (this.opts.reducedMotion) {
      // CAM-027: fundido de 400 ms en lugar de vuelo
      const c = this.opts.canvas;
      c.style.transition = 'opacity 200ms';
      c.style.opacity = '0';
      return new Promise((res) =>
        setTimeout(() => {
          this.jumpTo(to);
          c.style.opacity = '1';
          this.opts.onFlightEnd?.(to);
          res('done');
        }, 200),
      );
    }
    const from = this.getView();
    const plan = planFlight(from, to, this.camera.fov);
    const duration = o.duration ?? plan.duration;
    if (duration > 600) this.preload(to); // los pasos de teclado (350 ms) no la necesitan
    return new Promise((resolve) => {
      const start = performance.now();
      let slow = 0;
      let raf = 0;
      const step = () => {
        let t = (performance.now() - start) / (duration + slow);
        // CAM-024: si al 85 % el destino no ha cargado, alargar el tramo final (máx. +1,5 s)
        // (la red de este plugin ocurre dentro de «parsing»: downloading vale casi siempre 0)
        const st = stats(this.tiles);
        if (t > 0.85 && slow < 1500 && st.downloading + st.parsing > 0) {
          slow += 16;
          t = (performance.now() - start) / (duration + slow);
        }
        this.setView(plan.view(Math.min(t, 1)));
        if (t >= 1) return finish('done');
        raf = requestAnimationFrame(step);
      };
      const finish = (r: 'done' | 'interrupted') => {
        cancelAnimationFrame(raf);
        this.flight = null;
        if (r === 'done') {
          this.stopControls();
          this.syncControlsFrame();
        }
        if (r === 'done') this.opts.onFlightEnd?.(this.getView());
        resolve(r);
      };
      this.flight = { cancel: finish };
      this.stopControls();
      raf = requestAnimationFrame(step);
    });
  }

  /** CAM-023: pide los tiles del destino antes de llegar (cámara fantasma). */
  private preload(to: CameraView) {
    // una sola cámara fantasma: con una flecha pulsada se acumulaban decenas (una por vuelo, 4 s cada una)
    this.ghost ??= this.camera.clone();
    const ghost = this.ghost;
    ghost.copy(this.camera);
    this.setView(to, ghost);
    this.tiles.setCamera(ghost); // no la duplica si ya estaba
    this.tiles.setResolutionFromRenderer(ghost, this.renderer);
    clearTimeout(this.ghostTimer);
    this.ghostTimer = window.setTimeout(() => this.tiles.deleteCamera(ghost), 4000);
  }

  /** ATM-012: fija la hora (0–24) y la velocidad del ciclo (0 = pausa). */
  setTime(hour: number, speed: number) {
    this.hour = ((hour % 24) + 24) % 24;
    this.daySpeed = speed;
    this.placeSun();
  }

  private placeSun() {
    const lon = (12 - this.hour) * 15 * DEG;
    const dec = 23.4 * DEG; // inclinación fija: verano en el norte
    const s = this.sun.position.set(
      Math.cos(dec) * Math.cos(lon),
      Math.cos(dec) * Math.sin(lon),
      Math.sin(dec),
    );
    // Cerca del suelo siempre hay luz: de noche (y en el sur polar) las ciudades se veían negras al
    // acercarse. Por debajo de ~3000 km el sol se acerca hasta quedar a 35° o más sobre el horizonte.
    const cam = this.tmpV.copy(this.camera.position);
    const close = clamp((3e6 - (cam.length() - R)) / 2e6, 0, 1);
    const ang = s.angleTo(cam.normalize());
    const max = 55 * DEG;
    if (close > 0 && ang > max) {
      const k = ((ang - max) / ang) * close;
      s.multiplyScalar(Math.sin((1 - k) * ang))
        .addScaledVector(cam, Math.sin(k * ang))
        .normalize();
    }
    s.multiplyScalar(R * 10);
  }

  // ——— contenido ———
  select(slug: string | null) {
    this.borders?.select(slug);
    this.labels.select(slug);
  }

  setLayer(id: LayerId, visible: boolean) {
    if (id === 'fronteras') this.borders?.setVisible(visible);
    if (id === 'etiquetas') this.labels.setVisible(visible);
    if (id === 'nubes') this.atmosphere.layerOn = visible;
    if (id === 'vida') {
      this.life.setVisible(visible);
      this.effects.setVisible(visible);
    }
    if (id === 'escudo') this.life.shield.visible = visible;
    if (id === 'noche') this.life.setNight(visible);
  }

  setQuality(q: Quality) {
    this.autoQuality = q === 'auto';
    if (q === 'auto') return; // la interfaz repite 'auto' en cada aviso: no tocar lo que la automática cedió
    this.resScale = 1;
    this.applyQuality(q);
  }

  private applyQuality(q: Exclude<Quality, 'auto'>) {
    this.quality = q;
    this.tiles.errorTarget = QUALITY[q].errorTarget;
    this.atmosphere.qualityOn = q === 'alto' || q === 'medio';
    const density = q === 'alto' ? 1 : q === 'medio' ? 0.6 : q === 'bajo' ? 0.3 : 0.15;
    this.life.setDensity(density);
    this.effects.setDensity(density);
    this.cities.setDensity(density);
    // Postprocesado solo en Alto y Medio (ATM-041); sin él, el tone mapping lo hace el renderer.
    this.post = q === 'alto' || q === 'medio';
    this.renderer.toneMapping = this.post ? NoToneMapping : ACESFilmicToneMapping;
    this.resize();
  }

  /** Lat/lon del punto de superficie en coordenadas de pantalla (o null si es el espacio). */
  pickLatLon(x: number, y: number) {
    const rect = this.opts.canvas.getBoundingClientRect();
    const ndc = new Vector2(
      ((x - rect.left) / rect.width) * 2 - 1,
      -((y - rect.top) / rect.height) * 2 + 1,
    );
    const ray = new Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const hit = this.tiles.ellipsoid.intersectRay(ray.ray, new Vector3());
    if (!hit) return null;
    const c = this.tiles.ellipsoid.getPositionToCartographic(hit, {});
    return { lat: c.lat / DEG, lon: c.lon / DEG };
  }

  private bindPointer(canvas: HTMLCanvasElement) {
    let down = { x: 0, y: 0, t: 0 };
    let hoverRaf = 0;
    canvas.addEventListener('pointerdown', (e) => {
      down = { x: e.clientX, y: e.clientY, t: performance.now() };
    });
    // Un gesto que empieza sobre un rótulo es del globo; si no, el navegador lo cancela y amplía la página.
    const lr = this.opts.labelsRoot;
    lr.addEventListener('pointerdown', (e) =>
      canvas.dispatchEvent(new PointerEvent('pointerdown', e)),
    );
    // tras arrastrar, el rótulo sigue bajo el dedo: ese clic no abre la ficha
    lr.addEventListener(
      'click',
      (e) => {
        if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) e.stopPropagation();
      },
      true,
    );
    canvas.addEventListener('pointerup', (e) => {
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      if (moved > 5 || performance.now() - down.t > 400 || e.button !== 0) return;
      const ll = this.pickLatLon(e.clientX, e.clientY);
      this.opts.onPick?.(ll ? findDomain(this.features, ll.lon, ll.lat) : null);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.buttons || hoverRaf) return;
      hoverRaf = requestAnimationFrame(() => {
        hoverRaf = 0;
        const ll = this.pickLatLon(e.clientX, e.clientY);
        const slug = ll ? findDomain(this.features, ll.lon, ll.lat) : null;
        canvas.style.cursor = slug ? 'pointer' : '';
        this.opts.onHover?.(slug);
      });
    });
    canvas.addEventListener('dblclick', (e) => {
      // CAM-004: vuelo corto al punto, altitud ÷ 3
      const ll = this.pickLatLon(e.clientX, e.clientY);
      if (!ll) return;
      const v = this.getView();
      this.flyTo({ ...v, ...ll, alt: Math.max(v.alt / 3, MIN_ALT) });
    });
    canvas.tabIndex = 0;
    // Las teclas funcionan sin tener que hacer clic antes en el globo, salvo si se escribe o se
    // maneja un control (buscador, selectores) o el panel de contenido tiene el foco.
    this.keyHandler = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (t.closest('input, textarea, select, [contenteditable], dialog')) return;
      // la tarjeta del demo vive en el panel, pero con el foco en sus botones el globo sigue obedeciendo
      if (t.closest('#contenido') && !t.closest('[data-globe-keys]')) return;
      this.onKey(e);
    };
    addEventListener('keydown', this.keyHandler);
  }

  /** CAM-006: flechas, +/−, Q/E, R; Mayús + ↑ ↓ inclina. Girar, inclinar y acercar no sueltan lo que se mira. */
  private onKey(e: KeyboardEvent) {
    const v = this.getView();
    const k = (e.shiftKey && e.key.startsWith('Arrow') ? 'shift+' : '') + e.key.toLowerCase();
    const orb: Record<string, [number, number, number]> = {
      q: [-15, 0, 1],
      e: [15, 0, 1],
      '+': [0, 0, 1 / 1.6],
      '=': [0, 0, 1 / 1.6],
      '-': [0, 0, 1.6],
      'shift+arrowup': [0, 10, 1],
      'shift+arrowdown': [0, -10, 1],
      r: [shortestDelta(v.heading, 0), 0, 1],
    };
    const o = orb[k];
    if (o) {
      e.preventDefault();
      return void this.orbitBy(o[0], o[1], o[2], k === 'r' ? 600 : 300);
    }
    const step = (v.alt / R) * 12;
    const h = v.heading * DEG;
    const move = (dn: number, de: number) => ({
      ...v,
      lat: clamp(v.lat + dn * Math.cos(h) - de * Math.sin(h), -89, 89),
      lon: v.lon + (de * Math.cos(h) + dn * Math.sin(h)) / Math.max(Math.cos(v.lat * DEG), 0.1),
    });
    const map: Record<string, () => CameraView> = {
      ArrowUp: () => move(step, 0),
      ArrowDown: () => move(-step, 0),
      ArrowLeft: () => move(0, -step),
      ArrowRight: () => move(0, step),
    };
    const f = map[e.key];
    if (!f) return;
    e.preventDefault();
    this.flyTo(f(), { duration: 350 });
  }

  // ——— bucle ———
  private resize() {
    const c = this.opts.canvas;
    const w = c.clientWidth || innerWidth;
    const h = c.clientHeight || innerHeight;
    this.renderer.setPixelRatio(
      Math.min(devicePixelRatio, QUALITY[this.quality].pixelRatio) * this.resScale,
    );
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const f = this.free;
    if (f) this.camera.setViewOffset(w, h, w / 2 - (f.x + f.w / 2), h / 2 - (f.y + f.h / 2), w, h);
    this.camera.updateProjectionMatrix();
    this.tiles.setResolutionFromRenderer(this.camera, this.renderer);
  }

  private loop = () => {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.loop);
    this.clock.update();
    const dt = Math.min(this.clock.getDelta(), 0.1);
    // Rayo contra el relieve (no atravesar el suelo) solo cerca: es lo más caro de cada frame (NFR-001).
    this.controls.adjustHeight = this.camera.position.length() - R < 300_000;
    if (!this.flight) this.controls.update(dt);
    this.controls.adjustCamera(this.camera);
    this.camera.updateMatrixWorld();
    this.tiles.update();
    let v = this.getView();
    // CIN-004: modo órbita tras 60 s sin interacción (nunca con movimiento reducido)
    if (
      !this.flight &&
      !this.opts.reducedMotion &&
      performance.now() - this.idleSince > 60_000 &&
      v.alt > 3e6
    ) {
      v = { ...v, lon: v.lon + dt * 1.5 };
      this.setView(v);
    }
    const t = this.clock.getElapsed();
    if (this.daySpeed) this.hour = (this.hour + (dt * this.daySpeed * 24) / 600) % 24;
    this.placeSun();
    this.atmosphere.update(this.camera, v.alt, t);
    this.ocean.update(this.camera, t);
    this.life.update(t, v.alt, this.camera);
    const pxPerRad = this.renderer.domElement.height / (2 * Math.tan((this.camera.fov * DEG) / 2));
    this.effects.update(t, v.alt, pxPerRad);
    this.landmarks.update(this.camera.position);
    const fv = this.focus && !this.flight ? this.frameOf(this.focus.lat, this.focus.lon) : null;
    if (fv) this.setView(fv);
    loadSuelos(this.camera.position);
    this.cities.update(this.camera, this.terrainVersion);
    this.sightings.update(this.camera, dt, this.opts.canvas);
    this.borders?.update(v.alt);
    // VID-008: con la cámara quieta basta con 30 FPS para la vida animada (ahorra batería y GPU).
    const now0 = performance.now();
    if (!this.camera.matrixWorld.equals(this.lastCam)) {
      this.lastCam.copy(this.camera.matrixWorld);
      this.stillSince = now0;
    }
    const still = !this.flight && now0 - this.stillSince > 300;
    const due = now0 - this.lastRender >= 1000 / 30 - 4;
    this.trackFps(dt, !still); // antes de dibujar: cambiar el tamaño del lienzo lo borra
    // Perfil mínimo: siempre a 30 FPS como mucho, para no bloquear la página en equipos sin GPU.
    if ((!still && this.quality !== 'minimo') || due) {
      this.lastRender = now0;
      this.renderer.info.reset(); // a mano: con postprocesado el último pase (1 triángulo) pisaba la cuenta
      if (this.post) this.composer.render(dt);
      else this.renderer.render(this.scene, this.camera);
    }
    this.labels.update(this.camera, this.tiles.ellipsoid, v.alt, this.opts.canvas);
    const now = performance.now();
    if (now - this.lastEmit > 100) {
      this.lastEmit = now;
      this.opts.onCamera?.(v);
      if (this.daySpeed) this.opts.onTime?.(this.hour);
    }
  };

  /** Perfil automático (ATM-031/042). Primero cede resolución (no se pierde ninguna capa) y solo
   *  después baja de perfil; al subir, el camino inverso. */
  private trackFps(dt: number, moving: boolean) {
    if (document.hidden) return; // pestaña oculta: no cuenta como lentitud
    const now = performance.now();
    const verdict = this.governor.push(dt * 1000, now, moving);
    if (this.governor.fps !== this.shownFps) {
      this.shownFps = this.governor.fps;
      this.opts.onQuality?.(this.quality, this.shownFps);
    }
    if (!verdict || !this.autoQuality) return;
    const order = ['minimo', 'bajo', 'medio', 'alto'] as const;
    const i = order.indexOf(this.quality);
    const step = RES_STEPS.indexOf(this.resScale);
    if (verdict !== 'up') {
      const less = RES_STEPS[step + 1];
      if (less && (verdict === 'down' || i === 0)) this.resScale = less;
      else if (i > 0) {
        this.resScale = 1;
        this.quality = order[i - 1] as (typeof order)[number];
      } else return;
    } else if (step > 0) this.resScale = RES_STEPS[step - 1] as number;
    else if (i < order.indexOf(this.topQuality)) {
      this.resScale = RES_STEPS[RES_STEPS.length - 1] as number; // el perfil nuevo empieza con la resolución cedida
      this.quality = order[i + 1] as (typeof order)[number];
    } else return;
    this.applyQuality(this.quality); // también ajusta el tamaño
    this.governor.hold(now);
    this.opts.onQuality?.(this.quality, this.shownFps);
  }

  /** Datos para el panel ?debug (PLN-020). */
  debugInfo() {
    const i = this.renderer.info;
    return {
      tiles: this.tiles.visibleTiles.size,
      descargando: stats(this.tiles).downloading,
      procesando: stats(this.tiles).parsing,
      drawCalls: i.render.calls,
      triangulos: i.render.triangles,
      geometrias: i.memory.geometries,
      texturas: i.memory.textures,
      calidad: this.quality,
    };
  }

  dispose() {
    this.disposed = true;
    this.flight?.cancel('interrupted');
    cancelAnimationFrame(this.frame);
    removeEventListener('resize', this.onResize);
    if (this.keyHandler) removeEventListener('keydown', this.keyHandler);
    this.controls.dispose();
    this.tiles.dispose();
    this.labels?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
