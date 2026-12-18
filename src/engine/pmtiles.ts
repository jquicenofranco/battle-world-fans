// SPDX-License-Identifier: AGPL-3.0-or-later
// Lectura de teselas desde PMTiles por peticiones de rango (ADR 0003).
import { TerrariumMeshPlugin, XYZTilesOverlay } from '3d-tiles-renderer/plugins';
import type { PMTiles } from 'pmtiles';
import { SRGBColorSpace, Texture } from 'three';

const ZXY = /\/(\d+)\/(\d+)\/(\d+)(\.\w+)?$/;

/** Devuelve una `fetchData` compatible con las fuentes de 3d-tiles-renderer. */
export function pmFetch(archive: PMTiles) {
  return async (url: string, opts?: { signal?: AbortSignal }) => {
    const m = ZXY.exec(url);
    if (!m) throw new Error(`URL de tesela inválida: ${url}`);
    const tile = await archive.getZxy(Number(m[1]), Number(m[2]), Number(m[3]), opts?.signal);
    if (!tile) throw new Error(`Tesela ausente: ${url}`);
    return new Response(tile.data);
  };
}

type Source = { fetchData: ReturnType<typeof pmFetch> };

/**
 * Imagen desde varios PMTiles por orden (detalle → planeta). Si ninguno tiene la tesela, usa la
 * ancestra más cercana del último archivo y la recorta con createImageBitmap: el navegador
 * decodifica y escala fuera del hilo principal, sin recodificar (MUN-008, NFR-001).
 */
export function pmImageryOverlay(archives: PMTiles[], levels: number, baseMaxZoom: number) {
  const overlay = new XYZTilesOverlay({ url: 'pm://imagery/{z}/{x}/{y}.webp', levels });
  const base = archives[archives.length - 1] as PMTiles;
  const source = (overlay as unknown as { imageSource: TileSource }).imageSource;
  source.fetchItem = async ([x, y, z], signal) => {
    for (const a of archives) {
      const t = await a.getZxy(z, x, y, signal);
      if (t) return toTexture(await createImageBitmap(new Blob([t.data]), BITMAP));
    }
    // Ancestro más cercano: primero en el archivo de detalle (zonas de alto detalle), luego la base.
    let dz = 1;
    let t: Awaited<ReturnType<PMTiles['getZxy']>>;
    if (archives.length > 1)
      for (; z - dz > baseMaxZoom && !t; dz++)
        t = await archives[0]?.getZxy(z - dz, x >> dz, y >> dz, signal);
    if (t) dz--;
    else {
      dz = Math.max(z - baseMaxZoom, 1);
      t = await base.getZxy(z - dz, x >> dz, y >> dz, signal);
    }
    if (!t) throw new Error(`Tesela ausente: ${z}/${x}/${y}`);
    const n = 2 ** dz;
    const s = 256 / n;
    const bmp = await createImageBitmap(new Blob([t.data]), (x % n) * s, (y % n) * s, s, s, {
      ...BITMAP,
      resizeWidth: 256,
      resizeHeight: 256,
      resizeQuality: 'medium',
    });
    return toTexture(bmp);
  };
  return overlay;
}

type TileSource = { fetchItem: (t: [number, number, number], s?: AbortSignal) => Promise<Texture> };
const BITMAP: ImageBitmapOptions = {
  premultiplyAlpha: 'none',
  colorSpaceConversion: 'none',
  imageOrientation: 'flipY',
};
// Mismos ajustes que TiledImageSource.processBufferToTexture de 3d-tiles-renderer.
function toTexture(bmp: ImageBitmap) {
  const t = new Texture(bmp);
  t.generateMipmaps = false;
  t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Relieve Terrarium leído de un PMTiles (ADR 0002). */
export class PMTerrainPlugin extends TerrariumMeshPlugin {
  constructor(
    private archive: PMTiles,
    options: ConstructorParameters<typeof TerrariumMeshPlugin>[0],
  ) {
    super({ ...options, url: 'pm://terrain/{z}/{x}/{y}.png' });
  }

  override async loadRootTileset() {
    const root = await super.loadRootTileset();
    // super sustituye fetchData por fetch(); lo redirigimos al archivo PMTiles.
    const self = this as unknown as { _source: Source; tiles: { downloadQueue: Queue } };
    const fetchPM = pmFetch(this.archive);
    self._source.fetchData = (url, opts) =>
      self.tiles.downloadQueue.add(
        url,
        { priority: -performance.now() },
        () => fetchPM(url, opts),
        opts?.signal,
      );
    return root;
  }
}

type Queue = {
  add: (
    key: string,
    item: object,
    cb: () => Promise<Response>,
    signal?: AbortSignal,
  ) => Promise<Response>;
};
