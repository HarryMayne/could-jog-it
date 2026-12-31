#!/usr/bin/env python3
# /// script
# requires-python = ">=3.11"
# dependencies = ["shapely>=2.1,<3"]
# ///
"""Check the map's actual output for coverage, topology, names and coordinate errors."""
from collections import Counter
import gzip, json, math, sys
from pathlib import Path
import shapely
from shapely import STRtree
from shapely.geometry import Point, shape
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[2]
path = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'public/data/london.json'
raw = path.read_bytes()
data = json.loads(raw)
size = len(gzip.compress(raw, 6))
assert size < 400_000, f'{size} bytes gzipped exceeds budget'
assert data['type'] == 'FeatureCollection' and data['version'] == 2
assert data['license'] == 'ODbL-1.0' and data['licenseUrl'].startswith('https://')
assert data['sourceDate'] and data['attribution'] == '© OpenStreetMap contributors'
W, S, E, N = data['bbox']
KX, KY = 111.2 * math.cos(math.radians(51.5135)), 111.2      # km
km2 = lambda g: g.area * KX * KY
problems = []


def check(ok, message):
    if not ok:
        problems.append(message)


def coords(value):
    if isinstance(value[0], (float, int)):
        yield value
    else:
        for child in value:
            yield from coords(child)


def layer(features, places, title):
    by_kind, points = {}, 0
    for f in features:
        p, g = f['properties'], shape(f['geometry'])
        who = f"{title}: {p['kind']} {p.get('name') or '(no name)'} near {[round(v, 3) for v in g.bounds[:2]]}"
        check(g.is_valid and not g.is_empty, who + ': ' + shapely.is_valid_reason(g))
        check(p['kind'] in {'park', 'water', 'river', 'canal', 'boundary'}, who + ': unknown kind')
        line = p['kind'] in {'river', 'canal'}
        check(g.geom_type in (('LineString', 'MultiLineString') if line else ('Polygon', 'MultiPolygon')), who + ': ' + g.geom_type)
        if line:
            check(p.get('name') and 0 < p['width'] <= 1000, who + ': width')
        for lon, lat in coords(f['geometry']['coordinates']):
            check(math.isfinite(lon) and math.isfinite(lat) and W - .001 <= lon <= E + .001 and S - .001 <= lat <= N + .001, who + ': outside the map')
            check(abs(lon - round(lon, places)) < 1e-10 and abs(lat - round(lat, places)) < 1e-10, who + ': too many decimals')
            points += 1
        by_kind.setdefault(p['kind'], []).append((p, g))
    # The engine fills each kind as one even-odd path, so an overlap would show as a hole.
    worst = 0
    for kind in ('park', 'water'):
        gs = [g for _, g in by_kind[kind] if g.is_valid]
        tree = STRtree(gs)
        for a, b in zip(*tree.query(gs, predicate='intersects')):
            if a < b:
                o = km2(gs[a].intersection(gs[b])) * 100
                worst = max(worst, o)
                check(o < .1, f"{title}: {kind} shapes overlap by {o:.2f} ha: {by_kind[kind][a][0].get('name')} / {by_kind[kind][b][0].get('name')}")
    print(f"{title}: {len(features)} shapes, {points:,} points, {dict(Counter(f['properties']['kind'] for f in features))}, worst overlap {worst * 1e4:.0f} m²")
    return by_kind


detail, over = layer(data['features'], 5, 'detail'), layer(data['overview'], 4, 'overview')

# Every name has somewhere to go, inside its own shape.
def plain(name):
    return name.lower().removeprefix('the ').replace('’', "'").replace('.', '')


shapes = {}
for p, g in detail['park'] + detail['water']:
    if p.get('name') and p['type'] != 'river':
        check({'label', 'rank', 'zoom', 'ha'} <= p.keys(), f"{p['name']}: label data missing")
        check(shapely.make_valid(g).distance(Point(p['label'])) < 1e-4, f"{p['name']}: label outside the shape")
        check(1 <= p['rank'] <= 100 and 1 <= p['zoom'] <= 40, f"{p['name']}: rank or zoom")
        check(len(p['name']) <= 42, f"{p['name']}: too long to draw")
        shapes.setdefault(plain(p['name']), []).append(g)
for p in data['places']:
    check(p['name'] and p['kind'] in {'park', 'island', 'river', 'canal'} and 1 <= p['rank'] <= 100 and 1 <= p['zoom'] <= 40, f"{p['name']}: place")
    check(W <= p['label'][0] <= E and S <= p['label'][1] <= N and -90 <= p.get('angle', 0) <= 90, f"{p['name']}: place position")

# Hectares from published sources, not from this data; generous, since outlines are drawn differently.
KNOWN = {'hyde park': 140, 'kensington gardens': 107, "regent's park": 160, 'richmond park': 955, 'bushy park': 445, 'greenwich park': 74, "st james's park": 23,
         'green park': 19, 'battersea park': 83, 'victoria park': 86, 'hampstead heath': 320, 'clapham common': 89, 'finsbury park': 45, 'hampton court park': 230,
         'kew gardens': 130, 'wormwood scrubs': 68, 'queen mary reservoir': 285, 'king george v reservoir': 170, 'serpentine': 14, 'brockwell park': 50,
         'cassiobury park': 77, 'burnham beeches': 220, 'black park': 210, 'epping forest': 1900, 'thorndon country park': 220, 'prospect park': 50}
for name, ha in KNOWN.items():
    if check(name in shapes, f'Missing: {name}') or name not in shapes:
        continue
    got = max(km2(g) * 100 for g in shapes[name])
    check(.7 < got / ha < 1.4, f'{name}: {got:.0f} ha, expected about {ha}')
for name in ('holland park', 'clissold park', 'wimbledon common', 'putney heath', 'walthamstow wetlands', 'royal victoria dock', 'royal albert dock', 'trent park', 'wanstead flats', 'ruislip woods', 'weald country park', 'hainault forest'):
    check(name in shapes, f'Missing: {name}')
# Green and blue in every part of the network, not only the centre.
net = json.loads((ROOT / 'public/data/network.json').read_text())['stations']
green = STRtree([g for _, g in detail['park']])
bare = [s['name'] for s in net if not len(green.query(Point(s['lon'], s['lat']), predicate='dwithin', distance=.03))]
check(not bare, f'No green within 2-3 km of {bare}')

london = unary_union([g for _, g in detail['boundary']])
check(1500 < km2(london) < 1650, f'Greater London is {km2(london):.0f} km²')
check(london.contains(Point(-.1276, 51.5072)) and not london.contains(Point(-.97, 51.455)), 'London boundary misplaced')
for title, by in (('detail', detail), ('overview', over)):
    t = max((g for p, g in by['water'] if p.get('name') == 'River Thames'), key=lambda g: g.area)
    line = unary_union([g for p, g in by['river'] if p['name'] == 'River Thames'])
    check(t.bounds[0] < -.98 and t.bounds[2] > .4 and line.bounds[0] < -.98 and line.bounds[2] > .4, f'{title}: Thames must run from past Reading to the estuary')
    check(line.length > 0 and line.intersection(t.buffer(.0006)).length / line.length > .97, f'{title}: the Thames line leaves the Thames')
    # Bank to bank, straight across, in metres. Known widths.
    for where, a, b, m in (('Westminster Bridge', (-.1262, 51.5012), (-.1178, 51.5007), 250), ('Tower Bridge', (-.0754, 51.5085), (-.0754, 51.5025), 240), ('Woolwich', (.0660, 51.4995), (.0660, 51.4910), 450)):
        cut = shapely.LineString([a, b]).intersection(t)
        got = shapely.transform(cut, lambda c: c * [KX * 1000, KY * 1000]).length
        check(.65 < got / m < 1.4, f'{title}: Thames at {where} is {got:.0f} m, expected about {m}')
        if title == 'detail': print(f'Thames at {where}: {got:.0f} m')
# Islands stay dry.
thames = max((g for p, g in detail['water'] if p.get('name') == 'River Thames'), key=lambda g: g.area)
eyots = [p for p in data['places'] if p['kind'] == 'island']
wet = [p['name'] for p in eyots if thames.contains(Point(p['label']))]
print(f'{len(eyots)} named islands, under water: {wet or "none"}')
check('Eel Pie Island' in {p['name'] for p in eyots}, 'Missing Eel Pie Island')
check(not wet, f'Islands under water: {wet}')
names = {p['name'] for p, _ in detail['river'] + detail['canal']}
for n in ('River Lea', 'River Lee Navigation', "Regent's Canal", 'Grand Union Canal', 'River Wandle', 'River Brent', 'River Colne', 'River Roding'):
    check(n in names, f'Missing waterway: {n}')
if problems:
    print(f'FAIL: {len(problems)} problems'); print(*problems[:40], sep='\n'); sys.exit(1)
print(f'PASS: {len(raw):,} bytes, {size:,} gzipped, {sum("label" in p for p, _ in detail["park"] + detail["water"])} named shapes, {len(data["places"])} other names')
