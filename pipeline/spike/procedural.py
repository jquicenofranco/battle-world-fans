# SPDX-License-Identifier: AGPL-3.0-or-later
"""Planeta de prueba para comparar motores (F00). Lo sustituye el placeholder de F01.

Ruido fBm de valor 3D muestreado sobre la esfera: no hay costura en el antimeridiano.
Uso: python3 procedural.py <salida.tif> [ancho] [semilla]
"""
import sys

import numpy as np
from osgeo import gdal


def value_noise(p, seed):
    """Ruido de valor 3D con interpolación suave. p: (3, N) en float32."""
    i = np.floor(p).astype(np.int64)
    f = p - i
    u = f * f * (3 - 2 * f)
    out = np.zeros(p.shape[1], np.float32)
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                h = (i[0] + dx) * 73856093 ^ (i[1] + dy) * 19349663 ^ (i[2] + dz) * 83492791 ^ seed
                h = (h * 2654435761) & 0xFFFFFFFF
                v = (h / 0xFFFFFFFF).astype(np.float32)
                w = (u[0] if dx else 1 - u[0]) * (u[1] if dy else 1 - u[1]) * (u[2] if dz else 1 - u[2])
                out += v * w
    return out


def main():
    path = sys.argv[1]
    width = int(sys.argv[2]) if len(sys.argv) > 2 else 4096
    seed = int(sys.argv[3]) if len(sys.argv) > 3 else 2015
    height = width // 2

    lon = np.linspace(-np.pi, np.pi, width, endpoint=False, dtype=np.float32) + np.pi / width
    lat = np.linspace(np.pi / 2, -np.pi / 2, height, endpoint=False, dtype=np.float32) - np.pi / height / 2
    lon, lat = np.meshgrid(lon, lat)
    p = np.stack([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)]).reshape(3, -1)

    h = np.zeros(p.shape[1], np.float32)
    amp, freq = 1.0, 1.5
    for octave in range(7):
        h += amp * (value_noise(p * freq, seed + octave) - 0.5)
        amp *= 0.5
        freq *= 2.0
    h = h.reshape(height, width)
    h = (h - h.min()) / (h.max() - h.min())

    sea = 0.52
    land = np.clip((h - sea) / (1 - sea), 0, 1)
    ice = np.abs(lat) > np.radians(72)
    rgb = np.empty((3, height, width), np.float32)
    deep, shallow = np.array([12, 32, 70]), np.array([30, 90, 130])
    low, high = np.array([70, 110, 55]), np.array([150, 130, 100])
    t = np.clip(h / sea, 0, 1)
    for c in range(3):
        water = deep[c] + (shallow[c] - deep[c]) * t
        ground = low[c] + (high[c] - low[c]) * land
        rgb[c] = np.where(h < sea, water, ground)
        rgb[c] = np.where(ice, 235, rgb[c])

    ds = gdal.GetDriverByName("GTiff").Create(path, width, height, 3, gdal.GDT_Byte)
    ds.SetGeoTransform((-180, 360 / width, 0, 90, 0, -180 / height))
    ds.SetProjection("EPSG:4326")
    for c in range(3):
        ds.GetRasterBand(c + 1).WriteArray(rgb[c].astype(np.uint8))
    ds.FlushCache()


if __name__ == "__main__":
    main()
