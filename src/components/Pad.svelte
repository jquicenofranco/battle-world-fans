<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Mando en pantalla: girar, inclinar y acercar sin gestos de dos dedos (WCAG 2.5.1). -->
<script lang="ts">
import { shortestDelta } from '../engine/camera/math';
import { $camera as camera, $caption as caption, $globe as globe, $tour as tour } from '../stores';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const ARROW = 'M19 12a7 7 0 1 1-2-4.9M19 4v4h-4';
let held = 0; // cada pulsación nueva corta la repetición anterior
let spin = $state(false);
let tip = $state(false);
const near = $derived(($camera?.alt ?? Infinity) < 3e6); // desde aquí hay hitos y ciudades que rodear
const tilted = $derived(($camera?.pitch ?? 0) > 30);

// Pista única en táctil: aquí es donde se descubre que se puede girar.
$effect(() => {
  if (!near || !coarse || navigator.webdriver || localStorage.getItem('bw-mando')) return;
  localStorage.setItem('bw-mando', '1');
  tip = true;
  setTimeout(() => (tip = false), 9000);
});

const stop = () => {
  held++;
  spin = false;
};
/** Repite el paso hasta `max` veces, o hasta soltar o tocar el globo. */
async function run(dh: number, dp: number, zoom: number, ms = 250, max = Infinity) {
  const id = ++held;
  tip = false;
  for (
    let i = 0;
    i < max && id === held && (await globe.get()?.orbitBy(dh, dp, zoom, ms)) === 'done';
    i++
  );
  if (id === held) spin = false;
}
/** Mantener pulsado repite; un toque, Enter o Espacio dan un paso. */
function repeat(node: HTMLButtonElement, [dh, zoom]: [number, number]) {
  let on = false;
  node.addEventListener('pointerdown', () => {
    on = true;
    run(dh, 0, zoom);
  });
  for (const t of ['pointerup', 'pointerleave', 'pointercancel'])
    node.addEventListener(t, () => {
      if (!on) return;
      on = false;
      held++; // el paso en curso termina; no se encadena otro
    });
  node.addEventListener('click', (e) => e.detail === 0 && run(dh, 0, zoom, 250, 1)); // teclado
  node.addEventListener('contextmenu', (e) => e.preventDefault()); // pulsación larga en táctil
}
</script>

{#if $globe && !$caption && !$tour}
  <div class="pad" role="group" aria-label="Mover la vista">
    {#if tip}<p class="tip" role="status">Para girar o ver de frente, usa estos botones o desliza dos dedos juntos.</p>{/if}
    {#if near}
      <button type="button" use:repeat={[-15, 1]} aria-label="Girar a la izquierda" title="Girar a la izquierda (Q)"><svg class="flip" viewBox="0 0 24 24" aria-hidden="true"><path d={ARROW} /></svg></button>
      <button type="button" use:repeat={[15, 1]} aria-label="Girar a la derecha" title="Girar a la derecha (E)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={ARROW} /></svg></button>
      <button type="button" aria-pressed={tilted} aria-label="Ver en 3D, de frente" title="Ver de frente o desde arriba"
        onclick={() => run(0, tilted ? -90 : 65 - ($camera?.pitch ?? 0), 1, 600, 1)}>3D</button>
      <button type="button" aria-label="Norte arriba" title="Norte arriba (R)"
        onclick={() => run(shortestDelta($camera?.heading ?? 0, 0), 0, 1, 500, 1)}>
        <svg viewBox="0 0 24 24" aria-hidden="true" style:rotate="{-($camera?.heading ?? 0)}deg"><path class="n" d="M12 3l4 9H8z" /><path d="M12 21l-4-9h8z" /></svg>
      </button>
    {/if}
    <button type="button" class="zoom" use:repeat={[0, 1 / 1.5]} aria-label="Acercar">+</button>
    <button type="button" class="zoom" use:repeat={[0, 1.5]} aria-label="Alejar">−</button>
    {#if near && !reduced}
      <button type="button" class="wide" aria-pressed={spin} aria-label="Dar una vuelta alrededor"
        onclick={() => (spin ? stop() : ((spin = true), run(15, 0, 1, 700, 24)))}>{spin ? 'Parar' : '360°'}</button>
    {/if}
  </div>
{/if}

<style>
  .pad {
    position: absolute;
    right: 1rem;
    top: 50%;
    translate: 0 -50%;
    display: grid;
    grid-template-columns: repeat(2, 2.75rem);
    gap: 0.35rem;
  }
  button {
    height: 2.75rem;
    padding: 0;
    display: grid;
    place-items: center;
    font: 600 1rem/1 var(--font);
    color: var(--fg);
    background: var(--panel);
    backdrop-filter: blur(8px);
    border: 1px solid var(--line);
    border-radius: 0.6rem;
    cursor: pointer;
    touch-action: manipulation; /* toques seguidos en + no amplían la página */
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
  button[aria-pressed='true'] {
    background: var(--focus);
    color: #000;
  }
  .wide {
    grid-column: 1 / -1;
    font-size: 0.8rem;
  }
  svg {
    width: 1.4rem;
    height: 1.4rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
    pointer-events: none;
  }
  .flip {
    scale: -1 1;
  }
  .n {
    fill: var(--focus);
    stroke: var(--focus);
  }
  .tip {
    position: absolute;
    right: calc(100% + 0.5rem);
    top: 0;
    margin: 0;
    width: max-content;
    max-width: 11rem;
    font-size: 0.8rem;
    line-height: 1.3;
    background: #0c101c;
    border: 1px solid var(--focus);
    border-radius: 8px;
    padding: 0.4rem 0.6rem;
    pointer-events: none;
  }
  /* Con ratón la rueda ya acerca: sin + y −. */
  @media (pointer: fine) {
    .zoom {
      display: none;
    }
  }
  /* Panel abajo: el mando es una fila justo encima, al alcance del pulgar y sin tapar lo que se mira. */
  @media (max-width: 640px), (max-width: 1023px) and (orientation: portrait) {
    .pad {
      right: 0.5rem;
      top: auto;
      translate: none;
      bottom: calc(var(--free-b, 45dvh) + 0.5rem);
      grid-template-columns: none;
      grid-auto-flow: column;
      grid-auto-columns: 2.75rem;
    }
    .wide {
      grid-column: auto;
      font-size: 0.75rem;
    }
    .tip {
      right: 0;
      top: auto;
      bottom: calc(100% + 0.5rem);
    }
  }
</style>
