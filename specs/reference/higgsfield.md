# Uso de Higgsfield (excepción C-046)

Higgsfield es la única herramienta propietaria permitida. Sirve para producir assets puntuales que se versionan en el repo; nunca se usa en runtime ni en el build. Regla general: **si existe una vía libre con calidad equivalente en un tiempo razonable, se usa la vía libre**. Se especifica ahora; no se genera nada hasta la fase indicada y siguiendo el plan de créditos de abajo.

## Usos aprobados (por orden de impacto)

| #   | Asset                                                                                                                                                             | Fase | Cantidad     | Intentos máx. | Por qué Higgsfield                                                                  | Alternativa libre si falla o no hay créditos        |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ------------ | ------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------- |
| H1  | Mallas base de los 7 hitos 3D (castillo con árbol cósmico, tramo del Escudo, fortaleza de Doomgard, ciudad flotante, coliseo-autódromo, isla flotante, pirámides) | F06  | 7 GLB        | 2 por hito    | Ahorra semanas de modelado; el hito es lo que más se ve a nivel de ciudad           | Modelado en Blender con geometry nodes (más tiempo) |
| H2  | Texturas de detalle tileables de biomas fantásticos sin equivalente CC0: suelo gamma, metal geométrico, colmena orgánica, ceniza muerta, cristal de gruta         | F06  | ≤ 6 imágenes | 2 por textura | No hay CC0 de estos materiales; cerca del suelo marcan la identidad de cada dominio | Texturas CC0 genéricas retocadas en Krita           |
| H3  | Knowhere (luna): malla o textura                                                                                                                                  | F03  | 1            | 2             | Solo si la versión procedural en Blender no convence en revisión visual             | Blender procedural (opción por defecto)             |

Total máximo: 14 generaciones; lo esperado es 7–10 (más los borradores de los pilotos).

## Usos descartados

No aportan lo suficiente o los cubre el propio motor: imágenes Open Graph (capturas del globo), imagen de fallback (captura del globo), intro y tours (se renderizan en tiempo real), sol, cielo y efectos (shaders), concept art o moodboards (no se publican), video, música, sonido, textura global del planeta (tiene que estar georreferenciada y ser coherente con el relieve) y cualquier imagen de personajes (C-012).

## Plan de créditos (Q9)

Objetivo: no perder créditos ni por gasto inútil ni por caducidad.

**Antes de gastar nada**

1. Consultar el saldo y si los créditos caducan. Si caducan antes de F06, se adelanta solo el lote que convenga (las texturas H2 no dependen del motor) o no se compran más hasta entonces.
2. Consultar el coste por generación de cada modelo candidato (imagen y 3D) y anotarlo en `docs/ASSETS.md`.
3. Repartir el saldo: **80 % para el plan y 20 % de reserva para reintentos**. La reserva solo se usa con aprobación.
4. Escribir todos los prompts del lote en `docs/ASSETS-PENDIENTES.md` y aprobarlos juntos. No se itera "probando a ver qué sale".

**Pilotos (calibran calidad y coste antes de comprometer el lote)**
5. Piloto de imagen: 1 textura H2 (el suelo gamma), en borrador.
6. Piloto 3D: 1 hito H1 (el más sencillo, las pirámides). Se prueba con su pipeline completo: importar en Blender, LOD, KTX2 y verlo en el globo.
7. Si un piloto no sirve tras 2 intentos, se cancela esa categoría entera y se usa la alternativa libre. Así se pierden como mucho 2 generaciones, no 7.

**Lote**
8. Con los pilotos aprobados, se genera el resto de la categoría en una sola sesión, con los prompts ya aprobados.
9. El modelo más barato que dé la calidad del piloto. Resolución final y escalado solo cuando hacen falta.
10. Máximo 2 intentos por asset. Al tercer fallo, alternativa libre.

**Control**
11. Cada generación anotada en `docs/ASSETS.md` con prompt, modelo, coste y resultado (usado o descartado).
12. Se para al llegar al 80 % del saldo planificado, aunque falten assets: lo que falte se hace con la vía libre.
13. Orden de prioridad si el saldo no alcanza: H1 (hitos) > H2 (texturas) > H3 (Knowhere).

**Licencia de las salidas**
14. Antes del piloto, leer los términos de uso vigentes de Higgsfield. Si no permiten publicar las salidas en un sitio público no comercial, no se gasta nada.
15. Si las salidas no admiten derechos de autor según esos términos o la ley aplicable, se publican como CC0 y se anota.

## Reglas de contenido (C-010..C-014)

- Prompts genéricos y descriptivos: nada de nombres de personajes, de dominios con marca, de Marvel ni de Secret Wars. Ejemplo para H1: _"colossal gothic fortress of dark stone with green-bronze metal roofs, a gigantic luminous tree growing through its central keep, aerial view, game-ready, neutral lighting"_.
- Revisión visual de cada salida: se descarta si recuerda a un diseño concreto de cómic o película.
- Se registran prompt, modelo, fecha, coste y términos de uso vigentes (paso 14 del plan).
