# F03 — Atmósfera, astros, océano y calidad adaptativa

**Fase**: 3 · **Estado**: Implementada en local, parcial (ver docs/ESTADO.md) · **Depende de**: F01, F02

## Objetivo

Que el planeta parezca una foto satelital desde la órbita y tenga perspectiva aérea al bajar, con ciclo día/noche, y que el perfil Bajo funcione en móvil.

## Motor de render (R1, decidido en F00)

Verificar que @takram/three-atmosphere y three-clouds funcionan con `WebGPURenderer`/TSL en la versión vigente. Si no: ADR 0006 con alternativa (p. ej. atmósfera TSL propia basada en el modelo de Bruneton precalculado + nubes 2D animadas en todos los perfiles, o render de la capa atmosférica con WebGLRenderer compartiendo contexto). No se implementa F03 sin ese ADR.

## Requisitos

### Cielo y astros

- **ATM-001** El cielo tiene solo tres cuerpos: sol, Knowhere y el planeta. Sin estrellas por defecto.
- **ATM-002** El sol DEBE ser una esfera emisiva con corona y llamaradas sutiles animadas; NO DEBE tener rasgos humanos (C-012).
- **ATM-003** Knowhere DEBE ser una luna rocosa irregular de diseño original y abstracto; NO DEBE parecer una cabeza (revisión visual explícita).
- **ATM-004** DONDE el interruptor "cielo estrellado" esté activo, se DEBE mostrar un fondo de estrellas.

### Atmósfera, luz y nubes

- **ATM-010** Dispersión Rayleigh + Mie precalculada, cielo y perspectiva aérea sobre el terreno, luz solar según la hora.
- **ATM-011** Nubes volumétricas con sombra sobre el terreno, cobertura por región según `clouds` del dominio (densas en Deadlands, despejadas en Arcadia) y viento lento.
- **ATM-012** Ciclo día/noche continuo: 10 min por día simulado por defecto; controles para acelerar, pausar y fijar la hora (store `$time`).
- **ATM-013** Luces nocturnas: textura emisiva que se enciende con transición suave en el terminador.

### Océano

- **ATM-020** Material TSL de océano: normales animadas, especular solar, espuma costera (desde máscara de distancia a costa) y color por profundidad.

### Postprocesado

- **ATM-030** Tone mapping AgX, exposición suave, bloom solo en emisivos y SMAA, con la librería libre `postprocessing` (pmndrs) sobre WebGL (ADR 0006); aberración cromática opcional (off por defecto).

### Calidad adaptativa

- **ATM-040** Tres perfiles (Alto, Medio, Bajo) elegidos por GPU/memoria y FPS medido en los primeros 5 s; el usuario puede fijarlo manualmente (persistido en localStorage).
- **ATM-041** Perfil Bajo: nubes 2D animadas en vez de volumétricas, `errorTarget` mayor, resolución de render 75 %, menos partículas.
- **ATM-042** SI el FPS cae bajo el objetivo > 2 s seguidos, ENTONCES la resolución de render DEBE bajar en escalones (mín. 50 %) y subir de nuevo con histéresis.
- **ATM-043** Móviles arrancan en Bajo o Medio.

## Criterios de aceptación

| ID        | Dado / Cuando / Entonces                                                               | Método             |
| --------- | -------------------------------------------------------------------------------------- | ------------------ |
| AC-ATM-01 | Capturas desde órbita, 500 km y 2 km, de día, atardecer y noche, aprobadas en revisión | visual             |
| AC-ATM-02 | Knowhere y sol revisados: sin rasgos humanos ni parecido a una cabeza                  | visual             |
| AC-ATM-03 | Perfil Bajo en móvil de gama media 2023: ≥ 30 FPS estables en el recorrido de 30 s     | perf               |
| AC-ATM-04 | Perfil Alto en escritorio de gama media: ≥ 60 FPS                                      | perf               |
| AC-ATM-05 | FPS forzado bajo objetivo 2 s → escala de resolución baja; al recuperarse, sube        | unit (controlador) |
| AC-ATM-06 | Con hora fijada, la iluminación y las luces nocturnas coinciden con el terminador      | visual             |
| AC-ATM-07 | Sin peticiones de red nuevas a terceros (LUTs autoalojadas)                            | e2e                |
