#!/bin/sh
# SPDX-License-Identifier: AGPL-3.0-or-later
# Planeta de prueba para la comparación de motores (F00).
set -eu
python3 /pipeline/spike/procedural.py /work/spike.tif 4096 2015
rm -rf /work/spike-tiles
gdal2tiles --profile=geodetic --tmscompatible --xyz -z 0-4 -w none --processes=4 \
  --tiledriver=WEBP /work/spike.tif /work/spike-tiles > /dev/null
find /work/spike-tiles -name '*.kml' -delete
rm -rf /tiles/spike && cp -r /work/spike-tiles /tiles/spike
echo "Teselas: $(find /tiles/spike -name '*.webp' | wc -l)"
