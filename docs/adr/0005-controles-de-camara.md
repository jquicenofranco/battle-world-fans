# ADR 0005 — Controles de cámara: `GlobeControls` + vuelos propios

- **Estado**: Aceptada (2026-12-17)
- **Specs**: F02 (CAM-001..032)

## Decisión

- Gestos: `GlobeControls` de 3d-tiles-renderer. Ya cumple "el punto bajo el puntero se queda bajo el puntero" (CAM-001), zoom hacia el puntero (CAM-002), inclinación con clic derecho/dos dedos (CAM-003), amortiguación (CAM-011) y distancia mínima al relieve (CAM-013). No se añade camera-controls.
- Vuelos: código propio en `src/engine/camera/math.ts` (van Wijk y Nuij, slerp, easing, pitch automático, hash), probado con Vitest. `Globe.flyTo` lo aplica por frame y cualquier gesto lo interrumpe (evento `start` de los controles).
- Teclado (CAM-006) y doble clic (CAM-004): vuelos cortos sobre la misma API.

## Consecuencias

- Menos código y una sola fuente de verdad para la cámara durante los gestos.
- La inercia es la de `GlobeControls` (amortiguación por frame), no la curva exponencial con τ = 350 ms de CAM-011; AC-CAM-03 queda pendiente de medir sobre esa implementación.
