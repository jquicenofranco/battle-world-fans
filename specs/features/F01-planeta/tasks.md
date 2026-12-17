# F01 — Tareas

- [ ] **T01.1 Spike de formatos (timebox 1 día)**: confirmar qué esquema acepta `QuantizedMeshPlugin` (geodésico 2×1 raíz) y el overlay de imagen, y que gdal2tiles y cesium-terrain-builder lo generan; probar un tile servido desde PMTiles por el contenedor `tiles`. Resultado: ADR 0002 y 0003. → PLN-003, PLN-013
- [ ] **T01.2** `pipeline/placeholder/`: generador determinista (semilla) de heightmap 16 bit + color + máscara de agua según `reference/layout.md`. Test de determinismo. → PLN-001, PLN-002, PLN-004, AC-PLN-01
- [ ] **T01.3** Servicio `pipeline` en `compose.yaml` (imagen con Python + GDAL + cesium-terrain-builder + go-pmtiles, fijada por digest) que escribe en `public/tiles/`; script `world:placeholder` que georreferencia (EPSG:4326), tilea y empaqueta. → PLN-003, PLN-005, PLN-023
- [ ] **T01.4** `engine/planet/pmtilesPlugin.ts`: adaptador PMTiles → TilesRenderer (fetch por rango, en worker). Test unitario con un PMTiles de fixture. → PLN-013, PLN-017
- [ ] **T01.5** `engine/renderer/`: WebGPURenderer con fallback, DPR ≤ 2, pausa por visibilidad, render bajo demanda, detección `'unsupported'`. → PLN-010, PLN-011, PLN-018, PLN-019, PLN-021
- [ ] **T01.6** `engine/planet/`: Ellipsoid, TilesRenderer + plugins, LRU por perfil, exageración vertical (uniform en shader). → PLN-012, PLN-014, PLN-015
- [ ] **T01.7** Precisión: reversed-Z/log depth, origen flotante, near/far dinámicos. Medir ambas variantes; ADR 0004. → PLN-016
- [ ] **T01.8** `Globe.ts` (init, jumpTo, dispose) + stores `$camera`, `$engineStatus`; isla Svelte `client:only` montada en `#globe-root`; marca `planet:first-visible`. → PLN-020
- [ ] **T01.9** Overlay `?debug`. → PLN-022
- [ ] **T01.10** `tests/perf/zoom-tour`: recorrido Playwright de 30 s con grabación de video y volcado de tiempos de frame. → PLN-030
- [ ] **T01.11** e2e AC-PLN-05..10.
- [ ] **T01.12** Medición en equipo real de gama media, video, `docs/PERFORMANCE.md`, informe de fase. → C-032
