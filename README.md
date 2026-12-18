# Battleworld Atlas: un proyecto de fans

Globo 3D interactivo y guía de viaje imaginaria por los dominios de Battleworld.

> Sitio de fans no oficial y sin ánimo de lucro. Sin afiliación con Marvel Entertainment ni The Walt Disney Company. Todos los personajes, nombres y conceptos pertenecen a sus respectivos dueños. Todo el arte de este sitio es original.
>
> Es arte de fans, hecho por gusto y sin cobrar nada, para imaginar y teorizar cómo podría verse Battleworld en la próxima película.

Las especificaciones están en [`specs/`](specs/README.md) y las decisiones técnicas en [`docs/adr/`](docs/adr/).

## Requisitos

- **Node 24 LTS** y **pnpm 11** (`corepack enable` instala la versión de `packageManager`).
- **Docker** (Docker Desktop en Windows y macOS): solo para el servidor de tiles y el pipeline del mundo.
- Para las pruebas en navegador: `pnpm exec playwright install chromium firefox webkit`.

## Desarrollo

```sh
pnpm install            # dependencias y hook de pre-push
pnpm world:placeholder  # genera el mundo en tiles/world (Docker, ~25 min y ~7 GB de RAM, solo la primera vez)
pnpm tiles:up           # servidor de teselas en http://localhost:8090 (Caddy, Docker)
pnpm dev                # sitio en http://localhost:4321
```

Para probar el build de producción en local: `pnpm build && pnpm preview` (con `pnpm tiles:up` en marcha).

Atajos útiles: `?debug` muestra el panel de métricas del motor; `?calidad=bajo|medio|alto` fija el perfil.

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
node tests/perf/globo.mjs    # abre Chrome con ventana, hace 10 vuelos y mide los frames
```

## Pipeline del mundo

Corre en el contenedor `pipeline` (GDAL 3.13.3 fijado por digest + NumPy + pmtiles). `pipeline/world/placeholder.py` lee `src/data/layout.json` y genera, con semilla fija y a 16 384 × 8 192 px, el relieve (Terrarium, z0–6), la imagen (WebP, z0–7) y las fronteras de los dominios (GeoJSON). `pipeline/world/detail.py` añade las zonas de alto detalle: Doomstadt (WebP, z8–14; z14 ≈ 10 m/px solo en el núcleo) y 10 ciudades más hasta z12 (≈ 38 m/px), todo en `imagery-detail.pmtiles` (~200 MB, ~12 min con `pnpm world:detail`).

## Licencia

Código bajo AGPL-3.0-or-later; textos y arte originales bajo CC BY-SA 4.0. Detalles y exclusiones en [`LICENSE`](LICENSE).

## Contribuir

Cualquiera puede hacer fork, abrir issues y proponer cambios con pull requests. Solo el mantenedor hace merge a `main`.
