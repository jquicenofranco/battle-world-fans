# SPDX-License-Identifier: AGPL-3.0-or-later
"""Zona de alto detalle de Doomstadt (MUN-008), procedural y reproducible.

Lee /tiles/world/imagery.pmtiles (z7) y escribe /tiles/world/imagery-detail.pmtiles con
teselas z8-14 solo en la zona, cada vez más estrecha hacia el centro (LEVELS): z8-11 en ±5°,
z12 hasta la muralla exterior, z13 hasta la intermedia y z14 (~10 m/px) en el núcleo.
La base se amplía desde z7 (bilineal) y encima se pinta la ciudad (avenidas radiales,
cuadrícula de calles, edificios, murallas en anillo, río y castillo central).
El motor pide primero este archivo y, si no tiene la tesela, cae al de todo el planeta.
"""
import math

import numpy as np
from osgeo import gdal
from pmtiles.reader import MmapSource, Reader
from pmtiles.tile import Compression, TileType, zxy_to_tileid
from pmtiles.writer import Writer

gdal.UseExceptions()
OUT = '/tiles/world'
CENTER = (0.0, 5.0)  # lon, lat (src/data/layout.json → doomstadt)
# zoom → semiancho (grados) alrededor del centro; murallas en 0,55 / 1,4 / 2,6°
LEVELS = {8: 5.0, 9: 5.0, 10: 5.0, 11: 5.0, 12: 3.0, 13: 1.5, 14: 0.75}
ZMIN, ZMAX = min(LEVELS), max(LEVELS)
ZONE = (CENTER[0] - 5.0, CENTER[1] - 5.0, CENTER[0] + 5.0, CENTER[1] + 5.0)  # oeste, sur, este, norte


def tile_lonlat(z, x, y):
    """Lon/lat (grados) de cada píxel de una tesela XYZ Web Mercator de 256 px."""
    n = 2 ** z
    px = (x + (np.arange(256) + 0.5) / 256) / n
    py = (y + (np.arange(256) + 0.5) / 256) / n
    lon = px * 360 - 180
    lat = np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * py))))
    return np.meshgrid(lon, lat)


def decode(data):
    gdal.FileFromMemBuffer('/vsimem/in.webp', data)
    arr = gdal.Open('/vsimem/in.webp').ReadAsArray()
    gdal.Unlink('/vsimem/in.webp')
    return np.moveaxis(arr[:3], 0, -1).astype(np.float32)


def encode(rgb):
    mem = gdal.GetDriverByName('MEM').Create('', 256, 256, 3, gdal.GDT_Byte)
    for b in range(3):
        mem.GetRasterBand(b + 1).WriteArray(rgb[..., b])
    gdal.GetDriverByName('WEBP').CreateCopy('/vsimem/o.webp', mem, options=['QUALITY=85'])
    f = gdal.VSIFOpenL('/vsimem/o.webp', 'rb')
    gdal.VSIFSeekL(f, 0, 2)
    size = gdal.VSIFTellL(f)
    gdal.VSIFSeekL(f, 0, 0)
    data = bytes(gdal.VSIFReadL(1, size, f))
    gdal.VSIFCloseL(f)
    gdal.Unlink('/vsimem/o.webp')
    return data


def hash2(a, b):
    h = np.sin(a * 127.1 + b * 311.7) * 43758.5453
    return h - np.floor(h)


def city(base, lon, lat):
    """Pinta la ciudad sobre la base. Distancias en grados alrededor del centro."""
    dx = (lon - CENTER[0]) * math.cos(math.radians(CENTER[1]))
    dy = lat - CENTER[1]
    r = np.hypot(dx, dy)
    ang = np.arctan2(dy, dx)
    rgb = base.copy()
    inside = r < 3.6 + 0.4 * np.sin(ang * 5)
    # manzanas: cuadrícula girada 12°, color por manzana
    c, s = math.cos(0.21), math.sin(0.21)
    u, v = (dx * c - dy * s) / 0.018, (dx * s + dy * c) / 0.018
    bu, bv = np.floor(u), np.floor(v)
    roof = hash2(bu, bv)
    # edificios: 8×8 parcelas por manzana (~250 m), tejado propio y callejones (~25 m)
    lu, lv = u * 8, v * 8
    lot = 0.85 + 0.3 * hash2(np.floor(lu), np.floor(lv))
    lot = np.where(np.minimum(lu % 1, lv % 1) < 0.1, 0.7, lot)
    block = np.stack([96 + roof * 60, 88 + roof * 40, 78 + roof * 30], -1) * lot[..., None]
    dens = np.clip(1.2 - r / 3.6, 0, 1)[..., None]
    rgb = np.where(inside[..., None], rgb * (1 - 0.85 * dens) + block * 0.85 * dens, rgb)
    street = (np.minimum(u - bu, v - bv) < 0.12) & inside
    rgb[street] = rgb[street] * 0.45 + np.array((40, 38, 36)) * 0.55
    # parques en manzanas sueltas
    park = inside & (hash2(bu + 7, bv + 3) > 0.93)
    rgb[park] = (62, 96, 52)
    # avenidas radiales y murallas en anillo
    spoke = (np.abs(((ang / (2 * math.pi) * 16) % 1) - 0.5) > 0.47) & inside & (r > 0.2)
    rgb[spoke] = (178, 168, 140)
    for ring in (0.55, 1.4, 2.6):
        wall = np.abs(r - ring) < 0.012
        rgb[wall] = (58, 62, 54)
    # río que cruza la capital
    river = np.abs(dy - 0.35 * np.sin(dx * 1.7) + 0.2) < 0.03 + 0.01 * np.sin(dx * 9)
    rgb[river & (r < 4)] = (36, 78, 104)
    # castillo central: piedra oscura con brillo verde-bronce
    keep = r < 0.16
    rgb[keep] = np.array((52, 64, 46)) + 30 * hash2(np.floor(dx / 0.0025), np.floor(dy / 0.0025))[keep][:, None]
    rgb[(r > 0.16) & (r < 0.18)] = (120, 140, 70)
    return np.clip(rgb, 0, 255)


def main():
    with open(f'{OUT}/imagery.pmtiles', 'rb') as f:
        src = Reader(MmapSource(f))
        base_cache = {}

        def base_tile(z, x, y):
            """Recorta y amplía (bilineal) la tesela z7 que contiene (z, x, y)."""
            k = z - 7
            px, py = x >> k, y >> k
            if (px, py) not in base_cache:
                base_cache[(px, py)] = decode(src.get(7, px, py))
            img = base_cache[(px, py)]
            n = 2 ** k

            def axis(o):  # shortcut: sin vecinas, el borde de cada tesela z7 se repite
                c = np.clip((o * 256 + np.arange(256) + 0.5) / n - 0.5, 0, 255)
                i0 = np.floor(c).astype(int)
                return i0, np.minimum(i0 + 1, 255), (c - i0)[:, None]

            x0, x1, fx = axis(x - (px << k))
            y0, y1, fy = axis(y - (py << k))
            rows = img[y0] * (1 - fy[..., None]) + img[y1] * fy[..., None]
            return rows[:, x0] * (1 - fx) + rows[:, x1] * fx

        tiles = []
        for z, e in LEVELS.items():
            n = 2 ** z
            x0 = int((CENTER[0] - e + 180) / 360 * n)
            x1 = int((CENTER[0] + e + 180) / 360 * n)
            ty = lambda lat: int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)  # noqa: E731
            y0, y1 = ty(CENTER[1] + e), ty(CENTER[1] - e)
            for x in range(x0, x1 + 1):
                for y in range(y0, y1 + 1):
                    lon, lat = tile_lonlat(z, x, y)
                    rgb = city(base_tile(z, x, y), lon, lat)
                    tiles.append((zxy_to_tileid(z, x, y), encode(rgb.astype(np.uint8))))
            print(f'  detalle z{z}: {(x1 - x0 + 1) * (y1 - y0 + 1)} teselas', flush=True)

    tiles.sort()
    with open(f'{OUT}/imagery-detail.pmtiles', 'wb') as f:
        w = Writer(f)
        for tid, data in tiles:
            w.write_tile(tid, data)
        e7 = lambda v: int(v * 1e7)  # noqa: E731
        w.finalize({
            'tile_type': TileType.WEBP, 'tile_compression': Compression.NONE,
            'min_zoom': ZMIN, 'max_zoom': ZMAX,
            'min_lon_e7': e7(ZONE[0]), 'min_lat_e7': e7(ZONE[1]),
            'max_lon_e7': e7(ZONE[2]), 'max_lat_e7': e7(ZONE[3]),
            'center_zoom': ZMIN, 'center_lon_e7': e7(CENTER[0]), 'center_lat_e7': e7(CENTER[1]),
        }, {'name': 'battleworld-imagery-detail', 'attribution': 'Battleworld Atlas (proyecto de fans)'})
    print(f'Listo: {len(tiles)} teselas de detalle')


if __name__ == '__main__':
    main()
