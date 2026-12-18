# SPDX-License-Identifier: AGPL-3.0-or-later
"""Zonas de alto detalle (MUN-008): Doomstadt + 10 ciudades, procedurales y reproducibles.

Lee /tiles/world/imagery.pmtiles (z7) y escribe /tiles/world/imagery-detail.pmtiles con
teselas z8-14 solo en las zonas. Doomstadt se estrecha hacia el centro (LEVELS): z8-11 en ±5°,
z12 hasta la muralla exterior, z13 hasta la intermedia y z14 (~10 m/px) en el núcleo.
Las ciudades de CITIES llegan a z12 (~38 m/px) en ±1° y z8-11 en ±1,5°, cada una con su estilo.
La base se amplía desde z7 (bilineal) y encima se pinta la ciudad.
El motor pide primero este archivo y, si no tiene la tesela, cae al de todo el planeta;
por eso todas las zonas van en un solo archivo.
"""
import math
import time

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
CITY_LEVELS = {8: 1.5, 9: 1.5, 10: 1.5, 11: 1.5, 12: 1.0}  # semiancho en grados «de suelo»
CITY_QUALITY = 70  # WebP; Doomstadt sigue en 85
# slug de src/data/layout.json → (lon, lat, estilo). Sin subterráneos ni del cielo; ninguna pisa
# la zona ±5° de Doomstadt (y si la pisara, gana Doomstadt: sus teselas se escriben primero).
# ang = giro de la cuadrícula (rad); bu/bv = tamaño de manzana (grados); roof/var = tejado base y
# variación; street = calzada; park = fracción de manzanas verdes; fx = rasgos propios.
CITIES = {
    'dominio-2099': (54, 2, dict(ang=0.0, bu=0.008, bv=0.008, roof=(52, 56, 72), var=(40, 40, 70),
                                  street=(18, 16, 30), park=0.02, fx=('neon',))),
    'technopolis': (36, 40, dict(ang=0.785, bu=0.012, bv=0.012, roof=(140, 146, 152), var=(40, 40, 40),
                                 street=(66, 70, 78), park=0.04, fx=())),
    'metropolitia': (-26, -34, dict(ang=0.35, bu=0.016, bv=0.016, roof=(70, 54, 48), var=(30, 20, 16),
                                    street=(28, 22, 20), park=0.0, fx=('lava',))),
    'killville': (12, -35, dict(ang=0.1, bu=0.02, bv=0.014, roof=(104, 92, 80), var=(50, 30, 16),
                                street=(48, 44, 40), park=0.0, fx=('wall',))),
    'egyptia': (14, 35, dict(ang=0.0, bu=0.007, bv=0.007, roof=(186, 156, 112), var=(30, 26, 20),
                             street=(160, 132, 92), park=0.03, fx=('river',))),
    'reino-de-manhattan': (20, -6, dict(ang=0.5, bu=0.006, bv=0.024, roof=(96, 96, 102), var=(60, 56, 50),
                                        street=(44, 44, 48), park=0.0, fx=('central',))),
    'utopolis': (12, 22, dict(ang=0.2, bu=0.02, bv=0.02, roof=(206, 202, 188), var=(30, 30, 30),
                              street=(150, 148, 138), park=0.3, fx=())),
    'monarquia-de-m': (-2, 44, dict(ang=0.0, bu=0.012, bv=0.012, roof=(150, 104, 80), var=(40, 30, 20),
                                    street=(96, 84, 72), park=0.06, fx=('radial', 'wall'))),
    'x-topia': (-150, 33, dict(ang=0.6, bu=0.014, bv=0.014, roof=(118, 138, 150), var=(30, 30, 40),
                               street=(58, 68, 80), park=0.05, fx=('canal',))),
    'the-regency': (-26, 10, dict(ang=0.0, bu=0.015, bv=0.015, roof=(128, 118, 98), var=(40, 36, 30),
                                  street=(70, 66, 60), park=0.08, fx=('wall', 'radial'))),
}
CITY_R = 0.85  # radio de la mancha urbana (grados de suelo)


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


def encode(rgb, quality=85):
    mem = gdal.GetDriverByName('MEM').Create('', 256, 256, 3, gdal.GDT_Byte)
    for b in range(3):
        mem.GetRasterBand(b + 1).WriteArray(rgb[..., b])
    gdal.GetDriverByName('WEBP').CreateCopy('/vsimem/o.webp', mem, options=[f'QUALITY={quality}'])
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


def styled_city(base, lon, lat, clon, clat, st):
    """Ciudad genérica con el estilo st; el color se mezcla con la base para que case."""
    dx = (lon - clon) * math.cos(math.radians(clat))
    dy = lat - clat
    r = np.hypot(dx, dy)
    ang = np.arctan2(dy, dx)
    seed = hash2(np.float64(clon), np.float64(clat)) * 6.28
    edge = CITY_R * (1 + 0.12 * np.sin(ang * 5 + seed) + 0.06 * np.sin(ang * 11 + 2 * seed))
    inside = r < edge
    c, s = math.cos(st['ang']), math.sin(st['ang'])
    u, v = (dx * c - dy * s) / st['bu'], (dx * s + dy * c) / st['bv']
    bu, bv = np.floor(u) + clon, np.floor(v) + clat
    roof = hash2(bu, bv)[..., None]
    lu, lv = u * 6, v * 6
    lot = 0.85 + 0.3 * hash2(np.floor(lu) + seed, np.floor(lv))
    lot = np.where(np.minimum(lu % 1, lv % 1) < 0.12, 0.7, lot)[..., None]
    block = (np.array(st['roof']) + roof * np.array(st['var'])) * lot
    block = block * 0.75 + base * 0.25
    dens = np.clip(1.25 - r / edge, 0, 1)[..., None]
    rgb = np.where(inside[..., None], base * (1 - 0.9 * dens) + block * 0.9 * dens, base)
    street = (np.minimum(u % 1, v % 1) < 0.12) & inside
    rgb[street] = rgb[street] * 0.4 + np.array(st['street']) * 0.6
    park = inside & (hash2(bu + 7, bv + 3) < st['park'])
    rgb[park] = base[park] * 0.3 + np.array((60, 96, 52)) * 0.7
    fx = st['fx']
    if 'neon' in fx:  # calles con luces cian y magenta alternas
        glow = street & (hash2(bu + 1, bv) > 0.6)
        rgb[glow] = np.where(hash2(bu, bv + 9)[glow][:, None] > 0.5, (40, 210, 230), (220, 50, 180))
    if 'lava' in fx:  # canales de lava que alimentan la industria
        flow = np.abs(np.sin(dx * 9 + np.sin(dy * 7) * 1.5)) < 0.03
        rgb[flow & inside] = (236, 96, 24)
        rgb[(np.abs(np.sin(dx * 9 + np.sin(dy * 7) * 1.5)) < 0.08) & ~flow & inside] *= (1.4, 0.9, 0.6)
    if 'river' in fx:  # río norte-sur con vegas verdes
        off = dx - 0.12 * np.sin(dy * 4)
        rgb[(np.abs(off) < 0.09) & (r < CITY_R * 1.6)] = (78, 116, 58)
        rgb[(np.abs(off) < 0.025) & (r < CITY_R * 1.6)] = (40, 82, 104)
    if 'central' in fx:  # gran parque rectangular alineado con la cuadrícula
        cu, cv = dx * c - dy * s, dx * s + dy * c
        rgb[(np.abs(cu) < 0.05) & (np.abs(cv) < 0.22)] = (58, 98, 50)
    if 'canal' in fx:  # canales en vez de algunas calles
        ch = street & (hash2(np.floor(u / 3), 5) > 0.5)
        rgb[ch] = (34, 74, 108)
    if 'radial' in fx:  # avenidas radiales hacia el palacio
        spoke = (np.abs(((ang / (2 * math.pi) * 8) % 1) - 0.5) > 0.48) & inside & (r > 0.06)
        rgb[spoke] = np.array(st['street']) * 1.6
        rgb[r < 0.05] = np.array(st['roof']) * 0.8
    if 'wall' in fx:
        rgb[np.abs(r - edge * 0.98) < 0.006] = (60, 60, 56)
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

        tiles = {}

        def zone(levels, clon, clat, paint, quality, name):
            t0, n0 = time.time(), len(tiles)
            k = 1 / math.cos(math.radians(clat))  # semiancho en lon «de suelo»
            for z, e in levels.items():
                n = 2 ** z
                ew = e * k if paint is not city else e
                x0 = int((clon - ew + 180) / 360 * n)
                x1 = int((clon + ew + 180) / 360 * n)
                ty = lambda lat: int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)  # noqa: E731
                y0, y1 = ty(clat + e), ty(clat - e)
                for x in range(x0, x1 + 1):
                    for y in range(y0, y1 + 1):
                        tid = zxy_to_tileid(z, x, y)
                        if tid in tiles:  # zona ya pintada (Doomstadt va primero y gana)
                            continue
                        lon, lat = tile_lonlat(z, x, y)
                        rgb = paint(base_tile(z, x, y), lon, lat)
                        tiles[tid] = encode(rgb.astype(np.uint8), quality)
            print(f'  {name}: {len(tiles) - n0} teselas en {time.time() - t0:.0f} s', flush=True)

        zone(LEVELS, CENTER[0], CENTER[1], city, 85, 'doomstadt')
        for slug, (clon, clat, st) in CITIES.items():
            zone(CITY_LEVELS, clon, clat,
                 lambda b, lo, la, clon=clon, clat=clat, st=st: styled_city(b, lo, la, clon, clat, st),
                 CITY_QUALITY, slug)

    pts = [(CENTER[0] - 5, CENTER[1] - 5), (CENTER[0] + 5, CENTER[1] + 5)]
    for clon, clat, _ in CITIES.values():
        pts += [(clon - 2.2, clat - 1.5), (clon + 2.2, clat + 1.5)]
    ZONE = (min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts))
    with open(f'{OUT}/imagery-detail.pmtiles', 'wb') as f:
        w = Writer(f)
        for tid, data in sorted(tiles.items()):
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
