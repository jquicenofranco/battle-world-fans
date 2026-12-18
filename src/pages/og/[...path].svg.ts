// SPDX-License-Identifier: AGPL-3.0-or-later
// CIN-020: tarjetas para compartir (1200×630) con una captura del globo propio de fondo
// (scripts/og-capturas.mjs) y la paleta de cada ficha: nada de arte oficial. El build las pasa a PNG
// (scripts/og.mjs); esta ruta da el SVG de partida. Sin captura, queda el planeta dibujado.

import { getCollection, getEntry } from 'astro:content';
import type { APIRoute } from 'astro';
import { REGION_NAMES, STATUS_NAMES } from '../../lib/domains';
import { SITE_NAME } from '../../lib/site';

interface Card {
  kicker: string;
  title: string;
  subtitle: string;
  primary: string;
  accent: string;
  /** Nombre de la captura en src/assets/og/ (dominio o lugar). */
  shot?: string | undefined;
}

const SHOTS = import.meta.glob<string>('../../assets/og/*.webp', {
  eager: true,
  query: '?inline',
  import: 'default',
});
const shotUri = (name?: string) => (name && SHOTS[`../../assets/og/${name}.webp`]) || null;

export async function getStaticPaths() {
  const domains = await getCollection('domains');
  const characters = await getCollection('characters');
  const cards: { params: { path: string }; props: Card }[] = [
    {
      params: { path: 'default' },
      props: {
        kicker: 'Atlas interactivo de fans',
        title: 'Battleworld Atlas',
        subtitle: 'Un globo 3D para recorrer los dominios del planeta mosaico.',
        primary: '#1d4e89',
        accent: '#7fd1b9',
      },
    },
    ...domains.map((d) => ({
      params: { path: `dominios/${d.id}` },
      props: {
        kicker: `Dominio ${d.data.number} · ${REGION_NAMES[d.data.region]}`,
        title: d.data.name,
        subtitle: STATUS_NAMES[d.data.status] ?? '',
        ...d.data.palette,
        shot: d.id,
      },
    })),
  ];
  for (const c of characters) {
    const first = c.data.domains[0];
    const home = first ? await getEntry(first) : undefined;
    cards.push({
      params: { path: `personajes/${c.id}` },
      props: {
        kicker: 'Personaje',
        title: c.data.name,
        subtitle: c.data.role,
        primary: home?.data.palette.primary ?? '#1d4e89',
        accent: home?.data.palette.accent ?? '#7fd1b9',
        shot: home?.id,
      },
    });
  }
  for (const p of await getCollection('places')) {
    const home = await getEntry(p.data.domain);
    cards.push({
      params: { path: `lugares/${p.id}` },
      props: {
        kicker: 'Lugar',
        title: p.data.name,
        subtitle: home ? `En ${home.data.name}` : '',
        shot: p.id,
        primary: home?.data.palette.primary ?? '#1d4e89',
        accent: home?.data.palette.accent ?? '#7fd1b9',
      },
    });
  }
  return cards;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Parte el texto en líneas de como mucho `max` caracteres (por palabras). */
function wrap(text: string, max: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    const last = lines.at(-1);
    if (last !== undefined && `${last} ${word}`.length <= max)
      lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

function cardSvg({ kicker, title, subtitle, primary, accent, shot }: Card): string {
  const img = shotUri(shot);
  const titleLines = title.length > 16 ? wrap(title, Math.ceil(title.length / 2) + 3) : [title];
  const size = Math.min(96, Math.floor(1150 / Math.max(...titleLines.map((l) => l.length))));
  const subLines = wrap(subtitle, 44).slice(0, 2);
  const titleTop = 250 - (titleLines.length - 1) * size * 0.55;
  const subTop = titleTop + (titleLines.length - 1) * size * 1.05 + 70;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<defs>
<radialGradient id="p" cx="0.35" cy="0.35" r="0.75">
<stop offset="0" stop-color="${accent}"/><stop offset="0.45" stop-color="${primary}"/><stop offset="1" stop-color="#05070d"/>
</radialGradient>
<radialGradient id="h" r="0.5"><stop offset="0.8" stop-color="${accent}" stop-opacity="0.35"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></radialGradient>
</defs>
<rect width="1200" height="630" fill="#05070d"/>
${
  img
    ? `<image href="${img}" x="560" y="0" width="640" height="630" preserveAspectRatio="xMidYMid slice"/>
<linearGradient id="f"><stop offset="0" stop-color="#05070d"/><stop offset="1" stop-color="#05070d" stop-opacity="0"/></linearGradient>
<rect x="560" width="260" height="630" fill="url(#f)"/>`
    : `<circle cx="1110" cy="315" r="330" fill="url(#h)"/>
<circle cx="1110" cy="315" r="280" fill="url(#p)"/>
<ellipse cx="1110" cy="315" rx="400" ry="70" fill="none" stroke="${accent}" stroke-opacity="0.5" stroke-width="2" transform="rotate(-18 1110 315)"/>`
}
<rect x="80" y="120" width="56" height="8" rx="4" fill="${accent}"/>
<g font-family="'Inter Variable', system-ui, sans-serif" fill="#e8ecf4">
<text x="80" y="170" font-size="30" fill="#a9b3c6">${esc(kicker)}</text>
${titleLines.map((l, i) => `<text x="80" y="${titleTop + i * size * 1.05 + size * 0.75}" font-size="${size}" font-weight="750">${esc(l)}</text>`).join('\n')}
${subLines.map((l, i) => `<text x="80" y="${subTop + i * 40 + size * 0.75}" font-size="30">${esc(l)}</text>`).join('\n')}
<text x="80" y="540" font-size="26" font-weight="600">${esc(SITE_NAME)}</text>
<text x="80" y="578" font-size="22" fill="#a9b3c6">Sitio de fans no oficial · Todo el arte es original</text>
</g>
</svg>`;
}

export const GET: APIRoute = ({ props }) =>
  new Response(cardSvg(props as Card), { headers: { 'Content-Type': 'image/svg+xml' } });
