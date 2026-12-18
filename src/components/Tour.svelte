<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- CIN-003: selector de recorridos guiados. El secuenciador vive en GlobeApp. -->
<script lang="ts">
import tours from '../data/tours.json';
import { $tour as tour } from '../stores';

let open = $state(false);
</script>

<div class="tour">
  {#if $tour}
    <button type="button" onclick={() => tour.set(null)}>Detener recorrido</button>
  {:else}
    <button type="button" aria-expanded={open} aria-controls="tours" onclick={() => (open = !open)}>Recorridos</button>
    {#if open}
      <ul id="tours">
        {#each tours.tours as t}
          <li><button type="button" onclick={() => ((open = false), tour.set(t.id))}>{t.name}</button></li>
        {/each}
      </ul>
    {/if}
  {/if}
</div>

<style>
  .tour {
    position: relative;
  }
  button {
    font: inherit;
    color: var(--fg);
    background: rgb(0 0 0 / 30%);
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 0.35rem 0.8rem;
    cursor: pointer;
  }
  ul {
    position: absolute;
    right: 0;
    top: calc(100% + 0.4rem);
    list-style: none;
    margin: 0;
    padding: 0.4rem;
    background: #0c101c;
    border: 1px solid var(--line);
    border-radius: 10px;
    z-index: 10;
    min-width: 14rem;
  }
  ul button {
    width: 100%;
    text-align: left;
    border: 0;
    border-radius: 6px;
    background: none;
  }
  ul button:hover {
    background: rgb(255 255 255 / 10%);
  }
  /* Dentro del menú compacto: a todo el ancho y como acordeón. */
  @media (max-width: 1023px) {
    .tour {
      grid-column: 1 / -1;
    }
    .tour > button {
      width: 100%;
      text-align: left;
      border-radius: 10px;
    }
    ul {
      position: static;
      min-width: 0;
      margin-top: 0.4rem;
    }
  }
</style>
