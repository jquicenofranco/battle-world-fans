# Rendimiento

Mediciones oficiales en equipo físico (R5). Las de navegador sin ventana solo sirven para detectar regresiones.

## Equipo de referencia

- Windows 11, GPU integrada Intel (driver 32.0.101.8991), Chrome estable, 1280×720, monitor de 60 Hz.

## F00 — Prueba de motores (2026-12-17)

Ver la tabla completa en `docs/adr/0006-motor-de-render.md`. Todas las combinaciones: 60 FPS medios (límite del monitor), p95 ≤ 19,1 ms, 0 frames > 50 ms.

| Métrica                  | Objetivo      | F00                                                |
| ------------------------ | ------------- | -------------------------------------------------- |
| JS inicial (NFR-006) | ≤ 450 KB gzip | 5,7 KB en páginas de contenido; 207,7 KB en `/lab/motor` (three.js + 3d-tiles-renderer + controles, motor WebGL) |
| FPS escritorio (NFR-001) | ≥ 60          | 60 (globo de prueba, sin relieve)                  |
| Frames > 50 ms (NFR-003) | 0             | 0                                                  |
