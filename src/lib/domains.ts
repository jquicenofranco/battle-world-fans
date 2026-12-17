// SPDX-License-Identifier: AGPL-3.0-or-later
// Une las fichas (contenido) con el layout del mundo para el motor y la UI.
import { getCollection } from 'astro:content';
import layout from '../data/layout.json';
import type { DomainInfo } from '../engine/Globe';

export const REGION_NAMES: Record<string, string> = {
  'norte-extremo': 'Extremo norte',
  norte: 'Norte',
  centro: 'Centro',
  sur: 'Sur',
  escudo: 'El Escudo',
  'mas-alla': 'Más allá del Escudo',
  islas: 'Islas',
  cielo: 'Cielo',
  orbita: 'Órbita',
};

export const STATUS_NAMES: Record<string, string> = {
  gobernado: 'Gobernado por un barón',
  'sin-gobierno': 'Sin gobierno',
  'fuera-de-doom': 'Fuera del dominio de Doom',
  destruido: 'Destruido',
};

const importance = (r: number) => (r >= 9 ? 5 : r >= 7 ? 4 : r >= 6 ? 3 : r >= 5 ? 2 : 1);

export async function domainInfos(): Promise<DomainInfo[]> {
  const docs = await getCollection('domains');
  return docs.map((d) => {
    const l = layout.domains.find((x) => x.slug === d.id);
    return {
      slug: d.id,
      name: d.data.name,
      lat: l?.lat ?? 0,
      lon: l?.lon ?? 0,
      color: d.data.palette.primary,
      bioma: l?.bioma ?? 'orbita',
      importance: d.id === 'doomstadt' ? 5 : l ? importance(l.r) : 1,
      layer: d.data.layer,
      fx: d.data.fx,
      lifeDensity: d.data.lifeDensity,
    };
  });
}
