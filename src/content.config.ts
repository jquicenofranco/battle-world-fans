// SPDX-License-Identifier: AGPL-3.0-or-later
// Esquemas de contenido (specs/features/F04-contenido). Si un dato no cumple, el build falla (CNT-001).
import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const view = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  alt: z.number().min(50).max(4e7),
  heading: z.number(),
  pitch: z.number().min(0).max(85),
});
const hex = z.string().regex(/^#[0-9a-f]{6}$/i, 'color hexadecimal #rrggbb');

const domains = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/domains' }),
  schema: z.object({
    number: z.string(),
    name: z.string(),
    region: z.enum([
      'norte-extremo',
      'norte',
      'centro',
      'sur',
      'escudo',
      'mas-alla',
      'islas',
      'cielo',
      'orbita',
    ]),
    status: z.enum(['gobernado', 'sin-gobierno', 'fuera-de-doom', 'destruido']),
    rulers: z.array(z.object({ name: z.string(), period: z.enum(['inicio', 'final', 'toda']) })),
    inhabitants: z.array(z.string()),
    originReality: z.string().optional(),
    series: z.array(z.string()),
    parent: reference('domains').optional(),
    layer: z.enum(['superficie', 'subterraneo', 'cielo', 'orbita']).default('superficie'),
    camera: view.optional(),
    palette: z.object({ primary: hex, accent: hex }),
    fx: z
      .array(
        z.enum([
          'niebla',
          'gamma',
          'lava',
          'nieve',
          'energia',
          'colmenas',
          'neon',
          'rayos',
          'cupula',
        ]),
      )
      .default([]),
    clouds: z.number().min(0).max(1).default(0.4),
    lifeDensity: z.number().min(0).max(1).default(0.3),
    spoilers: z.boolean().default(false),
    verified: z.boolean().default(false),
  }),
});

const places = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/places' }),
  schema: z.object({
    name: z.string(),
    domain: reference('domains'),
    kind: z.enum(['capital', 'ciudad', 'hito', 'fortaleza', 'ruina', 'puerto', 'subterraneo']),
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
    model: z.string().optional(),
    minAltitude: z.number().default(0),
    // «Volar aquí» propio (lat,lon,alt,rumbo,inclinación) para hitos que flotan o muy altos
    vista: z
      .string()
      .regex(/^-?[\d.]+,-?[\d.]+,\d+,\d+,\d+$/)
      .optional(),
    importance: z.number().int().min(1).max(5),
  }),
});

const characters = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/characters' }),
  // Sin campo de imagen a propósito (C-012).
  schema: z.object({
    name: z.string(),
    domains: z.array(reference('domains')),
    role: z.string(),
    summary: z.string().max(400),
  }),
});

export const collections = { domains, places, characters };
