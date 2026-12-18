<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Aviso flotante de un avistamiento. Solo texto: los personajes no se dibujan (C-012). -->
<script lang="ts">
import type { Sight } from '../lib/sightings';
import { href } from '../lib/site';

let {
  sight,
  city,
  reduced,
  onGo,
  onClose,
}: {
  sight: Sight | null;
  city: string;
  reduced: boolean;
  onGo: () => void;
  onClose: () => void;
} = $props();
const PLACE = {
  azotea: 'en una azotea',
  tejado: 'en lo alto de un tejado',
  calle: 'en un cruce de calles',
  parque: 'en un parque',
};
const GONE = {
  azotea: 'Se fue volando',
  tejado: 'Se fue volando',
  calle: 'Salió corriendo',
  parque: 'Salió corriendo',
};
const msg = $derived(
  !sight
    ? ''
    : sight.phase === 'buscando'
      ? `Se ha visto a ${sight.name} ${PLACE[sight.where]} de ${city}. Tienes un minuto para acercarte.`
      : sight.phase === 'encontrado'
        ? `¡Encontraste a ${sight.name}! ${reduced ? 'Desapareció' : GONE[sight.where]} en cuanto te acercaste.`
        : `${sight.name} se esfumó antes de que llegaras. Ya aparecerá alguien más.`,
);
const secs = $derived(Math.ceil(sight?.left ?? 0));
const hunting = $derived(sight?.phase === 'buscando');
</script>

<!-- El párrafo role="status" está siempre en el DOM (vacío sin avistamiento) y solo cambia con la fase:
     el lector de pantalla no oye la cuenta atrás. -->
<div class="sight" class:off={!sight}>
  {#if sight}
    <p class="top" aria-hidden="true">
      <span>Avistamiento</span>
      {#if hunting}<span class="clock" class:late={secs <= 10}>0:{String(secs).padStart(2, '0')}</span>{/if}
    </p>
  {/if}
  <p class="msg" role="status">{msg}</p>
  {#if sight}
    {#if hunting}
      <p class="hint">Sigue el haz de luz o pulsa «Llévame cerca».</p>
      <div class="bar" aria-hidden="true"><i style:width="{(sight.left / 60) * 100}%"></i></div>
    {/if}
    <div class="acts">
      {#if hunting}<button type="button" class="go" onclick={onGo}>Llévame cerca</button>{/if}
      {#if sight.phase === 'encontrado' && sight.slug}<a href={href(`/personajes/${sight.slug}`)}>Ver su ficha</a>{/if}
      <button type="button" class="x" aria-label="Cerrar avistamiento" onclick={onClose}>×</button>
    </div>
  {/if}
</div>

<style>
  .sight {
    position: absolute;
    right: 1rem;
    top: 4.75rem;
    width: min(19rem, calc(100vw - 2rem));
    padding: 0.7rem 0.9rem;
    display: grid;
    gap: 0.4rem;
    font-size: 0.92rem;
    line-height: 1.4;
    background: #0c101c;
    border: 1px solid var(--focus);
    border-radius: 12px;
    box-shadow: 0 8px 24px rgb(0 0 0 / 45%);
  }
  /* movimiento reducido: la regla global anula la animación */
  .sight:not(.off) {
    animation: in 0.25s ease-out;
  }
  @keyframes in {
    from {
      opacity: 0;
      transform: translateY(-6px);
    }
  }
  .off {
    width: 1px;
    height: 1px;
    padding: 0;
    border: 0;
    overflow: hidden;
    clip-path: inset(50%);
  }
  p {
    margin: 0;
  }
  .top {
    display: flex;
    justify-content: space-between;
    font-size: 0.75rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--focus);
  }
  .clock {
    font-variant-numeric: tabular-nums;
    color: var(--fg);
  }
  .clock.late {
    color: #ff9d8a;
  }
  .hint {
    font-size: 0.82rem;
    color: var(--muted);
  }
  .bar {
    height: 3px;
    border-radius: 3px;
    background: var(--line);
    overflow: hidden;
  }
  .bar i {
    display: block;
    height: 100%;
    background: var(--focus);
  }
  .acts {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    justify-content: flex-end;
  }
  .acts a {
    margin-right: auto;
  }
  button {
    font: inherit;
    min-height: 2.75rem;
    color: var(--fg);
    background: rgb(0 0 0 / 30%);
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 0 0.9rem;
    cursor: pointer;
  }
  .go {
    color: #000;
    background: var(--focus);
    border: 0;
    margin-right: auto;
    font-weight: 600;
  }
  .x {
    width: 2.75rem;
    padding: 0;
    font-size: 1.2rem;
    line-height: 1;
  }
  @media (max-width: 640px), (max-width: 1023px) and (orientation: portrait) {
    .sight:not(.off) {
      top: 4rem;
      left: 0.5rem;
      right: 0.5rem;
      width: auto;
      padding: 0.5rem 0.7rem;
      gap: 0.3rem;
    }
    .hint {
      display: none;
    }
  }
</style>
