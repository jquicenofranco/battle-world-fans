<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Demo interactivo: lleva la cámara a cada sitio, pide el gesto y lo marca al detectarlo.
     Avanza el usuario: así ningún vuelo del demo choca con sus gestos (que los interrumpen). -->
<script lang="ts">
import { onMount, tick } from 'svelte';
import { STEPS } from '../data/demo';
import type { CameraView } from '../engine/camera/math';
import { href, stripBase } from '../lib/site';
import {
  $camera as camera,
  $demo as demo,
  $globe as globeRef,
  $engineStatus as status,
  $tour as tour,
} from '../stores';

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const steps = STEPS.filter((s) => !(touch && s.mouseOnly));
let card = $state<HTMLElement>();
let done = $state(''); // texto de «hecho»; vacío = pendiente
let base: CameraView | null = null; // vista tras el vuelo de entrada; null = aún no se evalúa
let marked: Element | null = null;
const step = $derived($demo === null ? undefined : steps[$demo]);
const last = $derived($demo === steps.length - 1);
const cur = () => {
  const i = demo.get();
  return i === null ? undefined : steps[i];
};

function mark(sel?: string) {
  marked?.removeAttribute('data-demo-target');
  const el = sel ? document.querySelector(sel) : null;
  // control dentro del menú plegado (móvil): se resalta el botón del menú
  marked = el?.getClientRects().length
    ? el
    : sel
      ? document.querySelector('[data-demo-menu]')
      : null;
  marked?.setAttribute('data-demo-target', '');
}

async function enter(i: number | null) {
  base = null;
  done = '';
  const root = document.documentElement.classList;
  root.toggle('demo-on', i !== null);
  const s = i === null ? undefined : steps[i];
  mark(s?.target);
  if (!s) {
    // la tarjeta desaparece: el foco pasa al contenido en vez de perderse
    if (card?.contains(document.activeElement)) document.getElementById('contenido')?.focus();
    return;
  }
  root.remove('panel-off'); // móvil: el panel plegado taparía la tarjeta
  tour.set(null);
  if (i === 0) tick().then(() => card?.focus({ preventScroll: true }));
  const g = globeRef.get();
  if (g && s.view) await g.flyTo(s.view);
  if (demo.get() === i) base = g?.getView() ?? null;
}

function go(d: number) {
  const n = (demo.get() ?? 0) + d;
  demo.set(n < steps.length ? Math.max(n, 0) : null);
}

function show() {
  const g = globeRef.get();
  const s = cur();
  if (g && s?.show) g.flyTo(s.show(g.getView()), { duration: 1500 });
}

onMount(() => {
  const offs = [
    demo.listen(enter),
    // el globo arranca tarde en móvil: al estar listo se repite el vuelo del paso
    status.listen((s) => {
      if (s === 'ready' && demo.get() !== null) enter(demo.get());
    }),
    tour.listen((id) => {
      if (id) demo.set(null);
    }),
    camera.listen((v) => {
      if (v && base && !done && cur()?.cam?.(v, base)) done = '✓ ¡Hecho!';
    }),
  ];
  const onPage = () => {
    // ClientRouter vacía las clases de <html> al navegar
    document.documentElement.classList.toggle('demo-on', demo.get() !== null);
    mark(cur()?.target);
    if (!cur()?.route?.test(stripBase(location.pathname))) return;
    done = `✓ Se abrió «${document.querySelector('#contenido h1')?.textContent ?? 'la ficha'}».`;
  };
  const onInput = (e: Event) => {
    const sel = cur()?.input;
    if (sel && (e.target as Element).closest?.(sel)) done = '✓ ¡Hecho!';
  };
  const onClick = (e: MouseEvent) => {
    if ((e.target as Element).closest?.('[data-demo-start]')) demo.set(0);
    // al abrir el menú, el resaltado pasa del botón del menú al control real
    else if (demo.get() !== null) setTimeout(() => mark(cur()?.target), 50);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.defaultPrevented || demo.get() === null) return;
    if (!(e.target as Element).closest?.('dialog')) demo.set(null);
  };
  // el modo órbita (60 s sin tocar) giraría el planeta y daría por hecho «girar»
  const keep = setInterval(() => {
    if (demo.get() !== null) globeRef.get()?.poke();
  }, 30_000);
  document.addEventListener('astro:page-load', onPage);
  document.addEventListener('input', onInput);
  document.addEventListener('click', onClick);
  addEventListener('keydown', onKey);
  return () => {
    for (const off of offs) off();
    clearInterval(keep);
    document.removeEventListener('astro:page-load', onPage);
    document.removeEventListener('input', onInput);
    document.removeEventListener('click', onClick);
    removeEventListener('keydown', onKey);
  };
});
</script>

{#if step}
  <section class="demo" lang="es" bind:this={card} tabindex="-1" aria-labelledby="demo-t" data-globe-keys>
    <p class="top">
      <span>Demo · paso {($demo ?? 0) + 1} de {steps.length}</span>
      <button type="button" onclick={() => demo.set(null)}>Salir<span class="sr-only"> del demo</span></button>
    </p>
    <div aria-live="polite">
      <h2 id="demo-t">{step.title}</h2>
      <p>{touch ? step.touch : step.mouse}</p>
    </div>
    <p class="ok" role="status">{done}</p>
    <p class="nav">
      <button type="button" disabled={$demo === 0} onclick={() => go(-1)}>Anterior</button>
      {#if step.show && $status === 'ready'}<button type="button" onclick={show}>Muéstramelo</button>{/if}
      {#if last}
        <a href={href('/lugares')} onclick={() => demo.set(null)}>Ver las ciudades</a>
        <button type="button" onclick={() => tour.set('capitales')}>Empezar un recorrido</button>
      {/if}
      <button type="button" class="next" onclick={() => go(1)}>
        {last ? 'Terminar' : done || !(step.cam || step.route || step.input) ? 'Siguiente' : 'Saltar paso'}
      </button>
    </p>
    <!-- debajo de los botones: al cambiar el aviso, no se mueven bajo el cursor -->
    {#if $status === 'loading'}
      <p class="note">Cargando el globo 3D…</p>
    {:else if $status !== 'ready'}
      <p class="note">El globo 3D no está activo en este equipo: no verás los vuelos, pero el buscador y las fichas funcionan igual.</p>
    {/if}
  </section>
{/if}

<style>
  .demo {
    position: sticky;
    top: 0;
    z-index: 3;
    margin-bottom: 1rem;
    padding: 0.75rem 1rem;
    background: var(--bg);
    border: 1px solid var(--accent);
    border-radius: 10px;
    outline: none;
  }
  .demo:focus-visible {
    outline: 3px solid var(--focus);
  }
  p {
    margin: 0.35rem 0;
  }
  h2 {
    margin: 0.2rem 0;
    font-size: 1.15rem;
  }
  .top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin: 0;
    font-size: 0.85rem;
    color: var(--muted);
  }
  .note {
    font-size: 0.85rem;
    color: var(--muted);
  }
  .ok {
    min-height: 1.6em;
    color: var(--accent);
    font-weight: 600;
  }
  .nav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0;
  }
  button {
    font: inherit;
    color: var(--fg);
    background: rgb(128 128 128 / 15%);
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 0.35rem 0.8rem;
    cursor: pointer;
  }
  button:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .next {
    margin-left: auto;
    background: var(--focus);
    border-color: var(--focus);
    color: #000;
    font-weight: 600;
  }
</style>
