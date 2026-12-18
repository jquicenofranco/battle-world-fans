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

## Lighthouse (F07), 2026-12-18

Lighthouse 13 (`npx lighthouse@13`, Chrome estable sin ventana pero con la GPU del equipo de referencia), build de producción (`pnpm build && pnpm preview`) y contenedor `tiles`. Móvil = perfil por defecto (CPU ×4, red lenta simulada); escritorio = `--preset=desktop`. Formato: rendimiento / accesibilidad / buenas prácticas / SEO.

| Página                 | Móvil antes          | Móvil después        | Escritorio antes     | Escritorio después   |
| ---------------------- | -------------------- | -------------------- | -------------------- | -------------------- |
| `/`                    | 52 / 100 / 100 / 100 | 61 / 100 / 100 / 100 | 66 / 100 / 100 / 100 | 62 / 100 / 100 / 100 |
| `/dominios/`           | 53 / 100 / 100 / 100 | 61 / 100 / 100 / 100 | 65 / 100 / 100 / 100 | 62 / 100 / 100 / 100 |
| `/dominios/doomstadt/` | 50 / 100 / 100 / 100 | 61 / 100 / 100 / 100 | 63 / 100 / 100 / 100 | 63 / 100 / 100 / 100 |
| `/acerca/`             | 53 / 100 / 100 / 100 | 61 / 100 / 100 / 100 | 66 / 100 / 100 / 100 | 62 / 100 / 100 / 100 |

- Arreglado: el cambio de fuente (Inter) movía el pie en móvil (CLS 0,256). Ahora la fuente latina se precarga y el CLS es 0 en todas las páginas.
- Sin resolver (motor, fuera de esta tarea): el bloqueo del hilo principal al arrancar el globo. TBT de 2,8 s en escritorio y 12,1 s en móvil; FCP y LCP son 0,4 s / 1,4 s. Con el módulo del globo bloqueado (`--blocked-url-patterns='*Globe.*'`) la misma página da TBT 0 ms, así que todo el coste es del arranque del motor. Un perfil de CPU en Chrome real atribuye ese coste a `Globe.init`: el contexto WebGL de sondeo (`getContext('webgl2')` + `getParameter`, ~450 ms), `WebGLRenderer.setSize` (~590 ms) y el enlace síncrono de shaders en el primer frame (`getProgramParameter(LINK_STATUS)`, ~560 ms). Entre la primera medición y la segunda el motor sumó capas (efectos, hitos) y el TBT de escritorio pasó de 1,5 s a 2,8 s. Posibles arreglos: reutilizar el contexto de sondeo en el `WebGLRenderer`, compilar con `renderer.compileAsync()` antes del primer frame y repartir la creación de capas en varias tareas (ceder el hilo entre ellas).
- Accesibilidad: Lighthouse da 100 y axe-core no encuentra violaciones WCAG 2.2 A/AA (tema claro y oscuro) en `/`, `/en/`, `/dominios`, `/dominios/doomstadt`, `/personajes`, `/personajes/doom` y `/acerca` (`tests/e2e/pulido.spec.ts`).

## Arranque del motor y Lighthouse tras el ajuste (2026-12-18)

Cambios: el contexto WebGL de la prueba de GPU se reutiliza en el renderer; las capas se crean en tareas separadas; los shaders se compilan con `compileAsync`; la textura de nubes se desenfoca una sola vez (antes, ~7 800 elipses con `filter: blur`, el mayor bloqueo: ~2 s); los controles solo lanzan el rayo contra el relieve por debajo de 300 km.

| Página                 | Móvil (rend./acc./buenas prác./SEO) | Escritorio           |
| ---------------------- | ----------------------------------- | -------------------- |
| `/`                    | 73 / 100 / 100 / 100                | 92 / 100 / 100 / 100 |
| `/dominios/`           | 73 / 100 / 100 / 100                | 88 / 100 / 100 / 100 |
| `/dominios/doomstadt/` | 71 / 100 / 100 / 100                | 89 / 100 / 100 / 100 |
| `/acerca/`             | 72 / 100 / 100 / 100                | 91 / 100 / 100 / 100 |

- Escritorio queda en 88–92 (objetivo 90). Móvil simulado (CPU ×4) en 71–73: lo que falta es compilar shaders y subir texturas a la GPU al arrancar el globo, que no se puede repartir más sin retrasar el 3D. Pendiente medir en un móvil real.
- 10 vuelos (`tests/perf/globo.mjs`, con efectos, hitos y postprocesado): 5 frames > 50 ms en total (antes 15), casi todos a 60 FPS.

### Coste por efecto (VID-040)

Tiempo de GPU por frame (mediana de 60 frames, `EXT_disjoint_timer_query_webgl2`, GPU integrada Intel, 1280×720, perfil Alto), quitando cada grupo en cascada:

| Vista                        | Todo    | − materia (humo, polvo, nieve, niebla, enjambres) | − brillos (chispas, tormentas, lava, rejilla, gamma, Arcadia) y cúpula | − hitos 3D | − postprocesado |
| ---------------------------- | ------- | ------------------------------------------------- | ---------------------------------------------------------------------- | ---------- | --------------- |
| Órbita 4 000 km sobre el sur | 4,03 ms | 3,94                                              | 3,82                                                                   | 3,90       | 3,15            |
| Doomstadt a 25 km            | 5,18 ms | 5,01                                              | 4,92                                                                   | 4,51       | 3,92            |

- Partículas por requisito: VID-004 4 200, VID-005 ~4 750, VID-020 1 500, VID-021 1 900, VID-022 450, VID-023 1 400, VID-024 2 400, VID-025 220, VID-026 600, VID-028 800, VID-029 1 000, VID-030 300, VID-031 1 500. Medio usa el 60 %, Bajo el 30 % y Mínimo el 15 %; Bajo y Mínimo sin postprocesado.
- Las partículas grandes (niebla, gamma) se limitaron a 48 px en pantalla: a 96 px su relleno costaba ~60 ms por frame.

## Tras océano, ciclo día/noche, detalle de suelo, LOD de hitos y 10 ciudades (2026-12-18)

- Fallo corregido: el perfil automático bajaba a «mínima» con la pestaña en segundo plano (el navegador frena los frames). Ahora ignora frames con la pestaña oculta o pausas ≥ 100 ms y vuelve a subir con histéresis (3 ventanas seguidas > 57 FPS, ATM-042).
- Los shaders de lo que aún no se ve (hitos, cúpula, impostores) se compilan 2,5 s después del arranque en una escena aparte; antes se compilaban a mitad de un vuelo (31 frames > 50 ms).
- 10 vuelos: **1 frame > 50 ms** en total, 60 FPS de media en todos.
- Lighthouse (rendimiento; accesibilidad, buenas prácticas y SEO siguen en 100): escritorio 87 en `/`, `/dominios/`, `/dominios/doomstadt/` y `/acerca/` (TBT ~300 ms: evaluar el módulo 3D ~210 ms y el primer frame ~150 ms); móvil simulado 71–72.

## Arranque diferido en pantallas táctiles (2026-12-18)

En `(pointer: coarse)` se muestra `public/planeta.webp` (22 KB, captura del propio globo generada con `node scripts/poster.mjs`) y el motor 3D arranca al primer gesto (toque, tecla, rueda) o a los 8 s. `?3d=` o `?calidad=` en la URL lo arrancan de inmediato.

| Página                 | Móvil antes | Móvil ahora            | Escritorio |
| ---------------------- | ----------- | ---------------------- | ---------- |
| `/`                    | 72          | 100 (TBT 0, LCP 1,4 s) | 92         |
| `/dominios/doomstadt/` | 72          | 99 (TBT 0, LCP 1,7 s)  | 92         |

Contra: en móvil el 3D llega tras el primer gesto, no solo.

## Matriz de navegadores (2026-12-18, Windows, motores de Playwright)

| Motor                       | Resultado                                                                                                                               |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Chrome con GPU              | Globo 3D en «alto»; 10 vuelos a 60 FPS                                                                                                  |
| Chromium headless (sin GPU) | Detecta render por software y ofrece «Activar el globo 3D», como debe                                                                   |
| Firefox                     | Globo 3D funcionando                                                                                                                    |
| WebKit (motor de Safari)    | Globo 3D funcionando. Antes fallaba por falta de `OffscreenCanvas` (Safari < 16.4); se añadió un sustituto con `<canvas>` en `Globe.ts` |
| Emulación de móvil táctil   | Imagen fija y 3D al primer toque                                                                                                        |

Sin probar: Safari real en macOS/iOS y teléfonos Android reales.
