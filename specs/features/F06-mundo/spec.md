# F06 — Pipeline del mundo final y hitos 3D

**Fase**: 6 · **Estado**: Implementada en local; piloto de Higgsfield integrado (pirámides glTF, suelo gamma), lote restante pendiente de aprobación (ver docs/ESTADO.md) · **Depende de**: F01 (pipeline placeholder), F04 (fronteras) · **NFR**: 006, 007, 008 · **Constitución**: C-010..C-013, C-019

## Objetivo

Sustituir el placeholder por el arte definitivo, servido en local, con Doomstadt navegable a nivel de ciudad, y añadir los hitos 3D. Todo reproducible con `pnpm world:build`.

## Requisitos

### Pipeline (offline, `pipeline/`)

- **MUN-000** Todo el pipeline usa solo software libre (C-041); los assets de Higgsfield entran como archivos fuente versionados, nunca como paso del build.
- **MUN-001** `pnpm world:build` (atajo a `docker compose run --rm pipeline world:build`) DEBE regenerar todas las capas desde los maestros versionados (o referenciados por hash) sin pasos manuales; cada paso es idempotente y cacheable.
- **MUN-002** Relieve maestro: 16 bit equirectangular 2:1. MVP 16 384 × 8 192; objetivo 65 536 × 32 768.
- **MUN-003** Textura base de la misma resolución, generada con herramientas libres (C-041) en el contenedor `pipeline`: scripts Python (NumPy/SciPy/Numba) para fBm, erosión hidráulica y térmica, y clasificación de biomas por altura, pendiente, humedad y latitud; GRASS GIS para redes de ríos; retoque por dominio en Krita según `reference/dominios.md`.
- **MUN-003b** El generador de relieve y textura DEBE ser el mismo código del placeholder de F01 ampliado (no un segundo pipeline), con parámetros por dominio en un archivo de configuración.
- **MUN-004** Capas auxiliares: máscara de agua, distancia a costa, emisivo nocturno, máscara de biomas especiales (Escudo, Deadlands, gamma de Greenland).
- **MUN-005** Georreferenciación ficticia EPSG:4326 con GDAL (`gdal_translate -a_srs EPSG:4326 -a_ullr -180 90 180 -90`).
- **MUN-006** Imagen: WebP, XYZ Web Mercator, niveles 0–7 globales (ADR 0002).
- **MUN-007** Relieve: teselas Terrarium (PNG), XYZ Web Mercator, niveles 0–6 globales; las zonas de alto detalle añaden niveles (MUN-008).
- **MUN-008** Zonas de alto detalle (Doomstadt + ~10 ciudades): relieve e imagen hasta nivel 15 (~5 m/px), en PMTiles separados por zona.
- **MUN-009** Las "costuras" entre dominios (cambio brusco de bioma/color/altura) DEBEN ser visibles en la textura, reforzadas por un borde sutil en el shader del terreno.
- **MUN-010** Vectores dibujados en QGIS sobre la textura base y simplificados con mapshaper.
- **MUN-011** El shader del terreno DEBERÍA mezclar texturas de detalle por bioma (roca, arena, nieve, hierba, ceniza, suelo gamma, metal de Perfection, colmena de New Xandar…) por debajo de ~5 km de altitud, para que la vista cercana no se vea borrosa entre niveles de tile. Tileables, 1024², KTX2. Origen: biblioteca CC0 (p. ej. ambientCG, Poly Haven) o Higgsfield para los biomas fantásticos sin equivalente CC0 (`reference/higgsfield.md`).

### Presupuesto de peso (requerimiento §7)

| Recurso                       | Tamaño aprox.     | Se carga          |
| ----------------------------- | ----------------- | ----------------- |
| JS inicial (sitio + motor)    | ≤ 450 KB gzip     | Al abrir          |
| Tiles primera vista orbital   | ≤ 4 MB            | Al abrir          |
| Imagen global, niveles 0–9    | 8–15 GB           | Por demanda       |
| Relieve global, niveles 0–10  | 3–6 GB            | Por demanda       |
| Zonas de alto detalle         | 1–3 GB cada una   | Por demanda       |
| Hitos .glb (KTX2 + Meshopt)   | 0,5–3 MB cada uno | Al acercarse      |
| Texturas de detalle por bioma | ≤ 1 MB cada una   | Al bajar de ~5 km |

### Entrega de tiles

- **MUN-020** Cada capa en un PMTiles con nombre versionado (`terrain.v3.pmtiles`), servido en local por el contenedor `tiles`. La subida a Backblaze B2 está en `backlog-publicacion.md` (PUB-004..PUB-006).
- **MUN-022** La URL base de tiles DEBE ser configurable por entorno (local ahora, B2 cuando se publique).

### Hitos 3D

- **MUN-030** Modelos glTF originales: castillo de Doomstadt con árbol cósmico, tramo del Escudo, fortaleza de Doomgard, New Attilan, Killiseum, isla de Weirdworld, pirámides de Egyptia.
- **MUN-030b** Flujo de cada hito: modelo base en Blender o, si ahorra trabajo con calidad visible, malla base generada con Higgsfield (`reference/higgsfield.md`); en ambos casos limpieza, retopología, LOD e impostor en Blender.
- **MUN-031** Cada hito: 3 LOD + impostor (billboard), Meshopt + KTX2, 0,5–3 MB, carga al acercarse, iluminado por el sol y la atmósfera de F03.
- **MUN-032** Cada asset con origen en `docs/ASSETS.md`; revisión C-010..C-013 antes de mergear.

## Criterios de aceptación

| ID        | Dado / Cuando / Entonces                                                                                                 | Método      |
| --------- | ------------------------------------------------------------------------------------------------------------------------ | ----------- |
| AC-MUN-01 | En máquina limpia con Docker, `docker compose run --rm pipeline world:build` produce los mismos PMTiles (hash) dos veces | manual      |
| AC-MUN-02 | Doomstadt a 500 m de altitud: imagen nítida (nivel 15 cargado), sin tiles borrosos tras 3 s                              | visual/perf |
| AC-MUN-04 | Pesos dentro del presupuesto (tabla de esta spec) y documentados                                                         | manual      |
| AC-MUN-05 | Cada hito pasa de impostor a LOD0 sin salto visible                                                                      | visual      |
| AC-MUN-06 | Auditoría C-010..C-013 de `public/` y `pipeline/` firmada en el informe de fase                                          | manual      |
| AC-MUN-07 | Cada asset tiene licencia libre u origen Higgsfield registrado (prompt, modelo, coste) en `docs/ASSETS.md`               | manual      |
