<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- CIN-010: minimapa equirectangular con la vista actual; clic → vuelo a ese punto. -->
<script lang="ts">
import { onMount } from 'svelte';
import { $camera as camera } from '../stores';

let {
  url,
  colors,
  onGo,
}: { url: string; colors: Record<string, string>; onGo: (lat: number, lon: number) => void } =
  $props();
let paths = $state<{ d: string; c: string }[]>([]);
const W = 240;
const H = 120;
const px = (lon: number, lat: number) =>
  `${(((lon + 180) / 360) * W).toFixed(1)},${(((90 - lat) / 180) * H).toFixed(1)}`;

onMount(async () => {
  const gj = await fetch(url).then((r) => r.json());
  paths = gj.features.map(
    (f: {
      properties: { slug: string };
      geometry: { type: string; coordinates: number[][][] | number[][][][] };
    }) => {
      const polys = (
        f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
      ) as number[][][][];
      const d = polys
        .map((p) =>
          p
            .map((ring) => `M${ring.map(([x, y]) => px(x as number, y as number)).join('L')}Z`)
            .join(''),
        )
        .join('');
      return { d, c: colors[f.properties.slug] ?? '#888' };
    },
  );
});

function click(e: MouseEvent) {
  const r = (e.currentTarget as SVGElement).getBoundingClientRect();
  const lon = ((e.clientX - r.left) / r.width) * 360 - 180;
  const lat = 90 - ((e.clientY - r.top) / r.height) * 180;
  onGo(lat, lon);
}
</script>

<!-- Atajo solo de ratón: el mismo destino se alcanza con el buscador y el teclado del globo. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<svg class="minimap" viewBox="0 0 {W} {H}" aria-hidden="true" onclick={click}>
  <rect width={W} height={H} fill="#0a1a33" />
  {#each paths as p}
    <path d={p.d} fill={p.c} fill-opacity="0.55" stroke="#000" stroke-width="0.3" />
  {/each}
  {#if $camera}
    {@const [x, y] = px($camera.lon, $camera.lat).split(',').map(Number)}
    <circle cx={x} cy={y} r={Math.max(2, Math.min(14, $camera.alt / 1e6))} fill="none" stroke="#ffd166" stroke-width="1.2" />
    <circle cx={x} cy={y} r="1.3" fill="#ffd166" />
  {/if}
</svg>

<style>
  .minimap {
    position: absolute;
    right: 1rem;
    bottom: 3.5rem;
    width: 240px;
    height: 120px;
    border: 1px solid var(--line);
    border-radius: 8px;
    cursor: crosshair;
    background: #0a1a33;
  }
  @media (max-width: 640px), (max-width: 1023px) and (orientation: portrait) {
    .minimap {
      display: none;
    }
  }
</style>
