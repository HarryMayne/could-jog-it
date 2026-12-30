#!/usr/bin/env python3
# /// script
# requires-python = ">=3.11"
# dependencies = ["requests", "shapely>=2.1,<3", "pillow"]
# ///
"""Fetch real OSM background geometry, simplify, validate and preview it.

uv run tools/background/build.py          # cached, sequential Overpass requests
uv run tools/background/build.py --refresh
"""
from __future__ import annotations
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import time

import requests
from shapely import make_valid, set_precision, transform
from shapely.geometry import LineString, Polygon, shape, mapping, box
from shapely.ops import linemerge, polygonize, unary_union

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
BBOX = (51.25, -1.05, 51.85, 0.35)  # south, west, north, east; includes Reading
CLIP = box(BBOX[1], BBOX[0], BBOX[3], BBOX[2])
ENDPOINT = 'https://overpass-api.de/api/interpreter'
MAX_BYTES = 150_000


def normal(name):
    name = name.lower().replace('’', "'").replace(".", "")
    return re.sub(r'^the ', '', name).strip()


def queries():
    names = json.loads((HERE / 'parks.json').read_text())
    pattern = '^(The )?(' + '|'.join(re.escape(n).replace("'", "['’]").replace("St ", r"St\.? ") for n in names) + ')$'
    bbox = ','.join(map(str, BBOX))
    return {
        'parks': f'wr["name"~{json.dumps(pattern)},i]({bbox});',
        'central_parks': 'wr["leisure"="park"](51.49,-0.16,51.52,-0.11);',
        'waterways': f'way["waterway"~"^(river|canal)$"]["name"~"Thames|^(Old )?River Le[ae]|^Le[ae] Navigation|Regent|Grand Union|Hertford Union|Limehouse Cut|^New River",i]({bbox});',
        'water': f'(wr["natural"="water"]["name"~"Thames",i]({bbox});wr["natural"="water"]["water"="reservoir"]({bbox}););',
        'boundary': 'rel["boundary"="administrative"]["name"="Greater London"](51.25,-0.6,51.75,0.35);',
    }


def fetch(key, body, endpoint, refresh):
    cache = HERE / 'cache'
    cache.mkdir(exist_ok=True)
    query = f'[out:json][timeout:100];{body}out geom;'
    digest = hashlib.sha256(query.encode()).hexdigest()[:12]
    path = cache / f'{key}-{digest}.json'
    if path.exists() and not refresh:
        return json.loads(path.read_text())
    print(f'Fetching {key} from {endpoint}', flush=True)
    response = requests.post(endpoint, data={'data': query}, timeout=125,
                             headers={'User-Agent': 'CouldJogIt-background/1.0 (open-source London running map)'})
    response.raise_for_status()
    data = response.json()
    if data.get('remark'):
        raise RuntimeError(f'{key}: Overpass reported incomplete result: {data["remark"]}')
    if not data.get('elements'):
        raise RuntimeError(f'{key}: no elements returned')
    path.write_text(json.dumps(data))
    time.sleep(2)  # one sequential request at a time on this public service
    return data


def line(points):
    coords = [(p['lon'], p['lat']) for p in points if 'lon' in p and 'lat' in p]
    return LineString(coords) if len(coords) >= 2 else None


def geometry(element, area=True):
    if element['type'] == 'way':
        g = line(element.get('geometry', []))
        if g is None:
            return None
        if area:
            return make_valid(Polygon(g.coords)) if g.is_ring and len(g.coords) >= 4 else None
        return g
    if element['type'] != 'relation':
        return None
    outer, inner = [], []
    for member in element.get('members', []):
        g = line(member.get('geometry', []))
        if g is not None:
            (inner if member.get('role') == 'inner' else outer).append(g)
    if not outer:
        return None
    polys = list(polygonize(unary_union(outer)))
    if not polys:
        return None  # never invent missing relation segments
    g = unary_union(polys)
    if inner:
        holes = list(polygonize(unary_union(inner)))
        if holes:
            g = g.difference(unary_union(holes))
    return make_valid(g)


def parts(g, types):
    if g.is_empty:
        return []
    if g.geom_type in types:
        return [g]
    if hasattr(g, 'geoms'):
        return [p for child in g.geoms for p in parts(child, types)]
    return []


def collect(raw):
    features = []
    wanted = {normal(n) for n in json.loads((HERE / 'parks.json').read_text())}
    parks = {}
    for e in raw['parks']['elements'] + raw['central_parks']['elements']:
        tags = e.get('tags', {})
        name = tags.get('name', '')
        if normal(name) not in wanted:
            continue
        # Name matching can also return gates, paths or park buildings.
        if tags.get('boundary') == 'administrative':
            continue
        if not any(k in tags for k in ('leisure', 'landuse', 'natural', 'boundary')):
            continue
        if tags.get('leisure') in ('pitch', 'playground', 'golf_course') or tags.get('natural') == 'water':
            continue
        g = geometry(e)
        if g is None:
            continue
        g = g.intersection(CLIP)
        if g.area < .000015:
            continue
        key = normal(name)
        parks.setdefault(key, []).append((g, e))
    # Union each named place's relation/way parts, retaining holes and disjoint woods.
    merged = []
    for items in parks.values():
        g = unary_union([x[0] for x in items])
        merged.append((g, {'kind': 'park', 'name': items[0][1]['tags']['name'],
                           'osm': sorted({f"{e['type']}/{e['id']}" for _, e in items})}))
    priority = {normal(n) for n in ['Hyde Park', 'Kensington Gardens', "Regent's Park", 'Green Park', "St James's Park", 'Hampstead Heath', 'Victoria Park', 'Finsbury Park', 'Clissold Park', 'Battersea Park', 'Greenwich Park', 'Richmond Park', 'Bushy Park', 'Epping Forest', 'Queen Elizabeth Olympic Park', 'Hackney Marshes', 'Walthamstow Marshes', 'Wanstead Flats', 'Wormwood Scrubs', 'Clapham Common']}
    merged.sort(key=lambda x: (normal(x[1]['name']) in priority, x[0].area), reverse=True)
    features.extend(merged[:64])

    for e in raw['water']['elements']:
        tags = e.get('tags', {})
        g = geometry(e)
        if g is None:
            continue
        g = g.intersection(CLIP)
        if g.area < .000035:  # about 0.27 km², retain big reservoirs
            continue
        features.append((g, {'kind': 'water', 'name': tags.get('name', 'Reservoir'),
                             'osm': [f"{e['type']}/{e['id']}"]}))

    groups = {}
    for e in raw['waterways']['elements']:
        tags = e.get('tags', {})
        g = geometry(e, area=False)
        if g is None:
            continue
        name = tags.get('name', '')
        key = (tags.get('waterway'), name)
        groups.setdefault(key, []).append((g.intersection(CLIP), e))
    for (waterway, name), items in groups.items():
        g = unary_union([x[0] for x in items])
        if g.geom_type == 'MultiLineString':
            g = linemerge(g)
        # Approximate visual stroke, NOT surveyed banks/width or navigation advice.
        width = 160 if 'thames' in name.lower() else 12 if waterway == 'river' else 9
        features.append((g, {'kind': 'canal' if waterway == 'canal' else 'river',
                             'name': name, 'width': width, 'widthEstimated': True,
                             'osm': sorted({f"{e['type']}/{e['id']}" for _, e in items})}))

    for e in raw['boundary']['elements']:
        g = geometry(e)
        if g is not None:
            features.append((g, {'kind': 'boundary', 'name': e['tags']['name'],
                                 'osm': [f"{e['type']}/{e['id']}"]}))
    return features


def rounded(value):
    if isinstance(value, (list, tuple)):
        return [rounded(v) for v in value]
    return round(value, 5) if isinstance(value, float) else value


def encode(features, raw, tolerance):
    out = []
    for g, properties in features:
        types = ('LineString',) if properties['kind'] in ('river', 'canal') else ('Polygon',)
        simplified = make_valid(set_precision(g.simplify(tolerance, preserve_topology=True), 0.00001))
        useful = parts(simplified, types)
        if not useful:
            continue
        g = unary_union(useful)
        geom = mapping(g)
        geom['coordinates'] = rounded(geom['coordinates'])
        assert shape(geom).is_valid and not shape(geom).is_empty
        out.append({'type': 'Feature', 'properties': properties, 'geometry': geom})
    out.sort(key=lambda f: (f['properties']['kind'], f['properties']['name']))
    data = {'type': 'FeatureCollection', 'version': 1, 'bbox': [BBOX[1], BBOX[0], BBOX[3], BBOX[2]],
            'source': 'OpenStreetMap contributors via Overpass API',
            'sourceDate': max(d.get('osm3s', {}).get('timestamp_osm_base', '') for d in raw.values()),
            'attribution': '© OpenStreetMap contributors', 'attributionUrl': 'https://www.openstreetmap.org/copyright',
            'license': 'ODbL-1.0', 'licenseUrl': 'https://opendatacommons.org/licenses/odbl/1-0/',
            'simplificationDegrees': tolerance, 'features': out}
    return json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode()


def preview(data, path):
    from PIL import Image, ImageDraw, ImageFont
    image = Image.new('RGB', (1600, 900), '#f4f5f3')
    draw = ImageDraw.Draw(image)
    # Equirectangular scale with longitude correction at London latitude.
    def xy(lon, lat, z=None):
        return ((lon + 1.05) * 850 + 200, (51.85 - lat) * 1365 + 28)
    colours = {'park': '#c8dbbd', 'water': '#8ec0d3', 'boundary': '#9b9f9c', 'river': '#83b4c7', 'canal': '#8fbfce'}
    for kind in ('boundary', 'park', 'water', 'river', 'canal'):
        for f in data['features']:
            p = f['properties']
            if p['kind'] != kind:
                continue
            g = transform(shape(f['geometry']), xy, interleaved=False)
            for poly in parts(g, ('Polygon',)):
                draw.polygon(list(poly.exterior.coords), fill=None if kind == 'boundary' else colours[kind], outline=colours[kind])
                for ring in poly.interiors:
                    draw.polygon(list(ring.coords), fill='#f4f5f3')
            for ln in parts(g, ('LineString',)):
                draw.line(list(ln.coords), fill=colours[kind], width=3 if kind == 'river' else 2)
    for name, lon, lat in [('Reading', -0.971, 51.455), ('Richmond', -.301, 51.461), ('Central London', -.127, 51.507), ('Epping Forest', .035, 51.66), ('Thames estuary', .23, 51.50)]:
        x, y = xy(lon, lat)
        draw.text((x, y), name, fill='#26362d')
    draw.rectangle((0, 850, 1600, 900), fill='#f4f5f3')
    draw.text((30, 867), 'Could Jog It: real London background geometry | © OpenStreetMap contributors (ODbL) | simplified overview', fill='#26362d')
    image.save(path)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--refresh', action='store_true')
    ap.add_argument('--endpoint', default=ENDPOINT)
    args = ap.parse_args()
    raw = {k: fetch(k, q, args.endpoint, args.refresh) for k, q in queries().items()}
    features = collect(raw)
    assert any(p['kind'] == 'boundary' for _, p in features), 'Missing Greater London boundary'
    assert any('thames' in p['name'].lower() and p['kind'] == 'river' for _, p in features), 'Missing Thames'
    tolerance = .00012
    for _ in range(12):
        blob = encode(features, raw, tolerance)
        if len(blob) < MAX_BYTES:
            break
        tolerance = round(tolerance * 1.3, 8)
    else:
        raise RuntimeError(f'Cannot fit geometry in {MAX_BYTES} bytes; got {len(blob)}')
    output = ROOT / 'public/data/london.json'
    temporary = output.with_suffix('.json.tmp')
    temporary.write_bytes(blob)
    temporary.replace(output)
    data = json.loads(blob)
    preview(data, HERE / 'preview.png')
    print(f'{output}: {len(blob):,} bytes, tolerance {tolerance}; {Counter(f["properties"]["kind"] for f in data["features"])}')
    print('Preview:', HERE / 'preview.png')
    print('Parks:', ', '.join(f['properties']['name'] for f in data['features'] if f['properties']['kind'] == 'park'))


if __name__ == '__main__':
    main()
