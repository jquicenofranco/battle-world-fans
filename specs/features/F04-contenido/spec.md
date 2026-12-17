# F04 — Contenido, UI, picking y búsqueda

**Fase**: 4 · **Estado**: Implementada en local (ver docs/ESTADO.md) · **Depende de**: F02 · **NFR**: 005, 009 · **Constitución**: C-012, C-014, C-024

## Objetivo

Cada dominio de `reference/dominios.md` existe como página HTML estática y como zona clicable en el globo; clic → vuelo → ficha, con URL compartible y navegación completa sin 3D.

## Modelo de datos

Astro 5 usa la Content Layer API: el archivo es `src/content.config.ts` (no `src/content/config.ts`) con loader `glob`. El `id` de la entrada (nombre del archivo) es el slug: no se duplica en el frontmatter.

```ts
const view = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  alt: z.number().min(50).max(4e7),
  heading: z.number(),
  pitch: z.number().min(0).max(85),
});
const hex = z.string().regex(/^#[0-9a-f]{6}$/i);

const domains = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/domains' }),
  schema: z.object({
    number: z.string(), // "19", "19A", "41"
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
    camera: view.optional(), // si falta, se calcula del polígono (CAM-026)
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

const places = /* glob places/ */ z.object({
  name: z.string(),
  domain: reference('domains'),
  kind: z.enum(['capital', 'ciudad', 'hito', 'fortaleza', 'ruina', 'puerto', 'subterraneo']),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  model: z.string().optional(),
  minAltitude: z.number().default(0),
  importance: z.number().int().min(1).max(5),
});

const characters = /* glob characters/ */ z.object({
  name: z.string(),
  domains: z.array(reference('domains')),
  role: z.string(),
  summary: z.string().max(400),
});
// sin campo de imagen a propósito (C-012)
```

Datos geográficos (validados en build por un script, no por Zod):

- `borders.geojson`: un Polygon/MultiPolygon por dominio de `layer: superficie`, `properties.slug` = id de la colección.
- `routes.geojson`: LineString, `properties.kind ∈ {caravana, barco, nave, tren}`, `properties.density ∈ [0,1]`.
- `tours.json`: `[{ id, title, steps: [{ slug, camera?, duration, caption }] }]` (el requerimiento define solo la lista de pasos; se agrupa por tour para tener varios en un archivo).
- `docs/LAYOUT.md`: boceto del layout (SVG exportado de QGIS) y tabla con el centro de cada dominio (requerimiento §9).

## Requisitos

### Datos

- **CNT-001** SI una entrada no cumple el esquema, o un slug de `borders.geojson`/`tours.json` no existe en la colección, o un dominio de superficie no tiene polígono, ENTONCES el build DEBE fallar con mensaje que identifique archivo y campo.
- **CNT-002** DEBE existir un `.md` por cada dominio y lugar especial de `reference/dominios.md` con `verified: false`; las "curiosidades" de Secret Wars Too van en una sola página de lista, sin geografía.
- **CNT-003** Cada cuerpo de dominio DEBE ser texto original en español de 150–300 palabras, tono de guía de viaje de fantasía, con aviso de spoilers cuando `spoilers: true` (C-014). Un test DEBE validar el rango de palabras.
- **CNT-004** Los personajes solo existen como texto; ningún esquema admite imágenes de personajes.

### Páginas

- **CNT-010** DEBE generarse una página estática por dominio (`/dominios/[id]`), lugar (`/lugares/[id]`) y personaje (`/personajes/[id]`), más un índice de dominios navegable sin JS.
- **CNT-011** Cada página DEBE tener `<title>`, meta description, canonical, datos estructurados `Place` (dominios/lugares) y aparecer en `sitemap.xml`.
- **CNT-012** CUANDO se navega a `/dominios/[id]` desde el sitio, el globo DEBE volar a la vista del dominio sin recargarse, y la ficha DEBE actualizarse.

### UI

- **CNT-020** Barra superior: nombre del sitio, buscador (atajo `/`), botón de tours (inactivo hasta F07) y "Acerca de".
- **CNT-021** Panel de dominio (lateral en escritorio, hoja inferior arrastrable en móvil): nombre, número, gobernante(s) con período, habitantes, realidad de origen, series, descripción, lugares destacados con "volar aquí" y dominios vecinos (calculados por adyacencia de polígonos en build).
- **CNT-022** Controles: brújula, zoom +/−, "volver a la órbita", control de hora del día.
- **CNT-023** Control de capas: fronteras, etiquetas, rutas, nubes, noche/día, subterránea, efectos (los que aún no existan aparecen deshabilitados).
- **CNT-024** Estética: paneles translúcidos oscuros con desenfoque, tipografía sobria, acento con `palette` del dominio; contraste AA verificado con el acento aplicado.

### Globo

- **CNT-030** Las fronteras DEBEN dibujarse como líneas suaves con brillo tenue en el color del dominio, nunca polígonos sólidos.
- **CNT-031** CUANDO el puntero está sobre un dominio, su frontera DEBE resaltarse y mostrarse un tooltip con su nombre.
- **CNT-032** CUANDO el usuario hace clic en un dominio, la URL DEBE cambiar a `/dominios/[id]` (y con ello CNT-012). El picking se resuelve por punto-en-polígono sobre lat/lon del punto de superficie, no por raycast a geometría por dominio.
- **CNT-033** Etiquetas: dominios desde la órbita, lugares según `minAltitude` e `importance`; anticolisión, fundido por altitud, siempre legibles (sin texto invertido).
- **CNT-034** Capa subterránea: dominios con `layer: subterraneo` solo visibles/clicables con la capa activa.

### Búsqueda y accesibilidad

- **CNT-040** Pagefind indexa dominios, lugares y personajes en build; resultados navegan a la página correspondiente.
- **CNT-041** CUANDO se selecciona un dominio, una región `aria-live="polite"` DEBE anunciar su nombre.
- **CNT-042** Lista de dominios y globo navegables por teclado con foco visible.
- **CNT-044** Las páginas de contenido DEBEN respetar `prefers-color-scheme` (tema claro y oscuro con contraste AA en ambos); los paneles sobre el globo permanecen oscuros translúcidos.
- **CNT-045** DONDE `prefers-reduced-motion` esté activo, las transiciones de UI (panel, hoja inferior, tooltips) DEBEN ser instantáneas o fundidos ≤ 200 ms.
- **CNT-043** SI no hay WebGL 2 ni WebGPU, ENTONCES la imagen estática del planeta DEBE tener zonas clicables (`<map>` o SVG) que enlacen a cada dominio de superficie.

## Criterios de aceptación

| ID        | Dado / Cuando / Entonces                                                                         | Método                           |
| --------- | ------------------------------------------------------------------------------------------------ | -------------------------------- |
| AC-CNT-01 | Un dominio con `palette.primary: "verde"` o un slug inexistente en borders hace fallar el build  | unit (verify)                    |
| AC-CNT-02 | Cualquier dominio de superficie: clic en el globo → vuelo → URL `/dominios/[id]` → ficha visible | e2e (muestra de 5 + 1 aleatorio) |
| AC-CNT-03 | Abrir `/dominios/doomstadt` en pestaña nueva muestra ficha y cámara sobre Doomstadt              | e2e                              |
| AC-CNT-04 | Con JS desactivado, todas las fichas e índice son navegables                                     | e2e                              |
| AC-CNT-05 | Búsqueda "doom" devuelve Doomstadt y Doomgard                                                    | e2e                              |
| AC-CNT-06 | Lighthouse ≥ 90 en rendimiento, a11y y SEO en `/dominios/doomstadt`                              | perf                             |
| AC-CNT-07 | Todos los cuerpos entre 150 y 300 palabras                                                       | unit                             |
| AC-CNT-08 | Teclado: Tab llega a buscador, panel y lista; Enter en un dominio de la lista vuela a él         | e2e                              |
| AC-CNT-09 | Sin WebGL/WebGPU, el mapa estático enlaza a todos los dominios de superficie                     | e2e                              |
| AC-CNT-10 | Con esquema claro y oscuro emulados, axe no reporta fallos de contraste en fichas                | e2e                              |
