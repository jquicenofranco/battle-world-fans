# Arquitectura

## 1. Stack (versiones mínimas obligatorias; al iniciar se fija la última estable)

Todo bajo licencia libre (C-040). La licencia de cada paquete se verifica al fijar versiones; la columna indica la esperada.

| Capa                         | Tecnología                                                                                                                                                                               | Mínimo          | Licencia                              |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ------------------------------------- |
| Sitio                        | Astro + TypeScript estricto, `<ClientRouter />`                                                                                                                                          | Astro 5         | MIT / Apache-2.0                      |
| UI                           | Svelte 5 (islas)                                                                                                                                                                         | 5               | MIT                                   |
| Estado                       | nanostores (+ @nanostores/svelte)                                                                                                                                                        | —               | MIT                                   |
| 3D                           | Three.js `WebGLRenderer` (WebGL 2) + depth logarítmico; WebGPU aplazado (ADR 0006)                                                                                                       | r171            | MIT                                   |
| Streaming                    | 3d-tiles-renderer (NASA-AMMOS): `TerrariumMeshPlugin` (relieve), overlay de imagen, `TilesFadePlugin`, `UpdateOnChangePlugin`, `GlobeControls`                                           | última          | Apache-2.0                            |
| Atmósfera                    | @takram/three-atmosphere, three-clouds, three-geospatial                                                                                                                                 | última (ver R1) | MIT                                   |
| Cámara                       | camera-controls o `GlobeControls` extendido (ADR 0005)                                                                                                                                   | última          | MIT / Apache-2.0                      |
| Cine                         | **Secuenciador propio** sobre `flyTo` (async/await + easing del módulo de cámara). Sustituye a GSAP: su licencia no es libre (C-040) y un tour solo encadena vuelos, pausas y subtítulos | —               | propio                                |
| Tiles                        | pmtiles (lectura por rangos HTTP)                                                                                                                                                        | última          | BSD-3                                 |
| KTX2                         | Basis Universal transcoder                                                                                                                                                               | —               | Apache-2.0                            |
| Post                         | `postprocessing` (pmndrs): AgX, bloom, SMAA; efectos de atmósfera de takram                                                                                                              | última          | Zlib                                  |
| Búsqueda                     | Pagefind                                                                                                                                                                                 | última          | MIT                                   |
| Tests                        | Vitest + Playwright (+ d3-interpolate como referencia en tests)                                                                                                                          | —               | MIT / Apache-2.0 / ISC                |
| Calidad                      | Biome; Lighthouse CI; axe-core                                                                                                                                                           | —               | MIT/Apache-2.0 / Apache-2.0 / MPL-2.0 |
| Fuentes                      | Familia OFL autoalojada (elección en F00)                                                                                                                                                | —               | OFL-1.1                               |
| Entorno local                | Sitio: Node LTS (24) + pnpm en el host (`pnpm dev`, Playwright). Pipeline y servidor de tiles: Docker Compose                                                                            | —               | MIT / Apache-2.0                      |
| Servidor de tiles local      | Caddy en el servicio `tiles` de Docker Compose: sirve `tiles/` con peticiones Range y CORS hacia `localhost:4321`                                                                        | —               | Apache-2.0                            |
| Publicación (fuera del plan) | GitHub + GitHub Actions → Firebase Hosting (sitio) y Backblaze B2 (tiles); ver `backlog-publicacion.md`                                                                                  | —               | servicio                              |

### Herramientas de producción (offline, todas libres — C-041)

| Uso                                                | Herramienta                                                                                                                               | Licencia         | Sustituye a             |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ----------------------- |
| Relieve: ruido, erosión hidráulica/térmica, biomas | Scripts propios en Python (NumPy, SciPy, Numba, Pillow) + GRASS GIS (`r.watershed`, `r.sim.*`, `r.stream.*`), en el contenedor `pipeline` | BSD / GPL        | Gaea, World Machine     |
| Retoque de relieve y textura por dominio           | Krita (pintura en 16 bit) y GIMP                                                                                                          | GPL              | Photoshop               |
| Fronteras y rutas                                  | QGIS                                                                                                                                      | GPL              | —                       |
| Georreferenciación, reproyección y teselas         | GDAL (`gdal_translate`, `gdalwarp`, `gdal2tiles`, `gdal_polygonize`), en el contenedor `pipeline`                                         | MIT              | —                       |
| Relieve en teselas Terrarium                       | Script Python (NumPy) que codifica la altura en RGB; sustituye a cesium-terrain-builder (ADR 0002)                                        | propio           | cesium-terrain-builder  |
| Empaquetado                                        | `pmtiles` de Python (BSD-3), en el contenedor `pipeline`                                                                                  | BSD-3            | go-pmtiles              |
| Simplificación de vectores                         | mapshaper                                                                                                                                 | MPL-2.0          | —                       |
| Hitos 3D, LOD, impostores                          | Blender (+ geometry nodes)                                                                                                                | GPL              | —                       |
| Compresión glTF / texturas                         | gltf-transform, KTX-Software (`toktx`)                                                                                                    | MIT / Apache-2.0 | —                       |
| Contenedores                                       | Docker Desktop + Compose (uso local aprobado, C-042): servicios `tiles` (siempre encendido en desarrollo) y `pipeline` (bajo demanda)     | —                | propietario (uso local) |
| Assets generativos puntuales                       | Higgsfield (excepción C-046, ver `reference/higgsfield.md`)                                                                               | propietario      | —                       |

Descartados (no reabrir sin ADR): MapLibre, Unreal/Unity pixel streaming, Unity WebGL, GSAP (licencia), Gaea/World Machine (licencia). **Plan B** del motor: CesiumJS (Apache-2.0, lee los mismos formatos; posible gracias a C-023).

## 2. Estructura

```
battleworld-atlas/
├─ specs/                 # este directorio
├─ docs/                  # adr/, LAYOUT.md, PERFORMANCE.md, ASSETS.md (origen + licencia), ASSETS-PENDIENTES.md
├─ LICENSE                # AGPL-3.0-or-later (código) + aviso de CC BY-SA 4.0 para textos y arte (C-047)
├─ pipeline/              # generación offline del mundo (fuera del bundle)
├─ public/                # models/, textures/, basis/, tiles/ (solo dev local)
├─ src/
│  ├─ content/            # config.ts (Zod), domains/, places/, characters/
│  ├─ data/               # borders.geojson, routes.geojson, tours.json
│  ├─ engine/             # Globe.ts + renderer/ planet/ atmosphere/ camera/ effects/ life/ picking/ labels/
│  ├─ stores/             # nanostores
│  ├─ components/         # Svelte
│  ├─ layouts/AtlasLayout.astro
│  └─ pages/              # index, dominios/[slug], lugares/[slug], personajes/[slug], acerca
└─ tests/                 # unit/, e2e/, perf/
```

Los subdirectorios de `engine/` se crean cuando una fase los necesita, no antes.

## 3. Límite UI ↔ motor

```ts
// src/engine/Globe.ts — única API pública del motor
interface GlobeOptions {
  canvas: HTMLCanvasElement;
  tilesBaseUrl: string;
  quality?: 'alto' | 'medio' | 'bajo' | 'auto';
  reducedMotion: boolean;
}
interface CameraView {
  lat: number;
  lon: number;
  alt: number;
  heading: number;
  pitch: number;
} // grados, metros
class Globe {
  static init(opts: GlobeOptions): Promise<Globe>;
  flyTo(view: CameraView, opts?: { duration?: number }): Promise<'done' | 'interrupted'>;
  jumpTo(view: CameraView): void;
  select(slug: string | null): void; // dominio resaltado
  setLayer(id: LayerId, visible: boolean): void;
  dispose(): void;
}
```

Stores (`src/stores/`), dirección del flujo:

| Store                                                        | Escribe             | Lee                         |
| ------------------------------------------------------------ | ------------------- | --------------------------- |
| `$camera` (CameraView, throttled 10 Hz)                      | motor               | URL hash, brújula, minimapa |
| `$selection` (slug \| null)                                  | UI, router, picking | motor, panel                |
| `$hover` (slug \| null)                                      | motor               | tooltip                     |
| `$layers` (Record<LayerId, boolean>)                         | UI                  | motor                       |
| `$quality` (perfil + FPS medido)                             | motor               | UI de ajustes               |
| `$engineStatus` ('loading'\|'ready'\|'unsupported'\|'error') | motor               | pantalla de carga, fallback |
| `$demo` (paso \| null), `$globe` (motor iniciado)            | demo, GlobeApp      | demo, avistamientos         |

Avistamientos (capa `avistamientos` de `$layers`): el cuándo y el quién viven en `src/lib/sightings.ts` (reloj puro); el motor solo coloca la silueta y el haz (`Globe.cityInView/sightSpawn/sightEnd/sightView`, `src/engine/layers/sightings.ts`). El minuto es parte del juego (WCAG 2.2.1, límite esencial): no hay pérdida ni castigo y se cierra o se apaga en «Capas».

Navegación sin gestos (WCAG 2.5.1): `src/components/Pad.svelte` gira, inclina, acerca y da la vuelta con `Globe.orbitBy`, que mueve la cámara alrededor de lo que se mira (`orbit`/`lookAt`/`lookTarget` en `camera/math.ts`); las teclas Q/E, +/−, R y Mayús + ↑ ↓ usan lo mismo. `heading` es rumbo de brújula (0 norte, 90 este). `GlobeApp.fitView` mide el hueco que no tapan cabecera ni panel y `Globe.setFree` centra ahí la vista (`camera.setViewOffset`); las fichas de lugar con malla se encuadran con `Globe.flyToPlace` según el tamaño del hito.

## 4. Reglas de arquitectura

- **ARQ-01 Globo persistente**: `AtlasLayout.astro` monta el canvas una vez con `transition:persist`; navegar entre páginas no reinicia el motor.
- **ARQ-02 URL = fuente de verdad**: ruta → selección (`/dominios/doomstadt`); hash → cámara (`#lat,lon,alt,heading,pitch`, 4 decimales en lat/lon, alt en m enteros, ángulos 1 decimal). El hash se actualiza con `replaceState` cuando la cámara se detiene (250 ms sin cambios: WebKit limita las llamadas) y con `pushState` al terminar un flyTo, para que "Atrás" funcione.
- **ARQ-03 Carga diferida**: el HTML con contenido llega primero; el motor se carga con `client:only="svelte"` y pantalla de carga propia.
- **ARQ-04 Workers**: decodificación de tiles, transcodificación KTX2 y generación de geometría fuera del hilo principal.
- **ARQ-05 Sin terceros en runtime** (C-021).
- **ARQ-06 Unidades**: metros, grados en la API pública; radianes solo internos. Elipsoide esférico R = 6 371 000 m.

## 5. Precisión a escala planetaria

- Depth: `reversedDepthBuffer` si el backend lo soporta; si no, `logarithmicDepthBuffer`. Decisión y medición en ADR de F01.
- Origen flotante: el mundo se recentra cuando la cámara se aleja > 10 km del origen actual (umbral ajustable); alternativa RTE en shaders si aparece temblor.
- `near`/`far` dinámicos: `near = clamp(alt·0.001, 0.5 m, 1000 m)`, `far` = distancia al horizonte + radio, recalculados por frame.

## 6. Decisiones pendientes (se resuelven como ADR en su fase)

| ADR  | Tema                                                                                                       | Fase |
| ---- | ---------------------------------------------------------------------------------------------------------- | ---- |
| 0001 | Gestor de paquetes pnpm, versiones fijadas, Node LTS, allowlist de licencias compatibles con GPLv3 (C-047) | F00  |
| 0002 | Relieve Terrarium en XYZ Web Mercator (resuelta)                                                           | F01  |
| 0003 | Lectura de PMTiles desde el TilesRenderer (resuelta)                                                       | F01  |
| 0004 | Reversed-Z vs log depth + origen flotante vs RTE                                                           | F01  |
| 0005 | camera-controls vs GlobeControls extendido                                                                 | F02  |
| 0006 | Motor de render: WebGL (aceptada)                                                                          | F00  |
