<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Isla del globo: persiste entre páginas (ARQ-01) y sincroniza URL ↔ motor (ARQ-02). -->
<script lang="ts">
import { navigate } from 'astro:transitions/client';
import { onMount } from 'svelte';
import tours from '../data/tours.json';
import { type CameraView, formatHash, parseHash, viewForBBox } from '../engine/camera/math';
import type { DomainInfo, Globe, PlaceInfo } from '../engine/Globe';
import { href, stripBase } from '../lib/site';
import {
  $camera as camera,
  $caption as caption,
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

let {
  domains,
  places = [],
  tilesBaseUrl,
}: { domains: DomainInfo[]; places?: PlaceInfo[]; tilesBaseUrl: string } = $props();

let canvas: HTMLCanvasElement;
let labelsRoot: HTMLDivElement;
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
  const place = document.querySelector<HTMLElement>('[data-fly]')?.dataset.fly;
  const pv = place ? parseHash(`#${place}`) : null;
  if (globe && fly && pv) return void globe.flyTo(pv);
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
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const params = new URLSearchParams(location.search);
  // leer el hash antes de arrancar: el bucle del motor lo reescribe en el primer frame
  const fromHash = parseHash(location.hash);
  const start = async () => {
    try {
      const { Globe } = await import('../engine/Globe');
      if (disposed) return;
      globe = await Globe.init({
        canvas,
        labelsRoot,
        tilesBaseUrl,
        domains,
        places,
        reducedMotion: reduced,
        allowSoftware: localStorage.getItem('bw-3d') === '1' || params.get('3d') === 'forzar',
        quality: (params.get('calidad') as 'alto' | 'medio' | 'bajo' | 'minimo' | null) ?? 'auto',
        onCamera: (v) => {
          camera.set(v);
          history.replaceState(history.state, '', formatHash(v));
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
  } else start();
  enable3d = () => {
    localStorage.setItem('bw-3d', '1');
    status.set('loading');
    start();
  };
  const onPage = () => syncRoute(true);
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
    for (const ev of WAKE) removeEventListener(ev, go);
    document.removeEventListener('astro:page-load', onPage);
    removeEventListener('popstate', onPop);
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
  <img class="globe-poster" src={href('/planeta.webp')} alt="" width="720" height="732" fetchpriority="high" />
{/if}
<canvas bind:this={canvas} class="globe-canvas" class:ready={$status === 'ready'} aria-label="Globo 3D de Battleworld. Arrastra para girar, rueda para acercar; flechas, + y − con el teclado."></canvas>
<div bind:this={labelsRoot} class="globe-labels" aria-hidden="true"></div>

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
  /* Móvil: el panel ocupa la parte baja; los avisos van al hueco del globo. */
  @media (max-width: 640px), (max-width: 1023px) and (orientation: portrait) {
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
