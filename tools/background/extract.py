#!/usr/bin/env python3
# /// script
# requires-python = ">=3.11"
# dependencies = ["osmium>=4", "shapely>=2.1,<3"]
# ///
"""Step 1: pull green space, water and waterways out of OpenStreetMap county extracts.

uv run tools/background/extract.py                 # downloads about 450 MB once, then reuses it
uv run tools/background/extract.py --pbf DIR       # keep the extracts somewhere else

Writes cache/osm.pickle, which build.py reads. One plain download per county from Geofabrik; no Overpass.
"""
from __future__ import annotations
import argparse, pickle, time, urllib.request
from pathlib import Path

import osmium
import shapely

HERE = Path(__file__).resolve().parent
COUNTIES = 'greater-london berkshire buckinghamshire surrey hertfordshire essex kent oxfordshire hampshire'.split()
URL = 'https://download.geofabrik.de/europe/united-kingdom/england/{}-latest.osm.pbf'
AGENT = 'osm-background-builder/2.0'  # generic on purpose: nothing about the project or its people
BBOX = (-1.2, 51.22, 0.5, 51.88)
KEEP = ('name', 'leisure', 'landuse', 'natural', 'boundary', 'water', 'waterway', 'place', 'wikidata', 'tunnel', 'access', 'admin_level', 'intermittent', 'covered', 'location')
AREA = {
    'leisure': {'park', 'common', 'nature_reserve', 'garden', 'recreation_ground', 'marina'},
    'landuse': {'forest', 'recreation_ground', 'village_green', 'cemetery', 'reservoir', 'basin', 'grass', 'meadow'},
    'natural': {'wood', 'heath', 'water', 'grassland', 'scrub'},
    'waterway': {'riverbank', 'dock'},
    'place': {'island', 'islet'},
}


def wanted(tags):
    if any(tags.get(k) in v for k, v in AREA.items()):
        # Plain grass, meadow and scrub only matter when they are a named place.
        plain = tags.get('landuse') in {'grass', 'meadow'} or tags.get('natural') in {'grassland', 'scrub'}
        return not plain or 'name' in tags
    if tags.get('boundary') == 'protected_area':
        return 'name' in tags
    return tags.get('boundary') == 'administrative' and tags.get('name') == 'Greater London'


def stream(tags):
    return tags.get('waterway') in {'river', 'canal', 'stream'} and 'name' in tags


def download(path, county):
    print('Downloading', county, flush=True)
    part = path.with_suffix('.part')
    with urllib.request.urlopen(urllib.request.Request(URL.format(county), headers={'User-Agent': AGENT}), timeout=120) as r, part.open('wb') as f:
        while chunk := r.read(1 << 20):
            f.write(chunk)
    part.replace(path)
    time.sleep(2)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--pbf', type=Path, default=HERE / 'cache/pbf')
    pbf = ap.parse_args().pbf
    pbf.mkdir(parents=True, exist_ok=True)
    stamp, merge = '', osmium.MergeInputReader()
    # The Thames and Epping Forest straddle counties, and each extract holds only its own share of their outline.
    # So: cut each county down to what is wanted, put the cuts together, and only then assemble the shapes.
    for county in COUNTIES:
        path, cut = pbf / f'{county}.osm.pbf', pbf / f'cut-{county}.pbf'
        if not path.exists():
            download(path, county)
        stamp = max(stamp, osmium.io.Reader(str(path)).header().get('osmosis_replication_timestamp'))
        cut.unlink(missing_ok=True)
        with osmium.BackReferenceWriter(str(cut), ref_src=str(path), overwrite=True) as out:
            for o in osmium.FileProcessor(str(path), osmium.osm.WAY | osmium.osm.RELATION).with_filter(osmium.filter.KeyFilter(*AREA, 'boundary')):
                tags = dict(o.tags)
                if o.is_relation() and tags.get('type') not in {'multipolygon', 'boundary'}:
                    continue
                if wanted(tags) or (o.is_way() and stream(tags)):
                    out.add(o)
        merge.add_file(str(cut))
        print(county, f'{cut.stat().st_size / 1e6:.1f} MB', flush=True)
    whole = pbf / 'cut-all.pbf'
    whole.unlink(missing_ok=True)
    writer = osmium.SimpleWriter(str(whole))
    merge.apply(writer, simplify=True)
    writer.close()

    areas, lines, broken = {}, {}, 0
    wkb = osmium.geom.WKBFactory()
    for o in osmium.FileProcessor(str(whole)).with_areas().with_filter(osmium.filter.KeyFilter(*AREA, 'boundary')):
        tags = dict(o.tags)
        try:
            if o.is_area() and wanted(tags):
                g, into = shapely.from_wkb(wkb.create_multipolygon(o)), areas
                key = ('way/' if o.from_way() else 'relation/') + str(o.orig_id())
            elif o.is_way() and stream(tags):
                g, into, key = shapely.from_wkb(wkb.create_linestring(o)), lines, f'way/{o.id}'
            else:
                continue
        except (RuntimeError, osmium.InvalidLocationError):
            broken += 1
            continue
        w, s, e, n = g.bounds
        if e > BBOX[0] and w < BBOX[2] and n > BBOX[1] and s < BBOX[3]:
            into[key] = ({k: tags[k] for k in KEEP if k in tags}, g)
    out = HERE / 'cache/osm.pickle'
    out.parent.mkdir(exist_ok=True)
    out.write_bytes(pickle.dumps({'date': stamp, 'areas': areas, 'lines': lines}))
    print(out, f'{out.stat().st_size / 1e6:.0f} MB', stamp, len(areas), 'areas', len(lines), 'lines', broken, 'unreadable')


if __name__ == '__main__':
    main()
