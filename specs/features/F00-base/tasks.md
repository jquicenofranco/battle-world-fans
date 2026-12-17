# F00 — Tareas

Orden secuencial salvo indicación `[P]` (paralelizable). Cada tarea cierra con su verificación.

- [x] **T00.1** `git init`, `.gitignore`, `.nvmrc` (Node LTS), pnpm, `LICENSE` (AGPL-3.0-or-later + aviso CC BY-SA 4.0, C-047). ADR 0001 (incluye allowlist de licencias). → BASE-001, BASE-011, BASE-014
- [x] **T00.1b** Script `licenses:check`: `pnpm licenses list --json` contra la allowlist; fixture que demuestre el fallo. → BASE-013, AC-BASE-08
- [x] **T00.2** Crear proyecto Astro 5 + `@astrojs/svelte` + TS estricto; fijar versiones exactas. → BASE-001
- [x] **T00.3** Biome (`biome.json`), script `check`. → BASE-002, C-034
- [x] **T00.4** `AtlasLayout.astro`: `<ClientRouter />`, `<div id="globe-root" transition:persist data-mount-id>`, `<slot />`, pie con aviso legal. Fuente autoalojada. → BASE-003, BASE-004, BASE-012
- [x] **T00.5** Páginas `index.astro`, `dominios/prueba.astro`, `acerca.astro` (sección de retiro según C-017). → BASE-005, BASE-006
- [x] **T00.6** [P] Vitest con un test de humo; Playwright (Chromium + Firefox + WebKit) con AC-BASE-02, 03, 04, 07. → BASE-002, BASE-010
- [x] **T00.7** [P] Script `size`: suma gzip de JS cargado por `/` en `dist/`, falla > 450 KB. → BASE-009
- [x] **T00.8** Script `verify` (check → licenses:check → test → build → size → e2e). → BASE-002, BASE-007, BASE-015
- [x] **T00.9** `.nvmrc` + `engines` (Node 24, pnpm 11); `compose.yaml` con el servicio `tiles` (Caddy fijado por digest, Range + CORS, archivo de prueba en `public/tiles/`); hook de pre-push con `pnpm verify` (riesgo R13); sección de instalación del README. → BASE-008, BASE-016, BASE-017, AC-BASE-05, AC-BASE-06
- [x] **T00.10** `docs/`: ADR 0001, ASSETS.md, ASSETS-PENDIENTES.md, PERFORMANCE.md (plantilla), README. → BASE-011
- [ ] **T00.11** Informe de fase (C-032).
