# ADR 0006 — Motor de render: WebGPURenderer o WebGLRenderer

- **Estado**: Aceptada (2026-12-17): opción B, `WebGLRenderer`. Se reevalúa WebGPU al empezar F03 y F05 con `/lab/motor`.
- **Specs**: PLN-010, PLN-013, PLN-014, ATM-010, ATM-011, VID-001; riesgo R1

## Contexto

El requerimiento pide `WebGPURenderer` con materiales TSL. Las librerías del stack, en sus versiones publicadas (revisado el 2026-12-17):

- **3d-tiles-renderer 0.5.5**: `TilesFadePlugin` (fundido entre niveles) e `ImageOverlayPlugin` (imagen sobre el relieve) modifican los shaders con `onBeforeCompile`, que `WebGPURenderer` no ejecuta.
- **@takram/three-clouds 0.7.6**: sin versión WebGPU.
- **@takram/three-atmosphere 0.19.1**: tiene versión WebGPU.

## Prueba (F00)

Página `/lab/motor`: globo de radio 6371 km con teselas WebP en EPSG:4326 (planeta procedural de `pipeline/spike/`), recorrido automático de 15 s (órbita a 20 000 km, bajada a 300 km). Chrome con GPU integrada Intel (equipo de referencia de NFR-001), 1280×720. Script: `tests/perf/motor.mjs`; capturas en `docs/perf/motor/`.

- **directo**: `GeneratedSurfacePlugin` con la textura en `MeshBasicMaterial` (no sirve para relieve).
- **plugin**: `ImageOverlayPlugin`, la vía que necesita el relieve quantized mesh.

| Backend | Modo    | Fundido | FPS medio | p95 ms | p99 ms | Frames > 50 ms |
| ------- | ------- | ------- | --------- | ------ | ------ | -------------- |
| WebGL2  | directo | sí      | 60        | 17.2   | 18.9   | 0              |
| WebGL2  | directo | no      | 60        | 17.3   | 18.7   | 0              |
| WebGL2  | plugin  | sí      | 60        | 18.6   | 20.4   | 0              |
| WebGL2  | plugin  | no      | 60        | 19.1   | 20.5   | 0              |
| WebGPU  | directo | sí      | 60        | 18.3   | 19.8   | 0              |
| WebGPU  | directo | no      | 60        | 18.3   | 19.6   | 0              |
| WebGPU  | plugin  | sí      | 60        | 18.6   | 20.4   | 0              |
| WebGPU  | plugin  | no      | 60        | 19.1   | 20.4   | 0              |

## Resultados

1. **Rendimiento**: igual en todos los casos (60 FPS, límite del monitor; p95 ≤ 19,1 ms; 0 frames > 50 ms). No decide.
2. **WebGPU + `ImageOverlayPlugin`: el planeta sale blanco** (`webgpu-plugin-fade1.png`), sin ningún error en consola. La imagen no se aplica. Es la vía del relieve real, así que con WebGPU habría que reescribir la composición de imagen sobre el relieve en TSL.
3. **Fundido**: con WebGPU el `onBeforeCompile` del fundido se ignora, así que los niveles aparecerían de golpe (deducido del código; las capturas fijas no lo muestran).
4. **WebGL2**: imagen y fundido funcionan en ambos modos.

## Opciones

- **A. WebGPURenderer**: escribir en TSL la imagen sobre el relieve, el fundido y las nubes volumétricas (o nubes 2D). Más trabajo propio y mantenimiento frente a nuevas versiones de la librería.
- **B. WebGLRenderer** (recomendada): las librerías funcionan tal cual (incluida la versión WebGL de las nubes de takram). Las partículas de F05 van en el shader de vértices, ya previsto como ruta alternativa (VID-001). Depth logarítmico y post con `postprocessing` (pmndrs, zlib) en vez del pipeline nodal.

## Consecuencias si se elige B

- Cambian PLN-010 (sin fallback, WebGL2 directo), ATM-030 (post con `postprocessing`) y VID-001 (vertex shader como ruta principal).
- El motor queda aislado tras `Globe.ts` (C-023): volver a WebGPU más adelante no toca la UI.
