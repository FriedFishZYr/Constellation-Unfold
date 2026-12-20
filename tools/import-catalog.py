#!/usr/bin/env python3
"""Rebuild the bundled Western line catalog. Python 3, standard library only."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import gzip
import hashlib
import json
import math
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data'
URLS = {
    'western.json': (
        'https://stellarium.sfo2.cdn.digitaloceanspaces.com/stellarium-web/libswe-1.17.0-57ca8cf6b4/skycultures/western/index.json',
        'cd8c6b7b8bdecdf4100cf4da57d4842ae7a30339ef351303e6b5f2ce645305e3'),
    'hip2.dat.gz': (
        'https://vizier.cfa.harvard.edu/ftp/cats/I/311/hip2.dat.gz',
        '8e624f843d4254a9b7c2e8dda8e3158dbe825bf98f6bf3dbbae7f0d0b73d6858')
}


def load(name, local):
    url, digest = URLS[name]
    if local:
        raw = (local / name).read_bytes()
    else:
        with urlopen(url, timeout=50) as response:
            raw = response.read()
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError(f'Unexpected source revision for {name}. Check provenance before updating.')
    return raw


def extract_figures(sky):
    figures = []
    for constellation in sky['constellations']:
        ident = constellation['iau']
        ident = 'TrA' if ident == 'Tra' else ident
        name = constellation['common_name']['native'].replace('Bootes', 'Boötes')
        paths = constellation['lines']
        if not all(isinstance(i, int) or (j == 0 and i in ('thin', 'bold'))
                   for path in paths for j, i in enumerate(path)):
            raise ValueError(f'Unknown path format for {ident}')
        hips = list(dict.fromkeys(i for path in paths for i in path if isinstance(i, int)))
        edges = []
        thin = []
        for path in paths:
            nodes = [hips.index(i) for i in path if isinstance(i, int)]
            for a, b in zip(nodes, nodes[1:]):
                edges.append([a, b])
                thin.append(path[0] == 'thin')
        figures.append(dict(id=ident, name=name, hips=hips, edges=edges, thin=thin))
    return sorted(figures, key=lambda c: c['name'].replace('ö', 'o'))


def astrometry(raw, required, names):
    stars = []
    for row in gzip.decompress(raw).decode('ascii').splitlines():
        hip = int(row[:6])
        if hip not in required:
            continue
        a, b = float(row[15:28]), float(row[29:42])
        plx, err = float(row[43:50]), float(row[83:89])
        pm_a, pm_b = float(row[51:59]), float(row[60:68])
        # ICRS 1991.25 -> 2000.0. pmRA is mu_alpha * cos(dec) in mas/year.
        years = 2000.0 - 1991.25
        ra = (math.degrees(a) + years * pm_a / (3600000 * math.cos(b))) % 360
        dec = math.degrees(b) + years * pm_b / 3600000
        hp_mag = float(row[129:136])
        uncertain = err <= 0 or plx <= 0 or plx < 5 * err
        stars.append(dict(en=names.get(str(hip), f'HIP {hip}'), hip=hip, ra=round(ra, 8),
                          dec=round(dec, 8), plx=plx, err=err, mag=hp_mag,
                          d=None if uncertain else round(3261.56/plx, 6), uncertain=uncertain))
    return sorted(stars, key=lambda s: s['hip'])


def extract_names(path, needed):
    """Select only HIP name records citing the IAU list in the pinned edition."""
    source = path.read_bytes()
    # Verify the Git object ID since the numerical reference IDs can change.
    blob = b'blob ' + str(len(source)).encode('ascii') + b'\x00' + source
    if hashlib.sha1(blob, usedforsecurity=False).hexdigest() != 'b78f2779588ec2a9c5fd5bd047b787c7e5170ff3':
        raise ValueError('Unexpected Modern source revision. Recheck the IAU reference number.')
    common = json.loads(source)['common_names']
    names = {}
    for hip in sorted(needed):
        for entry in common.get(f'HIP {hip}', []):
            if 12 in entry.get('references', []) and entry.get('english'):
                names[str(hip)] = entry['english']
                break
    return names


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-dir', type=Path, help='Use pinned western.json and hip2.dat.gz from this directory')
    parser.add_argument('--modern-index', type=Path, help='Regenerate names.json from the pinned Stellarium Modern index.json')
    args = parser.parse_args()
    with ThreadPoolExecutor(2) as pool:
        western, hip_raw = pool.map(lambda name: load(name, args.source_dir), URLS)
    figures = extract_figures(json.loads(western))
    needed = {hip for c in figures for hip in c['hips']}
    names_file = DATA / 'names.json'
    if args.modern_index:
        names = extract_names(args.modern_index, needed)
        names_file.write_text(json.dumps(names, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
    names = json.loads(names_file.read_text(encoding='utf-8'))
    if len(names) != 242 or not set(map(int, names)).issubset(needed):
        raise ValueError('Unexpected star name coverage')
    stars = astrometry(hip_raw, needed, names)
    if len(figures) != 88 or len(set(c['id'] for c in figures)) != 88 or sum(len(c['edges']) for c in figures) != 674:
        raise ValueError('Unexpected figure counts')
    if len(stars) != 691 or {s['hip'] for s in stars} != needed or sum(s['uncertain'] for s in stars) != 14:
        raise ValueError('Unexpected HIP coverage')
    # One record per line keeps diffs readable. Shared stars have one position.
    def lines(records):
        return ',\n'.join('    ' + json.dumps(record, ensure_ascii=False, allow_nan=False, separators=(',', ':')) for record in records)
    text = ('{\n  "figures": [\n' + lines(figures) + '\n  ],\n  "stars": [\n' + lines(stars) + '\n  ]\n}\n')
    (DATA/'western.json').write_text(text, encoding='utf-8')
    print(f'Built {len(figures)} figures, {len(stars)} unique stars, {sum(len(c["edges"]) for c in figures)} segments.')


if __name__ == '__main__':
    main()
