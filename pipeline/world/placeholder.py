# SPDX-License-Identifier: AGPL-3.0-or-later
"""Mundo provisional de Battleworld (PLN-001..005, ADR 0002).

Lee /data/layout.json y genera, de forma reproducible (semilla fija):
  /tiles/world/terrain.pmtiles   relieve Terrarium PNG, XYZ Web Mercator, z0-6
  /tiles/world/imagery.pmtiles   color WebP, XYZ Web Mercator, z0-7
  /tiles/world/domains.geojson   fronteras de dominio (polígonos por slug)
Todo con NumPy + GDAL + pmtiles: software libre, sin pasos manuales.
"""
import json
import math
import os
import sys

import numpy as np
from osgeo import gdal, ogr, osr
from pmtiles.tile import Compression, TileType, zxy_to_tileid
from pmtiles.writer import Writer

gdal.UseExceptions()
gdal.SetConfigOption('GDAL_PAM_ENABLED', 'NO')  # sin preview-imagery.png.aux.xml
SEED = 2015
W, H = int(os.environ.get('WORLD_W', 16384)), int(os.environ.get('WORLD_H', 8192))
OUT = '/tiles/world'
MERC = 20037508.342789244

BIOMAS = {  # color base (sRGB) del placeholder; costuras bruscas entre dominios (MUN-009)
    'urbano': (96, 98, 104), 'montana': (110, 100, 88), 'nieve': (225, 230, 236),
    'pradera': (92, 130, 64), 'selva': (40, 96, 44), 'desierto': (196, 164, 112),
    'estepa': (150, 140, 92), 'gamma': (120, 170, 70), 'volcanico': (66, 50, 46),
    'rojo': (150, 70, 50), 'ruinas': (120, 110, 96), 'metal': (128, 136, 146),
    'niebla': (92, 104, 96), 'colmenas': (104, 90, 60), 'muro': (70, 72, 78),
}


def noise(shape, rng, octaves=6, base=4, strip=512):
    """fBm de ruido de valor sobre la esfera (periódico en longitud), por franjas de filas.

    Las rejillas salen del rng en el mismo orden que antes: el resultado no depende de strip.
    """
    h, w = shape
    n = 64
    grids = [rng.random((n, n, n)).astype(np.float32) for _ in range(octaves)]
    lats = np.linspace(math.pi / 2, -math.pi / 2, h)[:, None]
    lon = np.linspace(-math.pi, math.pi, w, endpoint=False)[None, :]
    total = np.zeros(shape, np.float32)
    for r0 in range(0, h, strip):
        lat = lats[r0:r0 + strip]
        x, y, z = np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat) * np.ones_like(lon)
        amp = 1.0
        for o, grid in enumerate(grids):
            f = base * 2 ** o
            px, py, pz = (((c + 1) * 0.5 * f) % n for c in (x, y, z))
            i, j, k = px.astype(int), py.astype(int), pz.astype(int)
            u, v, t = (a - a.astype(int) for a in (px, py, pz))
            u, v, t = (a * a * (3 - 2 * a) for a in (u, v, t))
            i1, j1, k1 = (i + 1) % n, (j + 1) % n, (k + 1) % n
            c = lambda a, b, d: grid[a, b, d]  # noqa: E731
            val = ((c(i, j, k) * (1 - u) + c(i1, j, k) * u) * (1 - v) + (c(i, j1, k) * (1 - u) + c(i1, j1, k) * u) * v) * (1 - t) \
                + ((c(i, j, k1) * (1 - u) + c(i1, j, k1) * u) * (1 - v) + (c(i, j1, k1) * (1 - u) + c(i1, j1, k1) * u) * v) * t
            total[r0:r0 + strip] += amp * (val - 0.5)
            amp *= 0.5
    return total


def build_world(layout):
    rng = np.random.default_rng(SEED)
    lat = np.linspace(90 - 90 / H, -90 + 90 / H, H, dtype=np.float32)[:, None]
    lon = np.linspace(-180 + 180 / W, 180 - 180 / W, W, dtype=np.float32)[None, :]
    doms = [d for d in layout['domains'] if not d.get('cielo')]
    surf = [d for d in doms if not d.get('bajo')]

    # distancia angular aproximada a cada centro (en grados), con envoltura en longitud
    def dist(d):
        dl = (lon - d['lon'] + 180) % 360 - 180
        return np.sqrt((dl * np.cos(np.radians(lat))) ** 2 + (lat - d['lat']) ** 2)

    n1 = noise((H, W), rng, 6, 3)
    land = np.zeros((H, W), np.float32)
    label = np.full((H, W), -1, np.int16)
    best = np.full((H, W), 1e9, np.float32)
    for idx, d in enumerate(surf):
        dd = dist(d)
        reach = d['r'] * (1.7 if not d.get('isla') else 1.3)
        land = np.maximum(land, 1 - dd / reach)
        score = dd / d['r']
        m = score < best
        best[m], label[m] = score[m], idx
    # supercontinente central continuo (lon ±100°, 75°N–78°S) con mares interiores por ruido
    cont = 1 - np.sqrt((lon / 100) ** 2 + ((lat + 3) / 76) ** 2)
    land = np.maximum(land, cont * 1.4)
    land += n1 * 0.45
    is_land = land > 0.05
    label[~is_land] = -1

    # relieve en metros
    n2 = noise((H, W), rng, 7, 6)
    elev = np.where(is_land, 80 + np.clip(land, 0, 1) * 900 + n2 * 1600, -3800 + n1 * 1500).astype(np.float32)
    for idx, d in enumerate(surf):
        m = label == idx
        if d['bioma'] in ('montana', 'nieve'):
            elev[m] += 1800 + np.abs(n2[m]) * 4000
        elif d['bioma'] == 'volcanico':
            elev[m] += 600 + np.abs(n2[m]) * 2500
    # El Escudo: cresta continua de costa a costa a ~45°S (PLN-001)
    e = layout['escudo']
    wall = np.exp(-((lat - e['lat']) / 0.35) ** 2) * ((lon > e['lonMin']) & (lon < e['lonMax']))
    elev = np.where(is_land, elev + wall * 5200, elev)
    elev = np.where(is_land, np.maximum(elev, 5), np.minimum(elev, -20))

    # color (MUN-009: costuras bruscas entre dominios; variación interna con ruido).
    # Por franjas de filas: a 16.384 × 8.192 el color entero en float no cabe en la VM de Docker.
    del best, cont, wall
    n3 = noise((H, W), rng, 5, 24)
    gy, gx = np.gradient(elev)
    hs = (-gx - gy) / (40_000_000 / W) * 6  # sombreado del relieve horneado (luz del noroeste)
    del gx, gy
    deep, shallow, beach, white = (np.array(c, np.float32) for c in
                                   ((8, 24, 58), (30, 92, 120), (200, 186, 140), (236, 240, 245)))
    tints = [np.array(BIOMAS[d['bioma']], np.float32) for d in surf]
    rgb = np.zeros((H, W, 3), np.uint8)
    for r0 in range(0, H, 512):
        s = slice(r0, r0 + 512)
        el, lab, isl = elev[s], label[s], is_land[s]
        t = np.clip((el + 2500) / 2500, 0, 1)[..., None] ** 2
        c = deep * (1 - t) + shallow * t
        for idx, base in enumerate(tints):
            m = lab == idx
            alt_c = base * np.array((0.78, 0.86, 0.72), np.float32)  # segundo tono del bioma
            k = np.clip(0.5 + n3[s][m] * 1.6, 0, 1)[:, None]
            c[m] = base * (1 - k) + alt_c * k
        coast = isl & (land[s] < 0.075)  # playas y tierras bajas junto a la costa
        c[coast] = c[coast] * 0.6 + beach * 0.4
        shade = np.clip(1 + np.where(isl, hs[s], 0) + n2[s] * 0.18, 0.55, 1.35)[..., None]
        c = np.where(isl[..., None], c * shade, c)
        c = np.where((el + n2[s] * 400 > 3400)[..., None], c * 0.25 + 0.75 * white, c)  # nieve
        c[np.abs(lat[s]) + n1[s] * 6 > 78] = (230, 237, 244)  # hielo polar
        rgb[s] = np.clip(c, 0, 255)
    ice = np.abs(lat) + n1 * 6 > 78
    elev = np.where(ice & (elev < 0), 30, elev)
    return elev, rgb, label, surf


def geo_ds(array, bands):
    drv = gdal.GetDriverByName('MEM')
    h, w = array.shape[:2]
    gtype = gdal.GDT_Float32 if array.dtype == np.float32 else gdal.GDT_Byte if array.dtype == np.uint8 else gdal.GDT_Int16
    ds = drv.Create('', w, h, bands, gtype)
    ds.SetGeoTransform((-180, 360 / w, 0, 90, 0, -180 / h))
    srs = osr.SpatialReference()
    srs.ImportFromEPSG(4326)
    ds.SetProjection(srs.ExportToWkt())
    for b in range(bands):
        ds.GetRasterBand(b + 1).WriteArray(array if bands == 1 else array[..., b])
    return ds


def terrarium(e):
    v = np.clip(np.round(e) + 32768, 0, 65535)  # metros enteros: B=0 y el PNG comprime mucho mejor
    r = np.floor(v / 256)
    g = np.floor(v - r * 256)
    b = np.floor((v - np.floor(v)) * 256)
    return np.stack([r, g, b], -1).astype(np.uint8)


def encode(rgb, fmt):
    h, w = rgb.shape[:2]
    mem = gdal.GetDriverByName('MEM').Create('', w, h, 3, gdal.GDT_Byte)
    for b in range(3):
        mem.GetRasterBand(b + 1).WriteArray(rgb[..., b])
    path = f'/vsimem/t.{fmt.lower()}'
    opts = ['QUALITY=82'] if fmt == 'WEBP' else ['ZLEVEL=6']
    gdal.GetDriverByName(fmt).CreateCopy(path, mem, options=opts)
    f = gdal.VSIFOpenL(path, 'rb')
    gdal.VSIFSeekL(f, 0, 2)
    size = gdal.VSIFTellL(f)
    gdal.VSIFSeekL(f, 0, 0)
    data = gdal.VSIFReadL(1, size, f)
    gdal.VSIFCloseL(f)
    gdal.Unlink(path)
    return bytes(data)


def write_pmtiles(src, path, zmax, kind):
    """Reproyecta a Web Mercator por bloques de 16×16 teselas y escribe PMTiles."""
    tiles = []
    for z in range(zmax + 1):
        n = 2 ** z
        block = min(n, 16)
        for by in range(0, n, block):
            for bx in range(0, n, block):
                size = 256 * block
                x0 = -MERC + bx / n * 2 * MERC
                x1 = -MERC + (bx + block) / n * 2 * MERC
                y1 = MERC - by / n * 2 * MERC
                y0 = MERC - (by + block) / n * 2 * MERC
                ds = gdal.Warp('', src, format='MEM', dstSRS='EPSG:3857', outputBounds=(x0, y0, x1, y1),
                               width=size, height=size, resampleAlg='bilinear')
                arr = ds.ReadAsArray()
                img = terrarium(arr.astype(np.float32)) if kind == 'terrain' else np.moveaxis(arr, 0, -1)
                for ty in range(block):
                    for tx in range(block):
                        tile = img[ty * 256:(ty + 1) * 256, tx * 256:(tx + 1) * 256]
                        tiles.append((zxy_to_tileid(z, bx + tx, by + ty),
                                      encode(tile, 'PNG' if kind == 'terrain' else 'WEBP')))
        if z == 2:
            gdal.Translate(f'{OUT}/preview-{kind}.png', ds, format='PNG', width=1024, height=1024) if kind == 'imagery' else None
        print(f'  {kind} z{z}: {n * n} teselas', flush=True)
    tiles.sort()
    with open(path, 'wb') as f:
        w = Writer(f)
        for tid, data in tiles:
            w.write_tile(tid, data)
        w.finalize({
            'tile_type': TileType.PNG if kind == 'terrain' else TileType.WEBP,
            'tile_compression': Compression.NONE,
            'min_zoom': 0, 'max_zoom': zmax,
            'min_lon_e7': -1800000000, 'min_lat_e7': -850511287,
            'max_lon_e7': 1800000000, 'max_lat_e7': 850511287,
            'center_zoom': 1, 'center_lon_e7': 0, 'center_lat_e7': 50000000,
        }, {'name': f'battleworld-{kind}', 'attribution': 'Battleworld Atlas (proyecto de fans) — placeholder'})


def borders(label, surf, path):
    small = label[::4, ::4].astype(np.int16)
    ds = geo_ds(small, 1)
    band = ds.GetRasterBand(1)
    band.SetNoDataValue(-1)
    drv = ogr.GetDriverByName('MEM')
    mem = drv.CreateDataSource('m')
    srs = osr.SpatialReference()
    srs.ImportFromEPSG(4326)
    srs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    lyr = mem.CreateLayer('d', srs, ogr.wkbPolygon)
    lyr.CreateField(ogr.FieldDefn('idx', ogr.OFTInteger))
    gdal.Polygonize(band, band.GetMaskBand(), lyr, 0)
    merged = {}
    for feat in lyr:
        i = feat.GetField('idx')
        g = feat.GetGeometryRef().Clone()
        merged[i] = merged[i].Union(g) if i in merged else g
    feats = []
    for i, g in sorted(merged.items()):
        g = g.Buffer(0.12).Buffer(-0.12).SimplifyPreserveTopology(0.1)
        feats.append({'type': 'Feature', 'properties': {'slug': surf[i]['slug']},
                      'geometry': json.loads(g.ExportToJson(['COORDINATE_PRECISION=3']))})
    with open(path, 'w', encoding='utf-8') as f:
        json.dump({'type': 'FeatureCollection', 'features': feats}, f, separators=(',', ':'))


def main():
    with open('/data/layout.json', encoding='utf-8') as f:
        layout = json.load(f)
    os.makedirs(OUT, exist_ok=True)
    print(f'Generando mundo {W}×{H} (semilla {SEED})…', flush=True)
    elev, rgb, label, surf = build_world(layout)
    assert elev.min() < -1000 and elev.max() > 4000, 'relieve fuera de rango'
    assert len(np.unique(label[label >= 0])) == len(surf), 'algún dominio quedó sin tierra'
    write_pmtiles(geo_ds(elev, 1), f'{OUT}/terrain.pmtiles', int(os.environ.get('TERRAIN_Z', 6)), 'terrain')
    write_pmtiles(geo_ds(rgb, 3), f'{OUT}/imagery.pmtiles', int(os.environ.get('IMAGERY_Z', 7)), 'imagery')
    borders(label, surf, f'{OUT}/domains.geojson')
    print('Listo:', ', '.join(f'{n} {os.path.getsize(f"{OUT}/{n}") // 1024} KB' for n in sorted(os.listdir(OUT))))


if __name__ == '__main__':
    sys.exit(main())
