# F07 — Cine, pulido e i18n

**Fase**: 7 · **Estado**: Implementada en local, salvo rendimiento Lighthouse en móvil (71–73; escritorio 88–92) y matriz de navegadores (ver docs/ESTADO.md) · **Depende de**: F02–F06 · **NFR**: todos

## Requisitos

### Momentos cinemáticos

- **CIN-001** Intro (8 s, saltable con clic, tecla o botón visible): planeta en oscuridad → el sol lo ilumina de lado → entra Knowhere → dolly a la vista inicial sobre Doomstadt.
- **CIN-002** La intro DEBE mostrarse solo en la primera visita (flag en localStorage, C-022) y nunca si la URL trae hash de cámara o ruta de dominio.
- **CIN-003** Tours desde `tours.json` con el secuenciador propio sobre `flyTo` (sin GSAP, C-040; la intro usa el mismo secuenciador): pasos con vuelo, pausa y subtítulo; salida en cualquier momento (Esc, botón o gesto). Mínimo: "La frontera del Escudo" y "Las tierras de Doom".
- **CIN-004** Modo órbita: rotación lenta automática tras 60 s sin interacción; cualquier interacción la detiene.
- **CIN-005** DONDE `prefers-reduced-motion` esté activo: sin intro, sin rotación automática, tours con fundidos.

### UI adicional

- **CIN-010** Minimapa equirectangular opcional con la vista actual marcada; clic en él vuela a ese punto.
- **CIN-011** Modo spoiler: interruptor (por defecto: spoilers ocultos) que oculta gobernantes de período "final", destinos de personajes y finales; las secciones marcadas en el markdown se ocultan sin JS mediante `<details>`.
- **CIN-012** Pantalla de carga: el planeta se arma con fundido; nunca un spinner genérico.

### Compartir e i18n

- **CIN-020** Imagen Open Graph por dominio/lugar/personaje generada en build a partir de capturas del globo propio (Playwright en build), nunca arte oficial.
- **CIN-021** i18n nativo de Astro: español por defecto sin prefijo; estructura `/en/...` preparada (rutas y diccionario de UI), contenido en inglés opcional.

### Cierre de proyecto

- **CIN-030** Pruebas en Chrome, Firefox y Safari en escritorio, iOS y Android; resultados en `docs/PERFORMANCE.md`.
- **CIN-031** Definición de terminado de `constitution.md §5` completa.

## Criterios de aceptación

| ID        | Dado / Cuando / Entonces                                                                              | Método   |
| --------- | ----------------------------------------------------------------------------------------------------- | -------- |
| AC-CIN-01 | Primera visita: intro; recarga: sin intro; URL con hash: sin intro                                    | e2e      |
| AC-CIN-02 | Tour interrumpido por gesto en cualquier paso: control devuelto con inercia, sin salto                | e2e      |
| AC-CIN-03 | 60 s inactivo → rotación; mover el ratón → se detiene                                                 | e2e      |
| AC-CIN-04 | Modo spoiler off: ningún gobernante "final" visible en fichas                                         | e2e      |
| AC-CIN-05 | Lighthouse ≥ 90 (rendimiento, a11y, SEO) en todas las plantillas de contenido; axe sin violaciones AA | perf/e2e |
| AC-CIN-06 | Cada página tiene `og:image` propia que existe en `dist/`                                             | e2e      |
| AC-CIN-07 | Matriz de navegadores/dispositivos completa sin bloqueantes                                           | manual   |
