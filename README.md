# Battleworld Atlas: un proyecto de fans

Globo 3D interactivo y guía de viaje imaginaria por los dominios de Battleworld.

> Sitio de fans no oficial y sin ánimo de lucro. Sin afiliación con Marvel Entertainment ni The Walt Disney Company. Todos los personajes, nombres y conceptos pertenecen a sus respectivos dueños. Todo el arte de este sitio es original.

Las especificaciones están en [`specs/`](specs/README.md) y las decisiones técnicas en [`docs/adr/`](docs/adr/).

## Requisitos

- **Node 24 LTS** y **pnpm 11** (`corepack enable` instala la versión de `packageManager`).
- **Docker** (Docker Desktop en Windows y macOS): solo para el servidor de tiles y el pipeline del mundo.
- Para las pruebas en navegador: `pnpm exec playwright install chromium firefox webkit`.

## Desarrollo

```sh
pnpm install          # instala dependencias y activa el hook de pre-push
pnpm tiles:up         # servidor de tiles local en http://localhost:8090 (Caddy, Docker)
pnpm dev              # sitio en http://localhost:4321 con recarga en caliente
```

El sitio y el globo corren en el host, no en Docker: la GPU no llega a los contenedores.

## Verificación

```sh
pnpm verify           # check → licenses:check → test → build → size → e2e
```

`git push` ejecuta `pnpm verify` antes de enviar (`.githooks/pre-push`).

| Comando               | Qué hace                                                               |
| --------------------- | ---------------------------------------------------------------------- |
| `pnpm check`          | Tipos (astro check) y lint/formato (Biome)                             |
| `pnpm format`         | Corrige el formato con Biome                                           |
| `pnpm licenses:check` | Falla si alguna dependencia no tiene licencia libre compatible (C-040) |
| `pnpm test`           | Pruebas unitarias (Vitest)                                             |
| `pnpm size`           | Falla si el JS inicial de alguna página pasa de 450 KB gzip            |
| `pnpm test:e2e`       | Pruebas en Chromium, Firefox y WebKit sobre el build (Playwright)      |

## Medición de rendimiento

Las cifras oficiales se toman en un navegador real con GPU (`docs/PERFORMANCE.md`):

```sh
pnpm build && pnpm preview   # en otra terminal: pnpm tiles:up
node tests/perf/motor.mjs    # abre Chrome con ventana y mide la prueba de motores
```

## Pipeline del mundo

Corre en contenedores con GDAL ([imagen oficial](https://github.com/OSGeo/gdal), fijada por digest). En F00 solo existe el planeta de prueba de `pipeline/spike/`; el pipeline completo llega en la Fase 1.

## Licencia

Código bajo AGPL-3.0-or-later; textos y arte originales bajo CC BY-SA 4.0. Detalles y exclusiones en [`LICENSE`](LICENSE).
