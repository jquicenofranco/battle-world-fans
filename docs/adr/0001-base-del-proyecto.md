# ADR 0001 — Base del proyecto: herramientas, versiones y licencias

- **Estado**: Aceptada (2026-12-17)
- **Specs**: BASE-001, BASE-013, BASE-014, C-034, C-040, C-047

## Decisión

- **Node 24 LTS + pnpm 11** (`.nvmrc`, `engines`, `packageManager`). Versiones exactas en `package.json` (`saveExact: true` en `pnpm-workspace.yaml`).
- **Astro 7.5.2** (la spec pide ≥ 5; se usa la última estable), **Svelte 5**, **nanostores** (Svelte consume sus stores de forma nativa: no hace falta `@nanostores/svelte`, que además no existe en npm).
- **TypeScript 6.0.3**, no 7.0.2: `@astrojs/check`, Volar y `@astrojs/svelte` aún declaran `typescript < 7`. Se sube cuando lo admitan.
- **Biome 2.6.11** (lint y formato), **Vitest 5**, **Playwright 1.66** (Chromium, Firefox, WebKit).
- **Fuente**: Inter Variable vía `@fontsource-variable/inter` (OFL-1.1), autoalojada en el bundle.
- **Licencias**: código AGPL-3.0-or-later; textos y arte originales CC BY-SA 4.0 (ver `LICENSE`).
- **Allowlist de dependencias**: licencias libres compatibles con GPLv3, en `scripts/licenses.mjs`. `pnpm licenses:check` falla con cualquier otra (probado en `tests/unit/licenses.test.ts`). Se aceptan `BlueOak-1.0.0` (permisiva, aprobada por la OSI) y `CC-BY-4.0` (solo datos, p. ej. tablas de compatibilidad de navegadores).
- **Verificación**: `pnpm verify` = check → licenses:check → test → build → size → e2e. Hook `pre-push` en `.githooks/` (activado por el script `prepare`).

## Consecuencias

- Sin CI remota por ahora (`specs/backlog-publicacion.md`): el hook de pre-push es la red de seguridad.
