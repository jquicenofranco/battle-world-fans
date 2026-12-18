// SPDX-License-Identifier: AGPL-3.0-or-later
// CIN-021: diccionario de la interfaz. El contenido en inglés es opcional; el aviso legal va siempre
// literal en español (C-016).

export type Locale = 'es' | 'en';

export const UI = {
  es: {
    skip: 'Saltar al contenido',
    nav: 'Principal',
    domains: 'Dominios',
    characters: 'Personajes',
    about: 'Acerca de',
    otherLang: 'English',
    panelToggle: 'Ocultar / mostrar',
    ogLocale: 'es_ES',
  },
  en: {
    skip: 'Skip to content',
    nav: 'Main',
    domains: 'Domains',
    characters: 'Characters',
    about: 'About',
    otherLang: 'Español',
    panelToggle: 'Hide / show',
    ogLocale: 'en_US',
  },
} as const satisfies Record<Locale, Record<string, string>>;

/** Rutas en español que ya tienen versión en /en/ (para hreflang y el cambio de idioma). */
export const TRANSLATED = new Set(['/']);
