# ADR 0003 — Lectura de PMTiles desde el TilesRenderer

- **Estado**: Aceptada (2026-12-17)
- **Specs**: PLN-013, PLN-023

## Decisión

- Cada capa es un archivo PMTiles (`terrain.pmtiles`, `imagery.pmtiles`, …) leído con la librería `pmtiles` (BSD-3) por peticiones HTTP Range.
- Las fuentes de teselas de 3d-tiles-renderer piden URLs de plantilla `{z}/{x}/{y}`. Se sustituye su `fetchData` por una función que extrae z/x/y de la URL y devuelve los bytes de `PMTiles.getZxy`.
- La URL base es configurable (`PUBLIC_TILES_URL`, por defecto `http://localhost:8090`).
