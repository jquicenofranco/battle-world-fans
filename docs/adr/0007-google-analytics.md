# ADR 0007 — Estadísticas de visitas con Google Analytics

- **Estado**: Aceptada (2026-12-18), por decisión del propietario del proyecto.
- **Constitución**: cambia C-020 y C-021; añade C-049. **Specs**: BASE-010, AC-BASE-04.

## Contexto

El propietario quiere saber cuánta gente visita el sitio y desde qué países. GitHub Pages no da
registros del servidor, así que hace falta un servicio externo. La constitución prohibía cookies,
peticiones a terceros (nombrando a Google) y software propietario.

## Opciones

- **A. Google Search Console**: sin cambios en el sitio, pero solo cubre el tráfico que llega desde Google.
- **B. GoatCounter** (libre, sin cookies): cumplía C-020; exigía una excepción en C-021.
- **C. Google Analytics 4** (elegida por el propietario): datos más completos; propietario y con cookies.

## Decisión

Google Analytics 4 (propiedad «Battleworld Atlas», ID de medición `G-8PQF7Q3PX1`), con estas condiciones:

- `src/components/Consent.svelte` muestra un aviso con «Aceptar» y «Rechazar» del mismo peso. No se
  carga `gtag.js` ni se crea ninguna cookie hasta aceptar. La elección se guarda en `localStorage`
  (`bw-analitica`).
- «Acerca de» → «Privacidad y estadísticas» explica qué se recoge y permite cambiar la elección
  (borra las cookies `_ga` y vuelve a mostrar el aviso).
- El ID llega por `PUBLIC_GA_ID` en `deploy.yml`. Sin esa variable (local, pruebas) no hay aviso ni GA,
  y AC-BASE-04 sigue comprobando que no sale nada.
- Las vistas de página al navegar con `ClientRouter` las cuenta la «medición mejorada» de GA
  (eventos del historial del navegador); no hay código propio para eso.
- Sin Google Signals, sin vinculación con Google Ads y retención de 2 meses. Plan gratuito.

## Consecuencias

- Quien rechaza el aviso o usa un bloqueador no aparece en los informes: los datos son una muestra.
- El sitio deja de prometer «sin cookies de rastreo»; «Acerca de» se actualizó.
- Los países se ven en GA → Informes → Usuario → Atributos del usuario → Datos demográficos.
