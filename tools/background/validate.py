#!/usr/bin/env python3
# /// script
# requires-python = ">=3.11"
# dependencies = ["shapely>=2,<3"]
# ///
"""Check the map's actual output for coverage, topology and coordinate errors."""
from collections import Counter
import json
import math
from pathlib import Path
from shapely.geometry import Point, shape
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[2]
path = ROOT / 'public/data/london.json'
raw = path.read_bytes()
data = json.loads(raw)
assert len(raw) < 150_000, f'{len(raw)} bytes exceeds budget'
assert data['type'] == 'FeatureCollection'
assert data['license'] == 'ODbL-1.0' and data['licenseUrl'].startswith('https://')
assert data['sourceDate'] and data['attribution'] == '© OpenStreetMap contributors'


def coords(value):
    if len(value) == 2 and all(isinstance(x, (float, int)) for x in value):
        yield value
    else:
        for child in value:
            yield from coords(child)


by_kind = {}
vertices = 0
for f in data['features']:
    p, g = f['properties'], shape(f['geometry'])
    assert g.is_valid and not g.is_empty, p['name']
    assert p['name'] and p['osm'], p
    assert p['kind'] in {'park', 'water', 'river', 'canal', 'boundary'}
    line = p['kind'] in {'river', 'canal'}
    assert g.geom_type in (('LineString', 'MultiLineString') if line else ('Polygon', 'MultiPolygon'))
    if line:
        assert 0 < p['width'] <= 1000 and p['widthEstimated'] is True
    for lon, lat in coords(f['geometry']['coordinates']):
        assert math.isfinite(lon) and math.isfinite(lat)
        assert -1.051 <= lon <= .351 and 51.249 <= lat <= 51.851, (p['name'], lon, lat)
        assert abs(lon - round(lon, 5)) < 1e-10 and abs(lat - round(lat, 5)) < 1e-10
        vertices += 1
    by_kind.setdefault(p['kind'], []).append((p, g))

assert 58 <= len(by_kind['park']) <= 70
parks = {p['name'].lower().replace('the ', '').replace('’', "'").replace('.', ''): g for p, g in by_kind['park']}
for name in ['hyde park', "st james's park", 'kensington gardens', "regent's park", 'richmond park', 'hampstead heath', 'epping forest', 'greenwich park', 'victoria park', 'clapham common']:
    assert name in parks, f'Missing recognisable park: {name}'
# Prevent the Epping Forest administrative district being filled as woodland.
assert .0005 < parks['epping forest'].area < .007
boundary = unary_union([g for _, g in by_kind['boundary']])
area_km2 = boundary.area * 111.2**2 * math.cos(math.radians(51.5))
assert 1500 < area_km2 < 1650, f'Unexpected London area: {area_km2}'
assert boundary.contains(Point(-.1276, 51.5072)) and not boundary.contains(Point(-.97, 51.455))
thames = unary_union([g for p, g in by_kind['river'] if 'thames' in p['name'].lower()])
assert thames.bounds[0] < -.96 and thames.bounds[2] > .30, 'Thames must extend from Reading to the eastern edge'
assert thames.distance(Point(-.12, 51.508)) < .003, 'Missing central London Thames'
assert any('lea' in p['name'].lower() or 'lee' in p['name'].lower() for p, _ in by_kind['river'])
assert any('regent' in p['name'].lower() for p, _ in by_kind['canal'])
assert any('grand union' in p['name'].lower() for p, _ in by_kind['canal'])
assert len(by_kind['water']) >= 8
print(f'PASS: {len(raw):,} bytes; {vertices:,} coordinate pairs; {len(data["features"])} valid geometries; Greater London {area_km2:.0f} km²')
print(Counter(f['properties']['kind'] for f in data['features']))
