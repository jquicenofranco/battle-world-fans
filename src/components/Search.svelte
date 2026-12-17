<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Buscador de dominios y personajes (F04): combobox accesible, funciona sin el globo. -->
<script lang="ts">
import { navigate } from 'astro:transitions/client';

type Item = { label: string; href: string; kind: string };
let { items }: { items: Item[] } = $props();
let q = $state('');
let active = $state(0);
let open = $state(false);
const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
const results = $derived(
  q.trim() ? items.filter((i) => norm(i.label).includes(norm(q.trim()))).slice(0, 8) : [],
);

function go(i: Item | undefined) {
  if (!i) return;
  q = '';
  open = false;
  navigate(i.href);
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') active = Math.min(active + 1, results.length - 1);
  else if (e.key === 'ArrowUp') active = Math.max(active - 1, 0);
  else if (e.key === 'Enter') go(results[active]);
  else if (e.key === 'Escape') open = false;
  else return;
  e.preventDefault();
}
</script>

<div class="search">
  <label for="buscar" class="sr-only">Buscar dominio o personaje</label>
  <input
    id="buscar"
    type="search"
    placeholder="Buscar dominio o personaje…"
    autocomplete="off"
    role="combobox"
    aria-expanded={open && results.length > 0}
    aria-controls="buscar-lista"
    aria-activedescendant={results.length ? `res-${active}` : undefined}
    bind:value={q}
    oninput={() => ((open = true), (active = 0))}
    onkeydown={onKey}
    onblur={() => setTimeout(() => (open = false), 150)}
  />
  {#if open && results.length}
    <ul id="buscar-lista" role="listbox">
      {#each results as r, i}
        <li id="res-{i}" role="option" aria-selected={i === active}>
          <a href={r.href} onclick={(e) => (e.preventDefault(), go(r))}>{r.label} <small>{r.kind}</small></a>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .search {
    position: relative;
    width: min(20rem, 50vw);
  }
  input {
    width: 100%;
    font: inherit;
    padding: 0.4rem 0.75rem;
    border-radius: 999px;
    border: 1px solid var(--line);
    background: rgb(0 0 0 / 30%);
    color: var(--fg);
  }
  input:focus-visible {
    outline: 3px solid var(--focus);
  }
  ul {
    position: absolute;
    top: calc(100% + 0.35rem);
    left: 0;
    right: 0;
    list-style: none;
    margin: 0;
    padding: 0.25rem;
    background: #0c101c;
    border: 1px solid var(--line);
    border-radius: 10px;
    z-index: 10;
  }
  li a {
    display: flex;
    justify-content: space-between;
    padding: 0.4rem 0.6rem;
    border-radius: 6px;
    color: var(--fg);
    text-decoration: none;
  }
  li[aria-selected='true'] a,
  li a:hover {
    background: rgb(255 255 255 / 10%);
  }
  small {
    color: var(--muted);
  }
</style>
