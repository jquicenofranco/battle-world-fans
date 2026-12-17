# SPDX-License-Identifier: AGPL-3.0-or-later
# Pipeline del mundo: GDAL 3.13.3 estable (MIT) + NumPy + pmtiles (BSD-3).
FROM ghcr.io/osgeo/gdal:ubuntu-small-3.13.3@sha256:64250faf833c06d4b21afce4c27190039ba7ab58d70f0eebc87cf77d929c0b40
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3-pip \
 && pip install --no-cache-dir --break-system-packages pmtiles==3.8.2 \
 && apt-get purge -y python3-pip && apt-get autoremove -y && rm -rf /var/lib/apt/lists/*
