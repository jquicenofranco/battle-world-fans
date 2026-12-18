<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Buscador (F04, CNT-040): nombres al instante y, desde 3 letras, texto completo con Pagefind. -->
<script lang="ts">
import { navigate } from 'astro:transitions/client';
import { href, stripBase } from '../lib/site';

type Item = { label: string; href: string; kind: string; excerpt?: string[] };
type PfData = { url: string; excerpt: string; meta: { title?: string } };
type Pagefind = { search: (q: string) => Promise<{ results: { data: () => Promise<PfData> }[] }> };
let { items }: { items: Item[] } = $props();
let q = $state('');
let active = $state(0);
let open = $state(false);
let full: Item[] = $state([]);
const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
const names = $derived(
  q.trim()
    ? // también por tipo: «ciudad» lista todas las ciudades
      items.filter((i) => norm(`${i.label} ${i.kind}`).includes(norm(q.trim()))).slice(0, 12)
    : [],
);
const results = $derived([...names, ...full]);

const KIND: Record<string, string> = {
  dominios: 'dominio',
  personajes: 'personaje',
  lugares: 'lugar',
};
// pagefind.js solo existe en el build (dist/pagefind); si falta (dev), queda la búsqueda por nombre.
let pagefind: Promise<Pagefind | null> | undefined;
// El extracto trae <mark>: se parte por ahí y cada trozo pasa a texto plano (sin HTML ajeno).
const toText = (html: string) =>
  new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '';

$effect(() => {
  const query = q.trim();
  full = [];
  if (query.length < 3) return;
  pagefind ??= import(/* @vite-ignore */ href('/pagefind/pagefind.js')).catch(() => null);
  pagefind
    .then((pf) => pf?.search(query))
    .then((r) => Promise.all((r?.results ?? []).slice(0, 13).map((x) => x.data())))
    .then((data) => {
      if (query !== q.trim()) return;
      full = data
        .map((d) => {
          const path = stripBase(d.url).replace(/\/$/, ''); // Pagefind ya trae la ruta base
          return {
            label: d.meta.title ?? path,
            href: href(path),
            kind: KIND[path.split('/')[1]] ?? '',
            excerpt: d.excerpt.split(/<\/?mark>/).map(toText),
          };
        })
        .filter((f) => !names.some((n) => n.href === f.href))
        .slice(0, 5);
    })
    .catch(() => {});
});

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
  <label for="buscar" class="sr-only">Buscar dominio, lugar o personaje</label>
  <input
    id="buscar"
    type="search"
    placeholder="Buscar dominio, lugar o personaje…"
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
    <!-- el foco se queda en el campo: un clic lento no cierra la lista antes de llegar -->
    <ul id="buscar-lista" role="listbox" onmousedown={(e) => e.preventDefault()}>
      {#each results as r, i}
        <li id="res-{i}" role="option" aria-selected={i === active}>
          <a href={r.href} onclick={(e) => (e.preventDefault(), go(r))}>
            <span class="row">{r.label} <small>{r.kind}</small></span>
            {#if r.excerpt}
              <span class="excerpt">
                {#each r.excerpt as part, j}{#if j % 2}<mark>{part}</mark>{:else}{part}{/if}{/each}
              </span>
            {/if}
          </a>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .search {
    position: relative;
    flex: 1 1 8rem;
    min-width: 6rem;
    max-width: 18rem;
    margin-inline: auto; /* centrado entre la marca y la navegación */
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
    max-height: 70vh;
    overflow-y: auto;
  }
  li a {
    display: block;
    padding: 0.4rem 0.6rem;
    border-radius: 6px;
    color: var(--fg);
    text-decoration: none;
  }
  .row {
    display: flex;
    justify-content: space-between;
  }
  .excerpt {
    display: block;
    font-size: 0.8rem;
    color: var(--muted);
  }
  mark {
    background: none;
    color: var(--fg);
    font-weight: 600;
  }
  li[aria-selected='true'] a,
  li a:hover {
    background: rgb(255 255 255 / 10%);
  }
  small {
    color: var(--muted);
  }
  /* Móvil: la lista se ancla a la cabecera y ocupa todo el ancho. */
  @media (max-width: 640px) {
    .search {
      position: static;
      min-width: 0;
    }
    ul {
      left: 0.5rem;
      right: 0.5rem;
      top: calc(100% + 0.25rem);
      max-height: 60dvh;
      overflow-y: auto;
    }
  }
</style>
