# F05 — Vida y efectos de dominio

**Fase**: 5 · **Estado**: Implementada en local, parcial (ver docs/ESTADO.md) · **Depende de**: F03, F04 · **NFR**: 001, 002

## Objetivo

"Vida a escala de satélite": puntos de luz, estelas, humo, clima y brillo; nunca figuras. El planeta se mueve sin salir del presupuesto de FPS. Orden de implementación: Escudo → rutas → luces → resto de efectos.

## Requisitos

### Sistemas de vida (GPU)

- **VID-001** Tráfico: partículas instanciadas que recorren `routes.geojson`, animadas en el shader de vértices por parámetro de tiempo (WebGL, ADR 0006). Caravana = punto cálido en tierra; barco = punto con estela sobre agua; nave = punto brillante a baja altura.
- **VID-002** Límite de partículas: Alto 50 000, Medio 20 000, Bajo 8 000.
- **VID-003** Pulso urbano: las luces nocturnas respiran levemente con densidad según `lifeDensity`.
- **VID-004** Humo/vapor con billboards + ruido en Metropolitia, Technopolis y Killville.
- **VID-005** Clima regional: tormentas eléctricas sobre Doomgard, polvo en desiertos, nieve en polos.
- **VID-006** Ola de encendido: las luces se encienden progresivamente al cruzar el terminador.
- **VID-007** LOD de vida: > 2 000 km solo luces y rutas mayores (`density ≥ 0,6`); por debajo, rutas locales, humo y detalles. Toda aparición/desaparición con fundido.
- **VID-008** MIENTRAS haya vida animada visible y la cámara esté quieta, el render DEBE ir a un mínimo de 30 FPS (no a la tasa máxima).
- **VID-009** NO DEBE renderizarse ninguna figura humana ni silueta de personaje.

### Efectos de dominio (TSL), activables por la capa "efectos"

| ID      | Dominio          | Efecto                                                                                                                         |
| ------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| VID-020 | El Escudo        | Campo de energía vertical translúcido y pulsante a lo largo del muro: fresnel, bandas que recorren el muro, chispas en fisuras |
| VID-021 | Doomstadt        | Árbol cósmico con brillo tenue en ramas y partículas de luz cayendo; luces ceremoniales en el castillo                         |
| VID-022 | Deadlands        | Niebla volumétrica gris-verdosa, desaturación local, nubes bajas                                                               |
| VID-023 | Perfection       | Superficie metálica especular y patrón geométrico de luces frías                                                               |
| VID-024 | New Xandar       | Colmenas bioluminiscentes y enjambres de partículas oscuras                                                                    |
| VID-025 | Greenland        | Brillo gamma nocturno y bruma verdosa diurna                                                                                   |
| VID-026 | Limbo            | Cúpula de fuerza visible, cielo interior rojizo, destellos de fuego                                                            |
| VID-027 | Weirdworld       | Isla flotante con sombra en el mar y cascadas de partículas                                                                    |
| VID-028 | Warzone          | Destellos intermitentes en la tierra de nadie                                                                                  |
| VID-029 | Metropolitia     | Ríos de metal fundido emisivos visibles desde órbita                                                                           |
| VID-030 | Isla de Agamotto | Niebla que se disipa solo a < 50 km                                                                                            |
| VID-031 | Arcadia          | Agua turquesa luminosa alrededor de la isla                                                                                    |

- **VID-040** Cada efecto DEBE tener variante para perfil Bajo (o desactivarse en Bajo) y coste medido individualmente en `docs/PERFORMANCE.md`.

## Criterios de aceptación

| ID        | Dado / Cuando / Entonces                                                                              | Método |
| --------- | ----------------------------------------------------------------------------------------------------- | ------ |
| AC-VID-01 | Con todos los sistemas activos, recorrido de 30 s cumple NFR-001 (escritorio) y NFR-002 (móvil, Bajo) | perf   |
| AC-VID-02 | Al cruzar 2 000 km de altitud no aparece/desaparece nada de golpe (video revisado)                    | visual |
| AC-VID-03 | Con cámara quieta y vida activa, la tasa de render es ≥ 30 y < tasa máxima                            | e2e    |
| AC-VID-04 | El Escudo se ve como un hito continuo de costa a costa desde órbita                                   | visual |
| AC-VID-05 | En WebGL 2, las rutas se animan sin compute shaders                                                   | e2e    |
| AC-VID-06 | Desactivar la capa de efectos elimina su coste (FPS vuelve a la línea base ± 5 %)                     | perf   |
