# F01 — Planeta mínimo

**Fase**: 1 · **Estado**: Implementada en local (ver docs/ESTADO.md) · **Depende de**: F00 · **NFR**: 001, 004, 006, 007

## Objetivo

Un planeta procedural placeholder servido como tiles estáticos (PMTiles) y renderizado con streaming LOD, que permita zoom continuo de órbita a suelo sin parpadeos ni temblor. Desbloquea el desarrollo del motor sin esperar al arte final.

## Fuera de alcance

Cámara pro (F02: aquí basta con `GlobeControls` por defecto), atmósfera, océano TSL y nubes (F03), contenido (F04), publicación (`backlog-publicacion.md`): en F01 los PMTiles los sirve el contenedor `tiles` en local (BASE-008).

## Requisitos

### Generación del placeholder (pipeline/)

- **PLN-001** `pnpm world:placeholder` (atajo al contenedor `pipeline`, PLN-005) DEBE generar, de forma determinista a partir de una semilla, un heightmap de 16 bits equirectangular 2:1 con fBm + erosión simple, con masas de tierra situadas según `reference/layout.md` (supercontinente central, islas periféricas, casquetes polares, banda del Escudo ~45°S).
- **PLN-002** El script DEBE derivar una textura de color (por altura/latitud) y una máscara de agua coherentes con el heightmap.
- **PLN-003** El script DEBE producir `terrain.pmtiles` (relieve en teselas PNG con codificación Terrarium, esquema XYZ Web Mercator, niveles 0–6 como mínimo) e `imagery.pmtiles` (WebP, mismo esquema, niveles 0–7 como mínimo). Decisión en ADR 0002.
- **PLN-004** La resolución base del placeholder DEBERÍA ser 8 192 × 4 096 px (suficiente para validar LOD; el arte final llega en F06).
- **PLN-005** El pipeline DEBE ejecutarse en el servicio `pipeline` de Docker Compose (Python + NumPy + GDAL + `pmtiles` de Python, imagen fijada), con un solo comando (`pnpm world:placeholder`), sin pasos manuales y solo con software libre (C-041, C-042).

### Motor

- **PLN-010** `Globe.init` DEBE crear un `WebGLRenderer` (WebGL 2) con depth logarítmico. WebGPU queda aplazado hasta que 3d-tiles-renderer y las nubes lo soporten (ADR 0006).
- **PLN-011** SI no hay WebGPU ni WebGL 2, ENTONCES `$engineStatus` DEBE pasar a `'unsupported'` y la UI DEBE mostrar una imagen estática del planeta (sin zonas clicables hasta F04).
- **PLN-012** El planeta DEBE usar un `Ellipsoid` esférico de radio 6 371 000 m, en metros.
- **PLN-013** `TilesRenderer` DEBE cargar el relieve con `TerrariumMeshPlugin` y la imagen como overlay, ambos leídos desde PMTiles por peticiones de rango (ADR 0003), sin URLs sueltas por tesela.
- **PLN-014** DEBEN estar activos `TilesFadePlugin` y `UpdateOnChangePlugin`, y la caché LRU con límites por perfil de calidad.
- **PLN-015** La exageración vertical DEBE ser configurable entre 1× y 2× (default 1,5×) sin regenerar tiles.
- **PLN-016** El render DEBE usar reversed-Z o depth logarítmico, origen flotante (o RTE) y near/far dinámicos según `architecture.md §5`.
- **PLN-017** La decodificación de imágenes de teselas DEBE ocurrir fuera del hilo principal (`createImageBitmap`, que el navegador decodifica en segundo plano).
- **PLN-018** MIENTRAS la pestaña no es visible, el bucle de render DEBE pausarse.
- **PLN-019** MIENTRAS la cámara está quieta y no hay tiles cargando ni fundidos activos, el motor NO DEBE renderizar frames nuevos.
- **PLN-023** En desarrollo, el contenedor `tiles` DEBE servir los PMTiles con peticiones HTTP Range (respuesta 206) y CORS hacia `localhost:4321`.
- **PLN-020** El motor DEBE exponer `$camera` y emitir la marca `performance.mark('planet:first-visible')` cuando los tiles raíz son visibles.
- **PLN-021** `devicePixelRatio` DEBE limitarse a 2.
- **PLN-022** El motor DEBE incluir un overlay de diagnóstico (activable con `?debug`) con FPS, ms/frame, tiles en caché/cargando, altitud y backend activo.

### Medición

- **PLN-030** DEBE existir un recorrido scriptado reproducible (`tests/perf/zoom-tour`) de 30 s: rotación orbital + zoom continuo de 40 000 km a 50 m sobre una zona montañosa, que registre frames y genere un video.

## Criterios de aceptación

| ID        | Dado / Cuando / Entonces                                                                                                         | Método         |
| --------- | -------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| AC-PLN-01 | Dada la misma semilla, cuando ejecuto `world:placeholder` dos veces, entonces los PMTiles son idénticos byte a byte              | unit (verify)  |
| AC-PLN-02 | Dado el recorrido de zoom, cuando paso de 40 000 km a 50 m, entonces no hay z-fighting ni parpadeo de tiles visibles             | visual (video) |
| AC-PLN-03 | Dada la cámara a 50 m del suelo, cuando la muevo lentamente, entonces los vértices no tiemblan (desplazamiento de jitter < 1 px) | visual         |
| AC-PLN-04 | Dado el recorrido de 30 s en escritorio de gama media, entonces FPS medio ≥ 60 y p95 ≤ 16,7 ms                                   | perf           |
| AC-PLN-05 | Dado un navegador sin WebGPU (Firefox/Safari o flag), cuando cargo `/`, entonces el planeta se ve con backend WebGL 2            | e2e            |
| AC-PLN-06 | Dado un contexto sin WebGL/WebGPU, entonces se muestra la imagen estática y el contenido HTML sigue accesible                    | e2e            |
| AC-PLN-07 | Dado `/`, cuando navego a otra página, entonces el canvas no se reinicia (sin nueva marca `planet:first-visible`)                | e2e            |
| AC-PLN-08 | Dada la cámara quieta 2 s con tiles cargados, entonces el contador de frames no avanza                                           | e2e            |
| AC-PLN-09 | Dada red 4G simulada, entonces `planet:first-visible` ≤ 3 s y bytes de tiles ≤ 4 MB                                              | perf           |
| AC-PLN-10 | Dado el build, entonces el JS inicial ≤ 450 KB gzip                                                                              | verify         |

## Entregable de cierre

Video de 30 s del recorrido PLN-030 + tabla de métricas (FPS medio, p95, p99, frames > 50 ms, backend, GPU/equipo) en `docs/PERFORMANCE.md`. Las cifras de headless no cuentan como medición de FPS (ver R5).
