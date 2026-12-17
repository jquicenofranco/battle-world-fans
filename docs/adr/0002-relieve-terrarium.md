# ADR 0002 — Relieve en teselas Terrarium y esquema XYZ Web Mercator

- **Estado**: Aceptada (2026-12-17)
- **Specs**: PLN-003, PLN-013, MUN-006, MUN-007; riesgos R3 y R8

## Contexto

La spec pedía relieve en quantized mesh generado con cesium-terrain-builder (sin mantenimiento activo, R8). 3d-tiles-renderer 0.5.5 trae `TerrariumMeshPlugin`: construye mallas sobre el elipsoide desde teselas PNG cuya altura va codificada en RGB (`altura = R·256 + G + B/256 − 32768`), y aplica la imagen como overlay en el mismo plugin. Su fuente de relieve es XYZ en Web Mercator (EPSG:3857).

## Decisión

- Relieve: teselas Terrarium PNG en XYZ Web Mercator, generadas en el contenedor `pipeline` con NumPy + GDAL. Sin cesium-terrain-builder.
- Imagen: WebP en el mismo esquema.
- Ambas capas se empaquetan en PMTiles (ADR 0003).

## Consecuencias

- Un solo conjunto de herramientas (GDAL + NumPy) y menos riesgo.
- Web Mercator llega a ±85,05°; el plugin cierra los polos (`endCaps`). Los casquetes polares se ven, aunque con menos detalle cerca del polo.
- Las mallas son rejillas regulares, no triangulaciones adaptativas: más vértices en llano, lo que es aceptable a esta escala.
