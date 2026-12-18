<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Isla del globo: persiste entre páginas (ARQ-01) y sincroniza URL ↔ motor (ARQ-02). -->
<script lang="ts">
import { navigate } from 'astro:transitions/client';
import { onMount } from 'svelte';
import tours from '../data/tours.json';
import { type CameraView, formatHash, parseHash, viewForBBox } from '../engine/camera/math';
import type { DomainInfo, Globe, PlaceInfo } from '../engine/Globe';
import { measurePeriod } from '../engine/quality';
import { type Cast, type Sight, SightClock } from '../lib/sightings';
import { href, stripBase } from '../lib/site';
import {
  $camera as camera,
  $caption as caption,
  $demo as demo,
  $globe as globeRef,
  $hover as hover,
  $layers as layers,
  $quality as quality,
  $selection as selection,
  $engineStatus as status,
  $time as time,
  $tour as tour,
} from '../stores';
import Minimap from './Minimap.svelte';
import Pad from './Pad.svelte';
import Sighting from './Sighting.svelte';

let {
  domains,
  places = [],
  tilesBaseUrl,
  cast = {},
}: {
  domains: DomainInfo[];
  places?: PlaceInfo[];
  tilesBaseUrl: string;
  /** Avistamientos: personajes por ciudad (slug del dominio). */
  cast?: Record<string, Cast[]>;
} = $props();

let canvas: HTMLCanvasElement;
let labelsRoot: HTMLDivElement;
let sightMark: HTMLDivElement;
let sight = $state<Sight | null>(null);
let clock: SightClock | undefined;
let lastTick = 0;
let lastHash = '';
let hashTimer: ReturnType<typeof setTimeout> | undefined;
const reduced =
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Avistamientos: avanza el reloj (lo llama el motor ~10 veces por segundo; con la pestaña oculta, no). */
function tickSights() {
  if (!globe || !clock) return;
  const now = performance.now();
  const dt = Math.min((now - lastTick) / 1000, 0.25); // pestaña oculta o tirón: no cuenta
  lastTick = now;
  const blocked = intro || !!tour.get() || demo.get() !== null || !layers.get().avistamientos;
  const city = globe.cityInView();
  const ev = clock.tick(dt, city, blocked);
  if (ev === 'spawn' && city) clock.start(city, globe.sightSpawn());
  else if (ev) globe.sightEnd();
  sight = clock.sight && { ...clock.sight }; // copia: Svelte ve cambiar `left`
}
let globe: Globe | null = null;
let debug = $state<Record<string, unknown> | null>(null);
let hoverName = $state<string | null>(null);
let errorMsg = $state('');
let intro = $state(false);
let skipFly = false;
let software = $state(false);
/** Imagen fija del planeta en pantallas táctiles hasta que el 3D está listo (ATM-030). */
let waiting = $state(false);
const poster = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
let enable3d = $state<() => void>(() => {});
const colors = $derived(Object.fromEntries(domains.map((d) => [d.slug, d.color])));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const DEFAULT: CameraView = { lat: 8, lon: 0, alt: 1.5e7, heading: 0, pitch: 0 };

const MOBILE = '(max-width: 640px), (max-width: 1023px) and (orientation: portrait)';
const PAD_ROW = 56; // alto de la fila del mando en móvil (Pad.svelte)
let off = $state({ x: 0, y: 0 });
/** Hueco del globo que no tapan cabecera, panel ni aviso legal: ahí se centra la vista y se ancla el mando. */
function fitView() {
  const top = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0;
  const p = document.querySelector('.panel')?.getBoundingClientRect();
  if (!p) return;
  const legal = document.querySelector('.legal')?.getBoundingClientRect().top ?? innerHeight;
  const f = matchMedia(MOBILE).matches
    ? { x: 0, y: top, w: innerWidth, h: Math.max(p.top - top - PAD_ROW, 120) } // panel abajo, mando encima
    : { x: p.right, y: top, w: Math.max(innerWidth - p.right, 120), h: legal - top }; // panel a la izquierda
  off = { x: f.x + f.w / 2 - innerWidth / 2, y: f.y + f.h / 2 - innerHeight / 2 };
  canvas.parentElement?.style.setProperty('--free-b', `${innerHeight - p.top}px`);
  globe?.setFree(f.x, f.y, f.w, f.h);
}

const slugFromPath = (p: string) => /^\/dominios\/([a-z0-9-]+)\/?$/.exec(p)?.[1] ?? null;

async function viewFor(slug: string): Promise<CameraView | null> {
  const d = domains.find((x) => x.slug === slug);
  if (!d || d.layer === 'orbita') return null;
  const { bboxOf } = await import('../engine/layers/borders');
  const res = await fetch(`${tilesBaseUrl}/world/domains.geojson`).then((r) => r.json());
  const b = bboxOf(res.features, slug);
  const v = b ? viewForBBox(b) : { lat: d.lat, lon: d.lon, alt: 2e6, heading: 0, pitch: 0 };
  return { ...v, lat: d.lat, lon: d.lon, pitch: Math.min(v.pitch, 35) };
}

async function syncRoute(fly: boolean) {
  const slug = slugFromPath(stripBase(location.pathname));
  selection.set(slug);
  globe?.select(slug);
  if (skipFly) {
    skipFly = false;
    return;
  }
  // páginas de lugar: la vista va en data-fly (lat,lon,alt,rumbo,inclinación)
  const el = document.querySelector<HTMLElement>('[data-fly]');
  const pv = el?.dataset.fly ? parseHash(`#${el.dataset.fly}`) : null;
  if (globe && fly && pv) {
    // lugares con malla: encuadre de frente según su tamaño y el hueco libre; el resto, su vista
    const [lat, lon] = (el?.dataset.at ?? '').split(',').map(Number);
    if (el?.dataset.at && globe.flyToPlace(lat as number, lon as number)) return;
    return void globe.flyTo(pv);
  }
  if (!globe || !slug || !fly) return;
  const v = await viewFor(slug);
  if (v) globe.flyTo(v);
}

/** CIN-003: secuenciador de recorridos sobre flyTo (sin librerías). */
async function runTour(id: string) {
  const t = tours.tours.find((x) => x.id === id);
  if (!t || !globe) return;
  for (const step of t.steps) {
    if (tour.get() !== id) break;
    const v = await viewFor(step.slug);
    if (!v) continue;
    caption.set(step.caption);
    skipFly = true;
    navigate(href(`/dominios/${step.slug}`));
    if ((await globe.flyTo(v)) === 'interrupted') break;
    await sleep(step.pause);
  }
  if (tour.get() === id) tour.set(null);
  caption.set(null);
}

/** CIN-001/002: intro solo en la primera visita, sin hash ni ruta de dominio. */
async function playIntro() {
  if (!globe) return;
  intro = true;
  localStorage.setItem('bw-intro', '1');
  globe.jumpTo({ lat: -10, lon: -75, alt: 3.8e7, heading: 0, pitch: 0 });
  caption.set('Battleworld: un planeta cosido con retazos de mundos.');
  await globe.flyTo(DEFAULT, { duration: 7000 });
  caption.set(null);
  intro = false;
}

function skipIntro() {
  if (!intro) return;
  globe?.jumpTo(DEFAULT);
  caption.set(null);
  intro = false;
}

onMount(() => {
  let disposed = false;
  const params = new URLSearchParams(location.search);
  // ?avistar: el primero sale a los 2 s (pruebas)
  clock = new SightClock(cast, Math.random, params.has('avistar') ? 2 : undefined);
  // leer el hash antes de arrancar: el bucle del motor lo reescribe en el primer frame
  const fromHash = parseHash(location.hash);
  const period = measurePeriod(); // ahora, con la página quieta: el motor aún no dibuja
  const start = async () => {
    try {
      const [{ Globe }, framePeriod] = await Promise.all([import('../engine/Globe'), period]);
      if (disposed) return;
      globe = await Globe.init({
        canvas,
        labelsRoot,
        sightMark,
        onSightFound: () => clock?.found(),
        tilesBaseUrl,
        domains,
        places,
        reducedMotion: reduced,
        framePeriod,
        allowSoftware: localStorage.getItem('bw-3d') === '1' || params.get('3d') === 'forzar',
        quality:
          (['alto', 'medio', 'bajo', 'minimo'] as const).find((q) => q === params.get('calidad')) ??
          'auto',
        onCamera: (v) => {
          camera.set(v);
          // El hash se escribe al parar: WebKit limita replaceState (~100 cada 30 s) y cada cambio
          // del historial despierta a quien lo escuche.
          const h = formatHash(v);
          if (h !== lastHash) {
            lastHash = h;
            clearTimeout(hashTimer);
            hashTimer = setTimeout(() => history.replaceState(history.state, '', h), 250);
          }
          tickSights();
        },
        onFlightEnd: (v) => history.replaceState(history.state, '', formatHash(v)),
        onHover: (s) => {
          hover.set(s);
          hoverName = s ? (domains.find((d) => d.slug === s)?.name ?? null) : null;
        },
        onPick: (s) => {
          if (s && s !== slugFromPath(stripBase(location.pathname)))
            navigate(href(`/dominios/${s}`));
        },
        onPickPlace: (s) => navigate(href(`/lugares/${s}`)),
        onQuality: (applied, fps) => quality.set({ ...quality.get(), applied, fps }),
        onTime: (hour) => time.set({ ...time.get(), hour }),
      });
      // con movimiento reducido el sol no se mueve (ATM-012)
      if (reduced) time.set({ ...time.get(), speed: 0 });
      (window as unknown as { __globe: Globe }).__globe = globe;
      globeRef.set(globe);
      fitView();
      globe.jumpTo(fromHash ?? DEFAULT);
      for (const [k, v] of Object.entries(layers.get())) globe.setLayer(k as never, v);
      status.set('ready');
      const firstVisit =
        !localStorage.getItem('bw-intro') &&
        stripBase(location.pathname) === '/' &&
        !fromHash &&
        !reduced;
      if (firstVisit && !navigator.webdriver) playIntro();
      else await syncRoute(!fromHash);
      if (params.has('debug')) setInterval(() => (debug = globe?.debugInfo() ?? null), 500);
    } catch (e) {
      const msg = String((e as Error).message ?? e);
      software = msg === 'software';
      status.set(msg === 'unsupported' || software ? 'unsupported' : 'error');
      errorMsg = msg;
      console.error(e);
    }
  };
  // ATM-030: en táctiles el 3D arranca al primer gesto (o a los 8 s); mientras, se ve la imagen fija.
  // Así la página queda usable antes en móviles modestos.
  const go = () => {
    clearTimeout(lazyTimer);
    for (const ev of WAKE) removeEventListener(ev, go);
    waiting = false;
    start();
  };
  const WAKE = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
  let lazyTimer: ReturnType<typeof setTimeout> | undefined;
  if (poster && !params.has('3d') && !params.has('calidad')) {
    for (const ev of WAKE) addEventListener(ev, go, { passive: true });
    waiting = true;
    lazyTimer = setTimeout(go, 8000);
    // El módulo del motor se baja en reposo: al primer toque ya está en memoria (lo iba a bajar igual a los 8 s).
    (window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1500)))(
      () => void import('../engine/Globe').catch(() => {}),
    );
  } else start();
  enable3d = () => {
    localStorage.setItem('bw-3d', '1');
    status.set('loading');
    start();
  };
  const ro = new ResizeObserver(fitView); // plegar el panel, demo, contenido
  const watch = () => {
    ro.disconnect();
    const p = document.querySelector('.panel'); // el <main> es nuevo en cada página
    if (p) ro.observe(p);
    fitView();
  };
  watch();
  addEventListener('resize', fitView);
  // «Volar aquí»: mismo encuadre que al abrir la ficha
  const onHere = (e: MouseEvent) => {
    if (!globe || !(e.target as Element).closest?.('[data-here]')) return;
    e.preventDefault();
    syncRoute(true);
  };
  document.addEventListener('click', onHere);
  const onPage = () => {
    watch();
    syncRoute(true);
  };
  const onPop = () => {
    const v = parseHash(location.hash);
    if (v && globe) globe.flyTo(v);
  };
  document.addEventListener('astro:page-load', onPage);
  addEventListener('popstate', onPop);
  const unsubLayers = layers.listen((all) => {
    for (const [k, v] of Object.entries(all)) globe?.setLayer(k as never, v);
  });
  const unsubQ = quality.listen((q) => globe?.setQuality(q.profile));
  const unsubTime = time.listen((t) => globe?.setTime(t.hour, t.speed));
  const unsubT = tour.listen((id) => id && runTour(id));
  const onKeySkip = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    skipIntro();
    tour.set(null);
  };
  addEventListener('keydown', onKeySkip);
  return () => {
    disposed = true;
    clearTimeout(lazyTimer);
    clearTimeout(hashTimer);
    for (const ev of WAKE) removeEventListener(ev, go);
    document.removeEventListener('astro:page-load', onPage);
    removeEventListener('popstate', onPop);
    ro.disconnect();
    removeEventListener('resize', fitView);
    document.removeEventListener('click', onHere);
    unsubLayers();
    unsubQ();
    unsubT();
    unsubTime();
    removeEventListener('keydown', onKeySkip);
    globeRef.set(null);
    globe?.dispose();
  };
});
</script>

{#if poster && $status !== 'ready'}
  <img class="globe-poster" style:translate="{off.x}px {off.y}px" src={href('/planeta.webp')} alt="" width="720" height="732" fetchpriority="high" />
{/if}
<canvas bind:this={canvas} class="globe-canvas" class:ready={$status === 'ready'} aria-label="Globo 3D de Battleworld. Arrastra para mover, rueda para acercar; con el teclado: flechas, + y −, Q y E giran, Mayús + ↑ ↓ inclinan. También hay botones en pantalla."></canvas>
<div bind:this={labelsRoot} class="globe-labels" aria-hidden="true"></div>
<div class="sight-box" aria-hidden="true"><div bind:this={sightMark} class="sight-mark" hidden><span></span><i></i></div></div>
{#if $status === 'ready'}
  <Sighting
    {sight}
    city={domains.find((d) => d.slug === sight?.city)?.name ?? ''}
    {reduced}
    onGo={() => globe?.flyTo(globe.sightView())}
    onClose={() => {
      if (clock?.dismiss()) globe?.sightEnd();
      sight = null;
    }}
  />
{/if}

<Pad />

{#if $layers.minimapa && $status === 'ready'}
  <Minimap url={`${tilesBaseUrl}/world/domains.geojson`} {colors} onGo={(lat, lon) => globe?.flyTo({ ...(globe.getView()), lat, lon })} />
{/if}

{#if $caption}
  <p class="globe-caption" role="status">{$caption}</p>
{/if}

{#if intro}
  <button type="button" class="skip-intro" onclick={skipIntro}>Saltar intro</button>
{/if}

{#if waiting}
  <div class="globe-msg" role="status">Toca la pantalla para activar el globo 3D.</div>
{:else if $status === 'loading'}
  <div class="globe-msg" role="status">Cargando el planeta…</div>
{:else if $status === 'unsupported'}
  <div class="globe-msg interactive" role="status">
    {#if software}
      Este equipo no tiene aceleración gráfica: el globo 3D irá lento, pero puedes activarlo.
      <button type="button" onclick={() => enable3d()}>Activar el globo 3D</button>
    {:else}
      Tu navegador no admite WebGL 2. Puedes leer todo el atlas igual.
    {/if}
  </div>
{:else if $status === 'error'}
  <div class="globe-msg" role="status">No se pudo iniciar el globo ({errorMsg}). El contenido sigue disponible.</div>
{/if}

{#if hoverName}
  <div class="globe-tip" aria-hidden="true">{hoverName}</div>
{/if}

{#if debug}
  <pre class="globe-debug">{JSON.stringify({ ...debug, fps: $quality.fps, alt: Math.round($camera?.alt ?? 0) }, null, 1)}</pre>
{/if}

<style>
  .globe-poster {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
    pointer-events: none;
  }
  .globe-canvas {
    opacity: 0;
    transition: opacity 1.2s ease;
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
    touch-action: none;
    outline: none;
  }
  .globe-canvas.ready {
    opacity: 1;
  }
  .globe-caption {
    position: absolute;
    left: 50%;
    bottom: 4rem;
    transform: translateX(-50%);
    margin: 0;
    max-width: min(36rem, 90vw);
    text-align: center;
    font-size: 1.05rem;
    background: rgb(5 7 13 / 70%);
    padding: 0.6rem 1.1rem;
    border-radius: 10px;
    pointer-events: none;
  }
  .skip-intro {
    position: absolute;
    right: 1rem;
    top: 4.5rem;
    font: inherit;
    color: var(--fg);
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 0.4rem 0.9rem;
    cursor: pointer;
  }
  .globe-canvas:focus-visible {
    outline: 3px solid var(--focus);
    outline-offset: -3px;
  }
  .globe-labels {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
  }
  .globe-labels :global(.globe-label) {
    position: absolute;
    left: 0;
    top: 0;
    pointer-events: auto;
    touch-action: none; /* un gesto sobre un rótulo es del globo, no un zoom de página */
    font: 600 0.72rem/1 var(--font);
    letter-spacing: 0.03em;
    color: #fff;
    background: rgb(5 7 13 / 55%);
    border: 1px solid color-mix(in srgb, var(--c) 70%, transparent);
    border-radius: 999px;
    padding: 0.25rem 0.55rem;
    white-space: nowrap;
    cursor: pointer;
    text-shadow: 0 1px 2px #000;
    will-change: transform;
  }
  .globe-labels :global(.globe-label.imp-5),
  .globe-labels :global(.globe-label.imp-4) {
    font-size: 0.82rem;
  }
  .globe-labels :global(.globe-label.place) {
    font-size: 0.68rem;
    border-radius: 0.3rem;
    border-style: dashed;
  }
  .globe-labels :global(.globe-label.sel) {
    background: color-mix(in srgb, var(--c) 45%, #05070d);
    border-color: var(--c);
  }
  .globe-msg,
  .globe-tip {
    position: absolute;
    left: 50%;
    bottom: 4.5rem;
    transform: translateX(-50%);
    background: var(--panel);
    padding: 0.5rem 1rem;
    border-radius: 8px;
    border: 1px solid var(--line);
    pointer-events: none;
  }
  .globe-msg.interactive {
    pointer-events: auto;
    display: flex;
    gap: 0.75rem;
    align-items: center;
  }
  .globe-msg button {
    font: inherit;
    color: #000;
    background: var(--focus);
    border: 0;
    border-radius: 999px;
    padding: 0.35rem 0.9rem;
    cursor: pointer;
  }
  .globe-tip {
    bottom: auto;
    top: 4.5rem;
    font-weight: 600;
  }
  /* Zona libre del globo: el marcador del avistamiento no sale de aquí (ni bajo la cabecera ni bajo el panel). */
  .sight-box {
    position: absolute;
    inset: 5rem 1.5rem 4.5rem calc(min(42rem, 100% - 2rem) + 3rem);
    pointer-events: none;
  }
  .sight-mark {
    position: absolute;
    left: 0;
    top: 0;
    display: grid;
    justify-items: center;
    gap: 2px;
    font: 600 0.72rem/1 var(--font);
    will-change: transform;
  }
  .sight-mark[hidden] {
    display: none;
  }
  .sight-mark i {
    border: 7px solid transparent;
    border-left-color: var(--focus);
    rotate: var(--a);
    transform-origin: 25% 50%;
  }
  .sight-mark span {
    color: #000;
    background: var(--focus);
    border-radius: 999px;
    padding: 0.15rem 0.4rem;
  }
  /* Móvil: el panel ocupa la parte baja; los avisos van al hueco del globo. */
  @media (max-width: 640px), (max-width: 1023px) and (orientation: portrait) {
    .sight-box {
      inset: 11.5rem 1rem calc(38dvh + 4.5rem) 1rem;
    }
    :global(.panel-off) .sight-box {
      bottom: 7.5rem;
    }
    .globe-msg,
    .globe-caption {
      bottom: auto;
      top: 30dvh;
      width: max-content;
      max-width: 90vw;
      text-align: center;
    }
  }
  .globe-debug {
    position: absolute;
    right: 1rem;
    bottom: 4rem;
    margin: 0;
    font: 0.72rem/1.3 ui-monospace, monospace;
    background: rgb(0 0 0 / 70%);
    color: #9fe;
    padding: 0.5rem 0.75rem;
    border-radius: 6px;
    pointer-events: none;
  }
</style>
