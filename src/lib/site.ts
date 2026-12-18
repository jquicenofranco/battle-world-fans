// SPDX-License-Identifier: AGPL-3.0-or-later

export const SITE_NAME = 'Battleworld Atlas: un proyecto de fans';

/** Texto literal exigido por la constitución (C-016). No editar sin cambiar la spec. */
export const LEGAL_NOTICE =
  'Sitio de fans no oficial y sin ánimo de lucro. Sin afiliación con Marvel Entertainment ni The Walt Disney Company. Todos los personajes, nombres y conceptos pertenecen a sus respectivos dueños. Todo el arte de este sitio es original.';

/** Contacto para solicitudes de retiro (C-017, decisión Q1). */
export const TAKEDOWN_EMAIL = 'juan_camilo_quiceno@hotmail.com';

/** Servidor de teselas: el contenedor `tiles` en desarrollo (ADR 0003). */
export const TILES_URL: string = import.meta.env?.PUBLIC_TILES_URL ?? 'http://localhost:8090'; // env ausente fuera de Vite (Playwright)

/** ID de medición de Google Analytics (ADR 0007). Vacío en local y en las pruebas: sin aviso ni GA. */
export const GA_ID: string = import.meta.env?.PUBLIC_GA_ID ?? '';

/** Ruta base: vacía en local, «/battle-world-fans» en GitHub Pages (BASE_PATH al compilar). */
export const BASE: string = (import.meta.env?.BASE_URL ?? '/').replace(/\/$/, '');
/** Enlace interno con la ruta base delante. */
export const href = (p: string) => BASE + p;
/** Quita la ruta base de un pathname para comparar rutas. */
export const stripBase = (p: string) => (p.startsWith(BASE) ? p.slice(BASE.length) : p) || '/';

/** Fuente de los datos de dominios y personajes (los textos son propios, C-014; atribución C-048). */
export const DATA_SOURCES = [
  {
    name: 'Wikipedia, artículo «Battleworld»',
    url: 'https://en.wikipedia.org/wiki/Battleworld',
    license: 'CC BY-SA 4.0',
  },
] as const;
