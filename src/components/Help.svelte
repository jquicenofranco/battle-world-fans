<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Ayuda de navegación: cómo moverse por el globo (ratón, táctil, teclado) y cómo explorar.
     Se abre con el botón «Ayuda» o la tecla «?». En la primera visita sale un aviso que apunta aquí. -->
<script lang="ts">
import { onMount } from 'svelte';
import { $demo as demo } from '../stores';

let dialog: HTMLDialogElement;
let hint = $state(false);

function openHelp() {
  hint = false;
  localStorage.setItem('bw-ayuda', '1');
  dialog.showModal();
}

function startDemo() {
  hint = false;
  localStorage.setItem('bw-ayuda', '1');
  dialog.close();
  demo.set(0);
}

onMount(() => {
  if (!localStorage.getItem('bw-ayuda') && !navigator.webdriver) {
    hint = true;
    setTimeout(() => (hint = false), 15_000);
  }
  const onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (e.key !== '?' || t.closest('input, textarea, select, [contenteditable]')) return;
    e.preventDefault();
    openHelp();
  };
  addEventListener('keydown', onKey);
  return () => removeEventListener('keydown', onKey);
});
</script>

<div class="help">
  <button type="button" class="q" onclick={openHelp} aria-haspopup="dialog" aria-label="Ayuda" title="Cómo moverse (tecla ?)">?</button>
  {#if hint}
    <p class="hint" role="status">
      ¿Primera vez? <button type="button" class="go" onclick={startDemo}>Ver el demo</button> o pulsa <strong>?</strong> para ver los controles.
      <button type="button" class="x" aria-label="Cerrar aviso" onclick={() => { hint = false; localStorage.setItem('bw-ayuda', '1'); }}>×</button>
    </p>
  {/if}
</div>

<dialog bind:this={dialog} aria-labelledby="ayuda-titulo" onclick={(e) => e.target === dialog && dialog.close()}>
  <form method="dialog" class="top"><button type="submit" class="x" aria-label="Cerrar ayuda">×</button></form>
  <h2 id="ayuda-titulo">Cómo moverse por Battleworld</h2>
  <p><button type="button" class="go" onclick={startDemo}>Ver el demo interactivo (2 min)</button> Te enseña a moverte, acercarte y buscar, paso a paso.</p>

  <h3>Con ratón</h3>
  <dl>
    <dt>Arrastrar</dt><dd>mover el planeta</dd>
    <dt>Rueda</dt><dd>acercar y alejar</dd>
    <dt>Botón derecho + arrastrar (o Mayús + arrastrar)</dt><dd>girar e inclinar la vista</dd>
    <dt>Botones de la derecha</dt><dd>girar, ver en 3D, norte y dar una vuelta</dd>
    <dt>Doble clic</dt><dd>acercarse a ese punto</dd>
    <dt>Clic en un dominio o en su nombre</dt><dd>abrir su ficha</dd>
  </dl>

  <h3>En pantalla táctil</h3>
  <dl>
    <dt>Un dedo</dt><dd>mover el planeta</dd>
    <dt>Pellizcar</dt><dd>acercar y alejar</dd>
    <dt>Dos dedos juntos, hacia un lado</dt><dd>girar alrededor de lo que miras</dd>
    <dt>Dos dedos juntos, hacia arriba o abajo</dt><dd>inclinar: ver de frente o desde arriba</dd>
    <dt>Botones de la derecha</dt><dd>girar, 3D, acercar, norte y dar una vuelta, sin gestos</dd>
    <dt>Tocar un nombre</dt><dd>abrir su ficha</dd>
  </dl>

  <h3>Con teclado</h3>
  <dl>
    <dt><kbd>←</kbd> <kbd>↑</kbd> <kbd>→</kbd> <kbd>↓</kbd></dt><dd>moverse</dd>
    <dt><kbd>+</kbd> <kbd>−</kbd></dt><dd>acercar y alejar</dd>
    <dt><kbd>Q</kbd> <kbd>E</kbd></dt><dd>girar alrededor de lo que miras</dd>
    <dt><kbd>Mayús</kbd> + <kbd>↑</kbd> <kbd>↓</kbd></dt><dd>inclinar la vista</dd>
    <dt><kbd>R</kbd></dt><dd>volver a mirar al norte</dd>
    <dt><kbd>?</kbd></dt><dd>abrir esta ayuda</dd>
    <dt><kbd>Esc</kbd></dt><dd>cerrar ventanas y saltar la intro</dd>
  </dl>

  <h3>Para explorar</h3>
  <ul>
    <li><strong>Buscador</strong> (arriba): escribe un dominio, lugar o personaje, o cualquier palabra de sus fichas.</li>
    <li><strong>Dominios</strong> y <strong>Personajes</strong>: listas completas; cada ficha tiene «Volar aquí».</li>
    <li><strong>Recorridos</strong>: viajes guiados que vuelan solos de un dominio a otro.</li>
    <li><strong>Capas</strong>: fronteras, nombres, nubes, luces, hora del día, spoilers y calidad gráfica.</li>
    <li><strong>Minimapa</strong> (abajo a la derecha): clic en cualquier punto para volar allí.</li>
    <li><strong>Avistamientos</strong>: de vez en cuando se ve a alguien en una ciudad; tienes un minuto para seguir el haz de luz hasta él. Se apagan en «Capas».</li>
    <li>Acércate a menos de 400 km para ver los <strong>lugares destacados</strong> y sus edificios en 3D.</li>
  </ul>

  <form method="dialog"><button type="submit">Entendido</button></form>
</dialog>

<style>
  .help {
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
  .q {
    font-weight: 700;
    width: 2.75rem;
    padding: 0.35rem 0;
  }
  .go {
    color: #000;
    background: var(--focus);
    border-color: var(--focus);
    font-weight: 600;
  }
  .top {
    float: right;
    margin: -0.4rem -0.6rem 0 0;
  }
  .hint {
    position: absolute;
    right: 0;
    top: calc(100% + 0.5rem);
    width: 15rem;
    margin: 0;
    padding: 0.6rem 2rem 0.6rem 0.8rem;
    background: #0c101c;
    border: 1px solid var(--accent, #7fd1b9);
    border-radius: 10px;
    font-size: 0.9rem;
    z-index: 10;
  }
  .x {
    position: absolute;
    top: 0.25rem;
    right: 0.3rem;
    border: none;
    background: none;
    padding: 0.1rem 0.4rem;
  }
  dialog {
    max-width: min(36rem, 92vw);
    max-height: 85vh;
    overflow: hidden auto;
    color: var(--fg);
    background: #0c101c;
    border: 1px solid var(--line);
    border-radius: 12px;
    padding: 1.2rem 1.5rem;
  }
  dialog::backdrop {
    background: rgb(0 0 0 / 55%);
  }
  h2 {
    margin: 0 0 0.5rem;
    font-size: 1.25rem;
  }
  h3 {
    margin: 1rem 0 0.3rem;
    font-size: 1rem;
  }
  dl {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
    gap: 0.25rem 1rem;
    margin: 0;
  }
  dt {
    font-weight: 600;
  }
  dd {
    margin: 0;
  }
  ul {
    margin: 0;
    padding-left: 1.2rem;
    display: grid;
    gap: 0.3rem;
  }
  kbd {
    font: inherit;
    font-size: 0.85em;
    border: 1px solid var(--line);
    border-radius: 4px;
    padding: 0 0.3rem;
  }
  form {
    margin-top: 1rem;
    text-align: right;
  }
</style>
