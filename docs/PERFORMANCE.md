# Rendimiento

Mediciones oficiales en equipo físico (R5). Las de navegador sin ventana solo sirven para detectar regresiones.

## Equipo de referencia

- Windows 11, GPU integrada Intel (driver 32.0.101.8991), Chrome estable, 1280×720, monitor de 60 Hz.

## F00 — Prueba de motores (2026-12-17)

Ver la tabla completa en `docs/adr/0006-motor-de-render.md`. Todas las combinaciones: 60 FPS medios (límite del monitor), p95 ≤ 19,1 ms, 0 frames > 50 ms.

| Métrica                  | Objetivo      | F00                                                                                                              |
| ------------------------ | ------------- | ---------------------------------------------------------------------------------------------------------------- |
| JS inicial (NFR-006)     | ≤ 450 KB gzip | 5,7 KB en páginas de contenido; 207,7 KB en `/lab/motor` (three.js + 3d-tiles-renderer + controles, motor WebGL) |
| FPS escritorio (NFR-001) | ≥ 60          | 60 (globo de prueba, sin relieve)                                                                                |
| Frames > 50 ms (NFR-003) | 0             | 0                                                                                                                |

## Globo completo (F01–F07), 2026-12-17

Equipo de referencia (GPU integrada Intel), Chrome real con ventana 1280×720, build de producción (`pnpm preview`) y contenedor `tiles`. Script: `node tests/perf/globo.mjs` (10 vuelos; capturas en `docs/perf/globo/`).

| Vuelo            | Duración (ms) | FPS medio | p95 (ms) | p99 (ms) | Frames > 50 ms | Triángulos |
| ---------------- | ------------- | --------- | -------- | -------- | -------------- | ---------- |
| doomstadt        | 1204          | 60        | 18.8     | 22.1     | 0              | 234848     |
| doomstadt-ciudad | 2027          | 60.1      | 18.8     | 19.7     | 0              | 251456     |
| egyptia          | 3478          | 60.1      | 18.8     | 19.7     | 0              | 138304     |
| antipoda         | 5192          | 58.4      | 21.8     | 40       | 1              | 104288     |
| escudo-rasante   | 4010          | 50.8      | 38.9     | 52.9     | 3              | 287072     |
| deadlands        | 2329          | 57.7      | 20.7     | 41.5     | 0              | 104288     |
| orbita           | 3113          | 60        | 18.5     | 19.1     | 0              | 60768      |
| kun-lun          | 2350          | 54.5      | 27.1     | 47.9     | 2              | 51264      |
| dominio-2099     | 2940          | 55.4      | 19.3     | 101.5    | 5              | 86880      |
| vuelta           | 1810          | 55.3      | 28.1     | 58.3     | 4              | 147808     |

- Total de frames > 50 ms: 15 (objetivo AC-CAM-05: 0). Aparecen en tramos con carga en frío de teselas (subida de texturas y compilación de shaders); con las teselas en caché, los vuelos van a 60 FPS sin picos.
- Arreglo principal: los controles de cámara lanzaban rayos contra toda la escena (fronteras y partículas) en cada frame; ahora solo contra el relieve. Antes: 41–53 frames > 50 ms; después: 15.
- JS inicial por página: 35,5 KB gzip (presupuesto 450 KB). El motor (three.js + 3d-tiles-renderer, ~215 KB gzip) se carga después del contenido.
- Perfil inicial automático: alto en escritorio, medio en táctiles, mínimo sin GPU (con botón para activar el 3D). Baja un escalón si la media cae por debajo de 45 FPS.
- Pendiente: medir en un móvil real (perfil bajo ≥ 30 FPS) y en Safari (sin equipo Apple).
