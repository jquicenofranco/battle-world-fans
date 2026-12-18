<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Capas y calidad del globo (F04, ATM-031). -->
<script lang="ts">
import {
  type LayerId,
  $layers as layers,
  type Quality,
  $quality as quality,
  $time as time,
} from '../stores';

const hhmm = (h: number) =>
  `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;

const NAMES: Record<LayerId, string> = {
  fronteras: 'Fronteras',
  etiquetas: 'Nombres',
  nubes: 'Nubes',
  vida: 'Tráfico y luces',
  escudo: 'El Escudo',
  noche: 'Luces nocturnas',
  minimapa: 'Minimapa',
  avistamientos: 'Avistamientos',
};
let open = $state(false);
let spoilers = $state(
  typeof localStorage !== 'undefined' && localStorage.getItem('bw-spoilers') === '1',
);
function setSpoilers(v: boolean) {
  spoilers = v;
  localStorage.setItem('bw-spoilers', v ? '1' : '0');
  document.documentElement.classList.toggle('spoilers', v);
}
</script>

<div class="layers">
  <button type="button" aria-expanded={open} aria-controls="capas" onclick={() => (open = !open)}>Capas</button>
  {#if open}
    <fieldset id="capas">
      <legend>Capas del globo</legend>
      {#each Object.entries(NAMES) as [id, name]}
        <label>
          <input
            type="checkbox"
            checked={$layers[id as LayerId]}
            onchange={(e) => layers.setKey(id as LayerId, e.currentTarget.checked)}
          />
          {name}
        </label>
      {/each}
      <label>
        <input type="checkbox" checked={spoilers} onchange={(e) => setSpoilers(e.currentTarget.checked)} />
        Mostrar spoilers
      </label>
      <div class="time" role="group" aria-label="Hora del día">
        <span>Hora (meridiano 0): {hhmm($time.hour)}</span>
        <input
          type="range"
          min="0"
          max="23.99"
          step="0.25"
          aria-label="Hora del día"
          value={$time.hour}
          oninput={(e) => time.set({ ...time.get(), hour: Number(e.currentTarget.value) })}
        />
        <label class="q">
          Ciclo
          <select
            value={String($time.speed)}
            onchange={(e) => time.set({ ...time.get(), speed: Number(e.currentTarget.value) })}
          >
            <option value="0">En pausa</option>
            <option value="1">Normal (10 min por día)</option>
            <option value="10">Rápido (1 min por día)</option>
          </select>
        </label>
      </div>
      <label class="q">
        Calidad
        <select
          value={$quality.profile}
          onchange={(e) => quality.set({ ...quality.get(), profile: e.currentTarget.value as Quality })}
        >
          <option value="auto">Automática ({$quality.applied})</option>
          <option value="alto">Alta</option>
          <option value="medio">Media</option>
          <option value="bajo">Baja</option>
          <option value="minimo">Mínima</option>
        </select>
      </label>
    </fieldset>
  {/if}
</div>

<style>
  .layers {
    position: relative;
  }
  button,
  select {
    font: inherit;
    color: var(--fg);
    background: rgb(0 0 0 / 30%);
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 0.35rem 0.8rem;
    cursor: pointer;
  }
  fieldset {
    position: absolute;
    right: 0;
    top: calc(100% + 0.4rem);
    background: #0c101c;
    border: 1px solid var(--line);
    border-radius: 10px;
    padding: 0.75rem 1rem;
    display: grid;
    gap: 0.35rem;
    min-width: 13rem;
    z-index: 10;
  }
  legend {
    font-weight: 600;
    padding: 0 0.25rem;
  }
  label {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }
  .time {
    display: grid;
    gap: 0.25rem;
    margin-top: 0.4rem;
  }
  .q {
    margin-top: 0.4rem;
    justify-content: space-between;
  }
  /* Dentro del menú compacto: a todo el ancho y como acordeón. */
  @media (max-width: 1023px) {
    .layers {
      grid-column: 1 / -1;
    }
    .layers > button {
      width: 100%;
      text-align: left;
      border-radius: 10px;
    }
    fieldset {
      position: static;
      min-width: 0;
      margin-top: 0.4rem;
    }
    label {
      min-height: 2.5rem;
    }
  }
</style>
