<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- ADR 0007: Google Analytics solo tras aceptar este aviso. Sin elección o con «Rechazar»
     no sale ninguna petición a Google ni se crea ninguna cookie (C-020, AC-BASE-04). -->
<script lang="ts">
import { onMount } from 'svelte';

interface Props {
  gaId: string;
  text: string;
  accept: string;
  reject: string;
  more: string;
  moreHref: string;
}

const { gaId, text, accept, reject, more, moreHref }: Props = $props();
const KEY = 'bw-analitica';
let open = $state(false);

type W = Window & { dataLayer?: unknown[]; gtag?: (...a: unknown[]) => void };

function load() {
  const w = window as W;
  if (w.gtag) return; // ya cargado en esta visita (la navegación no recarga la página)
  w.dataLayer = w.dataLayer || [];
  // gtag exige pasar el objeto `arguments`, no un array
  w.gtag = function gtag() {
    // biome-ignore lint/complexity/noArguments: formato que espera gtag.js
    w.dataLayer?.push(arguments);
  };
  w.gtag('js', new Date());
  w.gtag('config', gaId);
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
  document.head.append(s);
}

function choose(ok: boolean) {
  localStorage.setItem(KEY, ok ? '1' : '0');
  open = false;
  if (ok) load();
}

onMount(() => {
  const v = localStorage.getItem(KEY);
  if (v === '1') load();
  else if (v === null) open = true;
});
</script>

{#if open}
  <section class="consent" role="region" aria-label="Analítica">
    <p>{text} <a href={moreHref}>{more}</a></p>
    <div>
      <button type="button" onclick={() => choose(false)}>{reject}</button>
      <button type="button" onclick={() => choose(true)}>{accept}</button>
    </div>
  </section>
{/if}

<style>
  .consent {
    position: fixed;
    left: 1rem;
    bottom: 1rem;
    z-index: 20;
    max-width: min(26rem, calc(100vw - 2rem));
    padding: 0.8rem 1rem;
    color: var(--fg);
    background: #0c101c;
    border: 1px solid var(--accent, #7fd1b9);
    border-radius: 10px;
    font-size: 0.9rem;
  }
  p {
    margin: 0 0 0.6rem;
  }
  a {
    color: inherit;
  }
  div {
    display: flex;
    gap: 0.5rem;
    justify-content: flex-end;
  }
  button {
    font: inherit;
    color: var(--fg);
    background: rgb(0 0 0 / 30%);
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 0.35rem 0.9rem;
    cursor: pointer;
  }
</style>
