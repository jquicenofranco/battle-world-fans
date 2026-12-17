# Backlog: publicación (fuera del plan actual)

Decisión del propietario (2026-12-17): **por ahora solo se desarrolla en local**. Lo que sigue queda especificado para no perderlo, pero no entra en ninguna fase hasta que el propietario lo active. Al activarlo se convierte en una feature con su propia spec.

## Decisiones ya tomadas

- **Repositorio**: GitHub, cuenta pública que se creará más adelante.
- **CI y publicación**: GitHub Actions. El workflow solo instala y ejecuta `pnpm verify` (la misma verificación que en local); un segundo job publica `dist/`.
- **Hosting del sitio**: Firebase Hosting, plan gratuito (subdominio `*.web.app`; dominio propio opcional, Q3).
- **Hosting de tiles**: Backblaze B2 (el propietario ya tiene cuenta). Compatible con S3, admite peticiones de rango y CORS, y su tráfico de salida es gratuito hasta un múltiplo del volumen almacenado; las condiciones se verifican al activar este backlog.

## Requisitos aplazados

| ID      | Requisito                                                                                                                       | Origen                                                  |
| ------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| PUB-001 | `.github/workflows/ci.yml`: en cada push a `main` y PR, install + `pnpm verify`                                                 | antes BASE-007                                          |
| PUB-002 | Job de publicación de `dist/` en Firebase Hosting cuando `main` está verde                                                      | antes BASE-008                                          |
| PUB-003 | Existe una URL pública con el sitio                                                                                             | antes AC-BASE-06 (criterio de Fase 0 del requerimiento) |
| PUB-004 | PMTiles versionados subidos a B2, con CORS limitado al dominio del sitio y `Cache-Control: public, max-age=31536000, immutable` | antes MUN-020, MUN-021                                  |
| PUB-005 | Una petición desde otro origen es rechazada por CORS y desde el sitio llegan las cabeceras de caché correctas                   | antes AC-MUN-03                                         |
| PUB-006 | SI el volumen de tiles supera la capa gratuita de B2, ENTONCES se baja un nivel global y se compensa con zonas de alto detalle  | antes MUN-023                                           |
| PUB-007 | Medición de NFR-004 y NFR-007 sobre la red real (en local se miden con 4G simulada)                                             | NFR                                                     |
| PUB-008 | Comprobar que Firebase Hosting no necesita servir rangos (los tiles van en B2) y que B2 sirve rangos detrás del CDN elegido     | riesgo                                                  |

## Lo que ya está preparado en el plan local para que publicar sea trivial

- Toda la verificación vive en `pnpm verify` (BASE-015).
- La URL base de tiles es configurable por entorno (MUN-022): local → `http://localhost:<puerto>` del contenedor `tiles`; producción → B2.
- Los PMTiles llevan nombre versionado desde F01.
