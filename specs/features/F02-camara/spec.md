# F02 — Cámara pro

**Fase**: 2 · **Estado**: Implementada en local (ver docs/ESTADO.md) · **Depende de**: F01 · **NFR**: 001, 002, 003

## Objetivo

La cámara es lo que el usuario siente: navegación grab-the-globe con inercia, inclinación automática, colisión suave y vuelos van Wijk interrumpibles, con estado reflejado en la URL. Módulo `engine/camera/` con lógica pura testeable sin GPU.

## Diseño clave

- La matemática (van Wijk, slerp, easing, amortiguación, inclinación automática, resortes) vive en funciones puras sin Three.js de escena → tests unitarios deterministas.
- Base de controles: camera-controls vs `GlobeControls` extendido, decidido en ADR 0005 tras prototipo de 1 día de cada uno.

## Requisitos

### Gestos

- **CAM-001** CUANDO el usuario arrastra (clic izquierdo / un dedo), el punto de superficie bajo el puntero DEBE permanecer bajo el puntero (error ≤ 2 px).
- **CAM-002** CUANDO el usuario usa rueda/trackpad/pellizco, el zoom DEBE dirigirse al punto bajo el puntero, no al centro.
- **CAM-003** CUANDO el usuario arrastra con clic derecho, Ctrl + arrastre o dos dedos, la cámara DEBE inclinar y rotar, con inclinación máxima de 85°.
- **CAM-004** CUANDO el usuario hace doble clic/doble toque, la cámara DEBE ejecutar un flyTo corto hacia ese punto (altitud ÷ 3).
- **CAM-005** CUANDO el usuario activa la brújula, la cámara DEBE orientarse al norte en 600 ms.
- **CAM-006** El teclado DEBE soportar: flechas (desplazar), +/− (zoom), Q/E (rotar), R (norte), con el foco en el canvas.

### Sensación

- **CAM-010** La velocidad de desplazamiento y zoom DEBE ser proporcional a la altitud.
- **CAM-011** Al soltar, la inercia DEBE decaer exponencialmente con τ ≈ 350 ms, calculada con `deltaTime` (mismo recorrido a 30 y 144 FPS: diferencia de posición final < 1 %).
- **CAM-012** Inclinación automática: alt ≥ 3 000 km → pitch 0° (nadir); alt ≤ 300 km → interpolación suave hasta ~60° a nivel de ciudad (≤ 5 km). Continuidad C¹ (sin saltos de derivada).
- **CAM-013** La cámara NO DEBE bajar de 50 m sobre el relieve; la corrección DEBE ser un empuje suave (≤ 200 ms), nunca un salto.
- **CAM-014** La altitud DEBE estar en [50 m, 40 000 km] con resortes suaves en los bordes.

### flyTo (van Wijk y Nuij, 2003)

- **CAM-020** `flyTo` DEBE implementar la curva de zoom óptimo con ρ ≈ 1,42 sobre la distancia de gran círculo `u1` y anchos de vista `w0`, `w1` derivados de la altitud; la posición se interpola con slerp sobre la esfera.
  `b_i = (w1² − w0² ± ρ⁴u1²) / (2·w_i·ρ²·u1)`, `r_i = ln(−b_i + √(b_i²+1))`, `S = (r1 − r0)/ρ` (signo + en b0, − en b1). Caso degenerado u1 ≈ 0: zoom puro `S = |ln(w1/w0)|/ρ`.
- **CAM-021** Duración = f(S) acotada a [1,2 s, 6 s], easing easeInOutCubic sobre el parámetro del camino.
- **CAM-022** Heading y pitch se interpolan aparte; el pitch final se aplica en el último 30 % del vuelo. Heading por el camino angular más corto.
- **CAM-023** CUANDO empieza un flyTo, el motor DEBE solicitar con prioridad alta los tiles del encuadre final.
- **CAM-024** SI al 85 % del vuelo los tiles finales no han cargado, ENTONCES el tramo final DEBE desacelerar (hasta +1,5 s máx.) en lugar de mostrar tiles borrosos.
- **CAM-025** CUANDO el usuario hace cualquier gesto durante un vuelo, el vuelo DEBE cancelarse y su velocidad actual convertirse en inercia; la promesa resuelve `'interrupted'`.
- **CAM-026** SI el destino no define vista, ENTONCES se DEBE calcular desde el bbox del polígono del dominio (centro y altitud que lo encuadre con 15 % de margen).
- **CAM-027** DONDE `prefers-reduced-motion` esté activo, flyTo DEBE sustituirse por un fundido de 400 ms.

### URL

- **CAM-030** El hash `#lat,lon,alt,heading,pitch` DEBE reflejar la cámara (`replaceState` durante el movimiento, throttle ≥ 250 ms; `pushState` al fin de un flyTo).
- **CAM-031** CUANDO se carga una URL con hash válido, la cámara DEBE empezar en esa vista; SI el hash es inválido, ENTONCES se ignora y se usa la vista por defecto.
- **CAM-032** CUANDO el usuario pulsa Atrás/Adelante, la cámara DEBE volar a la vista del hash restaurado.

## Criterios de aceptación

| ID        | Dado / Cuando / Entonces                                                                                      | Método   |
| --------- | ------------------------------------------------------------------------------------------------------------- | -------- |
| AC-CAM-01 | Dados w0, w1, u1 de referencia, `S` y la trayectoria coinciden con `d3.interpolateZoom` (tolerancia 1e-6)     | unit     |
| AC-CAM-02 | Dado un vuelo antípoda, duración = 6 s; vuelo de 10 km, duración ≥ 1,2 s                                      | unit     |
| AC-CAM-03 | Dada inercia simulada a 30, 60 y 144 Hz, posición final difiere < 1 %                                         | unit     |
| AC-CAM-04 | Dada la curva de pitch automático, derivada continua en 300 km y 3 000 km                                     | unit     |
| AC-CAM-05 | Dados 10 vuelos de prueba scriptados, 0 frames > 50 ms                                                        | perf     |
| AC-CAM-06 | Dado un vuelo en curso, cuando arrastro, la velocidad angular del frame siguiente difiere < 10 % de la previa | e2e/perf |
| AC-CAM-07 | Dado un arrastre en escritorio, el punto agarrado se mantiene bajo el cursor (≤ 2 px)                         | e2e      |
| AC-CAM-08 | Dada una URL con hash compartida, al abrirla la vista coincide (±1 m alt, ±0,0001°)                           | e2e      |
| AC-CAM-09 | Dada la cámara a 60 m, cuando hago zoom in, nunca queda < 50 m sobre el terreno                               | e2e      |
| AC-CAM-10 | Dado reduced-motion, flyTo es un fundido de 400 ms                                                            | e2e      |
| AC-CAM-11 | Hash inválido (`#abc`, lat > 90) no rompe la carga                                                            | unit     |
