# Constitución del proyecto

Reglas no negociables. Una spec, tarea o PR que contradiga alguna se rechaza; cambiarlas exige decisión explícita del propietario del proyecto y ADR.

## 1. Identidad

- **C-001** El sitio se llama "Battleworld Atlas: un proyecto de fans". "Marvel" NO DEBE aparecer en el dominio web ni en el título principal.
- **C-002** Es un sitio de fans, no oficial y sin ánimo de lucro: sin anuncios, tienda, donaciones ni monetización de ningún tipo.

## 2. Propiedad intelectual

- **C-010** Prohibidos los logos y emblemas: Marvel, Secret Wars y emblemas de personajes (escudos con letras, casco de Doom como marca, símbolo X-Men, araña, etc.).
- **C-011** Prohibido el arte oficial o de terceros: viñetas, portadas, mapa oficial de Battleworld, capturas de películas, fotos de actores, fan art ajeno.
- **C-012** No se dibujan personajes reconocibles. Los personajes existen solo como texto.
- **C-013** Arquitectura "inspirada, no copiada": ningún modelo reproduce un diseño concreto de una viñeta.
- **C-014** Todos los textos son originales. Prohibido copiar de wikis, Wikipedia o cómics (las fuentes se consultan solo para datos).
- **C-015** Tipografías y paleta propias; no se imita la tipografía de títulos de Marvel. Las fuentes DEBEN tener licencia libre (SIL OFL o equivalente).
- **C-016** Aviso legal visible en el pie de TODAS las páginas y en "Acerca de", con este texto literal:
  > Sitio de fans no oficial y sin ánimo de lucro. Sin afiliación con Marvel Entertainment ni The Walt Disney Company. Todos los personajes, nombres y conceptos pertenecen a sus respectivos dueños. Todo el arte de este sitio es original.
- **C-017** "Acerca de" incluye una sección "Solicitudes de retiro" con:
  - el email de contacto `juan_camilo_quiceno@hotmail.com` (decisión del propietario, Q1), como enlace `mailto:` visible y en texto plano (sin formularios, porque no hay backend; sin ofuscación que impida leerlo a lectores de pantalla);
  - qué incluir en la solicitud: URL de la página, qué contenido y por qué (titular del derecho o representante);
  - el compromiso: acuse de recibo en ≤ 7 días y, mientras se revisa, el contenido señalado se retira de forma preventiva.
    Cada solicitud y su resolución se registran en `docs/RETIROS.md` sin datos personales del solicitante.
- **C-018** Ante la duda sobre un recurso visual: placeholder neutro + entrada en `docs/ASSETS-PENDIENTES.md`.
- **C-019** Todo asset en `public/` y `pipeline/` tiene origen documentado en `docs/ASSETS.md` (autor, herramienta, licencia). Un asset sin origen no se despliega.

## 3. Arquitectura y privacidad

- **C-020** Sin backend: sitio 100 % estático. Sin base de datos, cuentas ni formularios. Sin cookies ni analítica salvo la excepción C-049, que solo se activa con consentimiento previo del visitante.
- **C-021** En tiempo de ejecución, la única dependencia de red externa permitida es el hosting de tiles propio del proyecto (en local, el contenedor `tiles`; al publicar, Backblaze B2), más Google Analytics tras consentimiento (C-049). Nada de tokens de Cesium ion, Mapbox, CDNs de fuentes, etc. Todo lo demás se autoaloja.
- **C-022** `localStorage` solo guarda preferencias no personales (intro vista, capas, calidad, modo spoiler).
- **C-023** El motor 3D es un módulo TS puro (`src/engine/`), sin imports de Astro ni Svelte. La UI habla con él solo vía nanostores y la API pública de `Globe`.
- **C-024** El contenido es HTML navegable sin 3D: el globo es mejora progresiva, nunca requisito.

## 4. Calidad

- **C-030** Prioridad en conflictos: fluidez > transiciones > realismo > vida > contenido.
- **C-031** No se avanza de fase sin cumplir sus criterios de aceptación.
- **C-032** Cada fase cierra con: build verde, tests verdes, métricas NFR medidas, informe (hecho / pendiente / decisiones), capturas o video, ADRs en `docs/adr/`.
- **C-033** Si una decisión técnica del stack resulta inviable, se propone alternativa justificada (ADR en estado "Propuesta") ANTES de desviarse.
- **C-034** TypeScript estricto; Biome sin errores; versiones fijadas en `package.json` (sin `^`/`~`).
- **C-035** Accesibilidad AA, `prefers-reduced-motion` y navegación por teclado son requisitos, no pulido.

## 5. Software libre

- **C-040** Toda dependencia de runtime y de desarrollo DEBE tener licencia aprobada por la OSI o la FSF (MIT, BSD, ISC, Apache-2.0, MPL-2.0, LGPL, GPL, AGPL…). Licencias "gratuitas pero propietarias" (p. ej. la licencia "Standard No Charge" de GSAP) NO cumplen.
- **C-041** Toda herramienta de producción de assets y del pipeline DEBE ser software libre (Blender, QGIS, GRASS GIS, GDAL, Krita, GIMP, Inkscape, Python científico…). Prohibidos Gaea, World Machine, Substance, Photoshop y similares.
- **C-042** Node se usa solo donde es necesario: el sitio (Astro, servidor de desarrollo, Vitest, Playwright), en el host. Todo lo demás (pipeline del mundo y servidor de tiles local) corre en Docker Compose con imágenes fijadas por versión y digest. **Excepción aprobada por el propietario**: Docker Desktop se puede usar porque es solo desarrollo local; no se distribuye ni forma parte del sitio.
- **C-043** `pnpm verify` (y la futura CI) DEBE fallar si entra una dependencia con licencia fuera de la lista permitida (`pnpm licenses list` + script de allowlist).
- **C-044** Todo asset (textura, modelo, fuente, sonido) DEBE tener licencia libre compatible (CC0, CC BY, CC BY-SA, OFL) o ser obra original del proyecto; se registra en `docs/ASSETS.md`.
- **C-045** Servicios (hosting, forge, CI) no son software que se distribuya, pero el sitio NO DEBE depender de APIs propietarias de un proveedor: salida estática pura + PMTiles, desplegable en cualquier servidor estático (incluido uno autoalojado con Caddy/nginx). Servicios previstos: `backlog-publicacion.md`.
- **C-047 Licencia del proyecto**: código bajo **AGPL-3.0-or-later**; textos y arte originales bajo **CC BY-SA 4.0**. Los nombres, personajes y conceptos de Marvel/Disney no se licencian (no son nuestros) y así lo dice el `LICENSE`. La allowlist de dependencias (C-043) DEBE contener solo licencias compatibles con GPLv3 (MIT, BSD, ISC, Apache-2.0, MPL-2.0, LGPL-3.0, GPL-3.0, AGPL-3.0, OFL para fuentes); se excluyen GPL-2.0-only y CDDL.
- **C-048 Fuente citada**: la fuente de los datos de dominios y personajes es **Wikipedia** (artículo «Battleworld», CC BY-SA 4.0). DEBE citarse con enlace en cada ficha de dominio y de personaje y en «Acerca de» (`src/lib/site.ts → DATA_SOURCES`). Los textos siguen siendo originales (C-014).
- **C-046 Excepción Higgsfield** (IA generativa propietaria, autorizada por el propietario del proyecto): solo para assets de producción listados en `reference/higgsfield.md`, cuando mejoren de forma visible el resultado y no exista alternativa libre razonable en tiempo. Reglas: presupuesto de créditos aprobado antes de gastar, prompt revisado antes de generar, sin nombres de personajes, marcas ni obras de Marvel en los prompts, y cada salida revisada contra §2 y registrada (prompt, modelo, fecha, coste, términos de uso) en `docs/ASSETS.md`. Nunca en runtime.
- **C-049 Excepción Google Analytics** (servicio propietario, autorizado por el propietario del proyecto el 2026-12-18, ADR 0007): solo para contar visitas y su país. Reglas: no se carga nada de Google hasta que el visitante pulsa «Aceptar» en el aviso; «Rechazar» tiene el mismo peso visual; la elección se puede cambiar en «Acerca de»; sin Google Signals, sin publicidad y retención de 2 meses; sin plan de pago. «Acerca de» explica qué se recoge.

## 6. Definición de terminado (proyecto)

- [ ] Ningún logo, emblema, viñeta, portada ni arte oficial en repo ni sitio (auditoría de `public/` y `pipeline/` antes de cada deploy).
- [ ] Aviso legal en todas las páginas y contacto de retiro.
- [ ] Sin backend; sin cookies ni peticiones a terceros en runtime antes del consentimiento de analítica (C-049, verificado por test e2e de red).
- [ ] Todos los textos de dominios originales y con `verified: true`.
- [ ] NFR cumplidos y documentados en `docs/PERFORMANCE.md`.
- [ ] Auditoría de licencias verde: dependencias, herramientas y assets libres (C-040..C-044); assets de Higgsfield registrados (C-046).
- [ ] `pnpm world:build` regenera el mundo completo de forma reproducible.
- [ ] README con desarrollo, pipeline y deploy.
