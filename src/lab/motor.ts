// SPDX-License-Identifier: AGPL-3.0-or-later
// Prueba de motores de F00 (ADR 0006). Código desechable: se borra al cerrar la decisión.
import { TilesRenderer } from '3d-tiles-renderer';
import {
  GeneratedSurfacePlugin,
  ImageOverlayPlugin,
  TilesFadePlugin,
  UpdateOnChangePlugin,
  XYZTilesOverlay,
} from '3d-tiles-renderer/plugins';
import { GlobeControls } from '3d-tiles-renderer/three';
import { PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';

const R = 6_371_000;
const params = new URLSearchParams(location.search);
const motor = params.get('motor') === 'webgpu' ? 'webgpu' : 'webgl';
const modo = params.get('modo') === 'plugin' ? 'plugin' : 'directo';
const fade = params.get('fade') !== '0';
const auto = params.get('auto') === '1';
const URL_TILES = 'http://localhost:8090/spike/{z}/{x}/{y}.webp';

type Resultado = Record<string, unknown>;
const errores: string[] = [];
addEventListener('error', (e) => errores.push(String(e.message)));
addEventListener('unhandledrejection', (e) => errores.push(String(e.reason)));
const errorOriginal = console.error.bind(console);
console.error = (...args: unknown[]) => {
  errores.push(args.map(String).join(' ').slice(0, 300));
  errorOriginal(...args);
};

const overlayOpts = { url: URL_TILES, projection: 'EPSG:4326', levels: 5 } as const;

async function crearRenderer(canvas: HTMLCanvasElement) {
  if (motor === 'webgpu') {
    const { WebGPURenderer } = await import('three/webgpu');
    const r = new WebGPURenderer({ canvas, antialias: true, logarithmicDepthBuffer: true });
    await r.init();
    const backend = (r.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend
      ? 'WebGPU'
      : 'WebGL2 (fallback)';
    return { renderer: r, backend };
  }
  const r = new WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true });
  return { renderer: r, backend: 'WebGL2' };
}

async function main() {
  const root = document.getElementById('globe-root');
  if (!root) return;
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'width:100%;height:100%;display:block';
  root.append(canvas);
  root.removeAttribute('aria-hidden');

  const { renderer, backend } = await crearRenderer(canvas);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(root.clientWidth, root.clientHeight, false);

  const scene = new Scene();
  const camera = new PerspectiveCamera(50, root.clientWidth / root.clientHeight, 1, 4e8);
  camera.position.set(0, 0, R * 4);
  camera.lookAt(0, 0, 0);

  const tiles = new TilesRenderer();
  tiles.ellipsoid.radius.set(R, R, R);
  if (modo === 'directo') {
    tiles.registerPlugin(
      new GeneratedSurfacePlugin({
        overlay: new XYZTilesOverlay(overlayOpts),
        applyOverlayTexture: true,
      }),
    );
  } else {
    tiles.registerPlugin(new GeneratedSurfacePlugin({ overlay: new XYZTilesOverlay(overlayOpts) }));
    tiles.registerPlugin(
      // La prueba pasa también el WebGPURenderer para ver cómo se comporta (ADR 0006).
      new ImageOverlayPlugin({
        renderer: renderer as unknown as WebGLRenderer,
        overlays: [new XYZTilesOverlay(overlayOpts)],
      }),
    );
  }
  if (fade) tiles.registerPlugin(new TilesFadePlugin());
  tiles.registerPlugin(new UpdateOnChangePlugin());
  // Eje del planeta en vertical de pantalla.
  tiles.group.rotation.x = -Math.PI / 2;
  scene.add(tiles.group);
  tiles.setCamera(camera);
  // setResolutionFromRenderer solo usa getSize, que ambos renderers tienen.
  tiles.setResolutionFromRenderer(camera, renderer as unknown as WebGLRenderer);

  const controls = new GlobeControls(tiles.group, camera, canvas);
  controls.setEllipsoid(tiles.ellipsoid, tiles.group);
  controls.enableDamping = true;
  controls.enabled = !auto;

  const tiempos: number[] = [];
  let ultimo = performance.now();
  const inicio = ultimo;
  const DURACION = 15_000;
  const tmp = new Vector3();
  let terminado = false;

  const hud = document.getElementById('hud');

  const loop = () => {
    const ahora = performance.now();
    const dt = ahora - ultimo;
    ultimo = ahora;
    const t = ahora - inicio;
    if (auto && !terminado) {
      // 0–7 s: órbita a 20 000 km; 7–12 s: bajada a 300 km; 12–15 s: giro rasante.
      const ang = (t / 1000) * 0.5;
      const k = Math.min(Math.max((t - 7000) / 5000, 0), 1);
      const alt = 20_000_000 * (1 - k) + 300_000 * k;
      tmp
        .set(Math.sin(ang), 0.3, Math.cos(ang))
        .normalize()
        .multiplyScalar(R + alt);
      camera.position.copy(tmp);
      camera.lookAt(0, 0, 0);
      if (t > 1000) tiempos.push(dt);
      if (t > DURACION) {
        terminado = true;
        const orden = [...tiempos].sort((a, b) => a - b);
        const pct = (p: number) => orden[Math.floor(orden.length * p)] ?? 0;
        const res: Resultado = {
          motor,
          backend,
          modo,
          fade,
          frames: tiempos.length,
          fpsMedio: +(1000 / (tiempos.reduce((a, b) => a + b, 0) / tiempos.length)).toFixed(1),
          p95ms: +pct(0.95).toFixed(1),
          p99ms: +pct(0.99).toFixed(1),
          framesMayor50ms: tiempos.filter((x) => x > 50).length,
          tilesVisibles: tiles.visibleTiles.size,
          errores: [...new Set(errores)].slice(0, 10),
        };
        (window as unknown as { __resultado: Resultado }).__resultado = res;
        if (hud) hud.textContent = JSON.stringify(res, null, 1);
      }
    } else {
      controls.update();
    }
    camera.updateMatrixWorld();
    tiles.update();
    renderer.render(scene, camera);
    if (hud && !terminado && t % 500 < dt) {
      hud.textContent = `${backend} · ${modo} · fade ${fade ? 'sí' : 'no'} · ${(1000 / dt).toFixed(0)} fps · tiles ${tiles.visibleTiles.size}`;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

main().catch((e) => {
  errores.push(String(e?.stack ?? e));
  (window as unknown as { __resultado: Resultado }).__resultado = { motor, modo, fallo: String(e) };
});
