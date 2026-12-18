# F00 — Base del proyecto

**Fase**: 0 · **Estado**: Implementada · **Depende de**: — · **Constitución**: C-016, C-020, C-021, C-034

## Objetivo

Repositorio funcional con el esqueleto del sitio, el layout persistente, la calidad automatizada y el entorno de desarrollo local sobre Node, sobre el que las siguientes fases solo añaden.

## Fuera de alcance

Motor 3D (F01), contenido real (F04). **CI y publicación**: fuera del plan por decisión del propietario (ver `backlog-publicacion.md`). Esto aplaza el criterio del requerimiento "build verde en CI; una página de prueba desplegada": en F00 se sustituye por "`pnpm verify` verde en local".

## Requisitos

- **BASE-001** El repo DEBE usar Astro ≥ 5, TypeScript estricto (`strict: true`, `noUncheckedIndexedAccess: true`), Svelte 5, nanostores y pnpm, con versiones exactas en `package.json`.
- **BASE-002** El repo DEBE tener scripts `dev`, `build`, `preview`, `check` (astro check + biome), `test` (Vitest), `test:e2e` (Playwright), `size` (presupuesto JS), `licenses:check` y `verify` (todos los anteriores, en orden).
- **BASE-003** `AtlasLayout.astro` DEBE incluir `<ClientRouter />` y un contenedor de globo con `transition:persist` que sobreviva a la navegación entre páginas.
- **BASE-004** Toda página DEBE mostrar en el pie el aviso legal literal de C-016.
- **BASE-005** DEBE existir `/acerca` con el aviso legal y la sección de solicitudes de retiro con el email `juan_camilo_quiceno@hotmail.com` (C-017).
- **BASE-006** DEBEN existir páginas de prueba `/` y `/dominios/prueba` para verificar la persistencia del layout.
- **BASE-007** `pnpm verify` DEBE ser la puerta de calidad de cada fase: ejecuta check, licenses:check, test, build, size y e2e, y termina con código ≠ 0 si algo falla. CI y publicación están en `backlog-publicacion.md`.
- **BASE-008** El entorno de desarrollo DEBE levantarse con dos comandos: `pnpm dev` (sitio en `http://localhost:4321` con recarga en caliente, Node LTS en el host, fijado en `.nvmrc` y `engines`) y `docker compose up -d tiles` (Caddy sirviendo `tiles/` con peticiones Range y CORS hacia el sitio; se usa a partir de F01). El servicio `pipeline` se define en F01 y se ejecuta bajo demanda.
- **BASE-016** `pnpm verify` DEBE ejecutarse en el host, incluidos los navegadores de Playwright (`pnpm exec playwright install`). El sitio y el globo se prueban en navegadores del host porque la GPU no llega a los contenedores.
- **BASE-017** El README DEBE documentar la instalación desde cero (Node LTS, pnpm, navegadores de Playwright, Docker Desktop) y las imágenes de Docker DEBEN fijarse por versión y digest.
- **BASE-009** SI el JS inicial supera 450 KB gzip, ENTONCES `pnpm size` DEBE fallar (NFR-006).
- **BASE-010** El sitio NO DEBE emitir cookies ni peticiones a orígenes distintos del propio, salvo Google Analytics después de que el visitante lo acepte (C-020, C-021, C-049).
- **BASE-011** DEBEN existir `docs/adr/0001-*.md`, `docs/ASSETS.md`, `docs/ASSETS-PENDIENTES.md`, `docs/PERFORMANCE.md` (plantilla) y `README.md` con instrucciones de desarrollo.
- **BASE-012** La fuente tipográfica DEBE autoalojarse (sin Google Fonts), tener licencia OFL y no imitar la tipografía de títulos de Marvel (C-015).
- **BASE-013** SI una dependencia (directa o transitiva) tiene licencia fuera de la allowlist de ADR 0001, ENTONCES `pnpm licenses:check` y `pnpm verify` DEBEN fallar indicando paquete y licencia (C-040, C-043).
- **BASE-014** El repo DEBE incluir `LICENSE` con el texto de AGPL-3.0-or-later, un aviso de que textos y arte originales van bajo CC BY-SA 4.0 y la exclusión de las marcas y conceptos de Marvel/Disney (C-047). Los archivos de código llevan cabecera SPDX `AGPL-3.0-or-later`.
- **BASE-015** Toda la lógica de verificación vive en scripts del repo, no en la configuración de una CI, para que la futura CI solo llame a `pnpm verify` (C-045).

## Criterios de aceptación

| ID         | Dado / Cuando / Entonces                                                                                                                                                                                                          | Método |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| AC-BASE-01 | Dado un clon limpio, cuando ejecuto `pnpm i && pnpm build`, entonces termina sin errores ni warnings de tipos                                                                                                                     | verify |
| AC-BASE-02 | Dado cualquier página, cuando la cargo, entonces el pie contiene el texto literal de C-016                                                                                                                                        | e2e    |
| AC-BASE-03 | Dado `/`, cuando navego a `/dominios/prueba` por enlace, entonces el elemento del globo es el mismo nodo DOM (marcador `data-mount-id` inalterado)                                                                                | e2e    |
| AC-BASE-04 | Dado cualquier página sin haber aceptado la analítica, cuando registro todas las peticiones de red, entonces todas son same-origin y `document.cookie === ''`                                                                     | e2e    |
| AC-BASE-05 | Dado un clon limpio, `pnpm verify` ejecuta check, licenses:check, test, build, size y e2e, y falla si alguno falla                                                                                                                | local  |
| AC-BASE-06 | Dado un clon limpio, `pnpm i && pnpm dev` deja el sitio en `http://localhost:4321` y un cambio en un `.astro` se refleja sin reiniciar; `docker compose up -d tiles` responde 206 a una petición Range sobre un archivo de prueba | manual |
| AC-BASE-07 | Dado `/acerca`, entonces contiene un enlace `mailto:juan_camilo_quiceno@hotmail.com`                                                                                                                                              | e2e    |
| AC-BASE-08 | Dado que añado una dependencia con licencia no libre (fixture), cuando corro `pnpm verify`, entonces falla en `licenses:check`                                                                                                    | verify |
