# Battleworld Atlas — Especificaciones (SDD)

Fuente: requerimiento original "Battleworld Atlas" (secciones 1–13). Estas specs lo sustituyen como referencia de trabajo: si el código y la spec discrepan, se corrige uno de los dos en el mismo PR.

## Cómo se usan

1. **Constitución** (`constitution.md`): reglas no negociables. Toda spec, diseño y PR se valida contra ella.
2. **Arquitectura** (`architecture.md`): decisiones transversales (stack, módulos, API del motor, flujo de datos).
3. **Spec por feature** (`features/Fxx-*/spec.md`): QUÉ y POR QUÉ, en requisitos EARS con ID y criterios de aceptación verificables.
4. **Tareas** (`features/Fxx-*/tasks.md`): CÓMO, ordenado y trazado a requisitos. Se escriben _justo antes_ de empezar la fase (hoy solo existen F00 y F01).
5. **Preguntas abiertas y riesgos** (`open-questions.md`): lo que bloquea o puede forzar una desviación. Ninguna desviación de stack sin ADR en `docs/adr/`.

Ciclo por fase: `spec aprobada → tasks.md → implementación → verificación (build + tests + medición) → informe de fase → spec marcada "Hecha"`.

## Índice

| ID  | Feature                                                         | Fase | Estado                         |
| --- | --------------------------------------------------------------- | ---- | ------------------------------ |
| F00 | [Base del proyecto](features/F00-base/spec.md)                  | 0    | Lista para implementar         |
| F01 | [Planeta mínimo](features/F01-planeta/spec.md)                  | 1    | Lista para implementar         |
| F02 | [Cámara pro](features/F02-camara/spec.md)                       | 2    | Borrador                       |
| F03 | [Atmósfera y astros](features/F03-atmosfera/spec.md)            | 3    | Borrador (depende de spike R1) |
| F04 | [Contenido, picking y búsqueda](features/F04-contenido/spec.md) | 4    | Borrador                       |
| F05 | [Vida y efectos de dominio](features/F05-vida/spec.md)          | 5    | Borrador                       |
| F06 | [Pipeline del mundo final](features/F06-mundo/spec.md)          | 6    | Borrador                       |
| F07 | [Cine, pulido e i18n](features/F07-cine-pulido/spec.md)         | 7    | Borrador                       |

Publicación (fuera del plan actual, solo especificada): [backlog de publicación](backlog-publicacion.md). Por ahora todo se desarrolla en local: el sitio con Node y el pipeline y el servidor de tiles en Docker.

Referencia: [catálogo de dominios](reference/dominios.md) · [layout geográfico](reference/layout.md) · [uso de Higgsfield](reference/higgsfield.md).

Todo el proyecto usa software libre (constitución §5). La única excepción es Higgsfield, para un máximo de 14 assets acotados.

## Convenciones

- **IDs de requisito**: `<PREFIJO>-<nnn>` — BASE, PLN, CAM, ATM, CNT, VID, MUN, CIN; transversales: `C-` (constitución), `NFR-` (rendimiento/a11y).
- **Palabras clave**: DEBE (obligatorio, bloquea la fase), DEBERÍA (se cumple salvo justificación en ADR), PUEDE (opcional).
- **Sintaxis EARS**: ubicuo ("El sistema DEBE…"), evento ("CUANDO X, el sistema DEBE…"), estado ("MIENTRAS X…"), no deseado ("SI X, ENTONCES…"), opcional ("DONDE X esté activo…").
- **Criterios de aceptación** (`AC-`): Dado/Cuando/Entonces, cada uno con su método: `unit` (Vitest), `e2e` (Playwright), `perf` (medición instrumentada), `visual` (capturas revisadas por humano), `manual`.
- **Trazabilidad**: cada tarea cita los IDs que cubre; cada test cita el AC en su nombre (`test('AC-CAM-03 …')`).

## Requisitos transversales de rendimiento (NFR)

Aplican a todas las fases desde F01; se miden al cierre de cada fase y se registran en `docs/PERFORMANCE.md`.

| ID      | Métrica                                            | Objetivo                    | Cómo se mide                                                        |
| ------- | -------------------------------------------------- | --------------------------- | ------------------------------------------------------------------- |
| NFR-001 | FPS escritorio gama media (GPU integrada reciente) | ≥ 60 (p95 frame ≤ 16,7 ms)  | Recorrido scriptado de 30 s, `performance.now()` por frame          |
| NFR-002 | FPS móvil gama media (2023+)                       | ≥ 30 estables (p95 ≤ 33 ms) | Mismo recorrido en dispositivo real                                 |
| NFR-003 | Frames largos durante flyTo                        | 0 frames > 50 ms            | Long-frame counter durante los 10 vuelos de prueba                  |
| NFR-004 | Tiempo hasta ver el planeta (4G simulada)          | ≤ 3 s                       | Playwright + throttling, marca `planet:first-visible`               |
| NFR-005 | LCP del HTML de contenido                          | ≤ 2,0 s                     | Lighthouse                                                          |
| NFR-006 | JS inicial (sitio + motor)                         | ≤ 450 KB gzip               | `pnpm size` dentro de `pnpm verify` (falla si se excede)            |
| NFR-007 | Tiles primera vista orbital                        | ≤ 4 MB                      | Suma de bytes de red hasta `planet:first-visible`                   |
| NFR-008 | Memoria GPU móvil                                  | ≤ 600 MB                    | Estimación por caché de tiles + texturas, verificada en dispositivo |
| NFR-009 | Lighthouse en páginas de contenido                 | ≥ 90 rendimiento, a11y, SEO | Lighthouse (local, en `pnpm verify` desde F04)                      |
