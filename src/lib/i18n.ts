// SPDX-License-Identifier: AGPL-3.0-or-later
// CIN-021: diccionario de la interfaz. El contenido en inglés es opcional; el aviso legal va siempre
// literal en español (C-016).

export type Locale = 'es' | 'en';

export const UI = {
  es: {
    skip: 'Saltar al contenido',
    nav: 'Principal',
    menu: 'Menú',
    domains: 'Dominios',
    places: 'Ciudades',
    characters: 'Personajes',
    about: 'Acerca de',
    otherLang: 'English',
    panelToggle: 'Ocultar / mostrar',
    ogLocale: 'es_ES',
    consent:
      '¿Nos dejas contar tu visita con Google Analytics? Usa cookies y solo lo activamos si aceptas.',
    consentAccept: 'Aceptar',
    consentReject: 'Rechazar',
    consentMore: 'Más información',
  },
  en: {
    skip: 'Skip to content',
    nav: 'Main',
    menu: 'Menu',
    domains: 'Domains',
    places: 'Cities',
    characters: 'Characters',
    about: 'About',
    otherLang: 'Español',
    panelToggle: 'Hide / show',
    ogLocale: 'en_US',
    consent:
      'May we count your visit with Google Analytics? It uses cookies and only runs if you accept.',
    consentAccept: 'Accept',
    consentReject: 'Decline',
    consentMore: 'Learn more',
  },
} as const satisfies Record<Locale, Record<string, string>>;

/** Rutas en español que ya tienen versión en /en/ (para hreflang y el cambio de idioma). */
export const TRANSLATED = new Set(['/']);
