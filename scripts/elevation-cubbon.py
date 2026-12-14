"""Bakes the real lie of the land under Cubbon Park into src/data/cubbon-elevation.json.

    python3 scripts/elevation-cubbon.py

Needs numpy, tifffile and imagecodecs (pip install numpy tifffile imagecodecs). Downloads one
public tile of the Copernicus GLO-30 elevation model (30 m) from its open AWS bucket, no account.

GLO-30 is a surface model: it measures the tops of trees and roofs as well as the ground. To get
the ground, each spot takes a low value (the 15th percentile) of the 150 m around it, which drops
most trees and buildings, and the result is smoothed over about 60 m. So the game gets the park's
broad slopes and rises, not every small mound: a 30 m model can't tell a 2 m mound from a tree.

Elevation: Copernicus DEM GLO-30, (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH
2014-2018, provided under COPERNICUS by the European Union and ESA; all rights reserved.
"""
import json
import pathlib
import urllib.request

import numpy as np
import tifffile

TILE = 'Copernicus_DSM_COG_10_N12_00_E077_00_DEM'
URL = f'https://copernicus-dem-30m.s3.amazonaws.com/{TILE}/{TILE}.tif'
OUT = pathlib.Path(__file__).resolve().parent.parent / 'src' / 'data' / 'cubbon-elevation.json'

# Must match src/game/districts/cubbon/geo.ts
ORIGIN = (12.9755, 77.5945)
MAP_SCALE = 6
M_PER_DEG_LAT = 110_600
M_PER_DEG_LNG = 108_500
# The grid the game reads: game metres from the origin, every CELL, out to HALF each way.
CELL = 5
HALF = 180


def low_percentile(a, k, q):
    p = k // 2
    ap = np.pad(a, p, mode='edge')
    out = np.empty_like(a)
    for i in range(a.shape[0]):
        for j in range(a.shape[1]):
            out[i, j] = np.percentile(ap[i:i + k, j:j + k], q)
    return out


def gauss(a, s):
    r = int(3 * s)
    x = np.arange(-r, r + 1)
    k = np.exp(-x * x / (2 * s * s))
    k /= k.sum()
    ap = np.pad(a, r, mode='edge')
    b = np.apply_along_axis(lambda v: np.convolve(v, k, 'valid'), 1, ap)
    return np.apply_along_axis(lambda v: np.convolve(v, k, 'valid'), 0, b)


def main():
    path = pathlib.Path('/tmp') / f'{TILE}.tif'
    if not path.exists():
        urllib.request.urlretrieve(URL, path)
    page = tifffile.TiffFile(path).pages[0]
    dem = page.asarray().astype(np.float64)
    rows, cols = dem.shape  # 1 degree: N13 at row 0, E77 at column 0
    # a window well past the district, so the filters have the land around it
    r0, r1 = int((13 - 12.990) * rows), int((13 - 12.960) * rows) + 1
    c0, c1 = int((77.580 - 77) * cols), int((77.610 - 77) * cols) + 1
    win = dem[r0:r1, c0:c1]
    ground = gauss(low_percentile(win, 5, 15), 2.0)

    def at(lat, lng):
        fi = (13 - lat) * rows - r0 - 0.5
        fj = (lng - 77) * cols - c0 - 0.5
        i, j = int(np.floor(fi)), int(np.floor(fj))
        di, dj = fi - i, fj - j
        return (ground[i, j] * (1 - di) * (1 - dj) + ground[i + 1, j] * di * (1 - dj)
                + ground[i, j + 1] * (1 - di) * dj + ground[i + 1, j + 1] * di * dj)

    n = HALF * 2 // CELL + 1
    heights = []
    for zi in range(n):
        z = -HALF + zi * CELL
        for xi in range(n):
            x = -HALF + xi * CELL
            lat = ORIGIN[0] - z * MAP_SCALE / M_PER_DEG_LAT
            lng = ORIGIN[1] + x * MAP_SCALE / M_PER_DEG_LNG
            heights.append(round(float(at(lat, lng)), 1))
    out = {
        'source': 'Copernicus DEM GLO-30 (tile N12 E077), ground estimated from the surface model',
        'attribution': '© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA',
        'note': 'Low 15th percentile over 150 m, then smoothed over about 60 m: broad slopes only. Small mounds are not in this data.',
        'cell': CELL,
        'half': HALF,
        'n': n,
        'metresAboveSea': heights,
    }
    OUT.write_text(json.dumps(out, separators=(',', ':')) + '\n')
    print(f'Wrote {n}x{n} heights, {min(heights)}-{max(heights)} m above sea level, to {OUT}')


if __name__ == '__main__':
    main()
