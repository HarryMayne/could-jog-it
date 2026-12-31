#!/usr/bin/env python3
# /// script
# requires-python = ">=3.11"
# dependencies = ["shapely>=2.1,<3", "numpy"]
# ///
"""Step 2: choose, clean, simplify and name the shapes, then write public/data/london.json.

uv run tools/background/extract.py   # once, for cache/osm.pickle
uv run tools/background/build.py
"""
from __future__ import annotations
from collections import Counter, defaultdict
import gzip, json, math, pickle, re
from pathlib import Path

import numpy as np
import shapely
from shapely import STRtree
from shapely.geometry import LineString, MultiLineString, MultiPolygon, Point, Polygon, box, mapping
from shapely.ops import linemerge, polygonize, unary_union

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
BBOX = (-1.2, 51.22, 0.5, 51.88)
TOLERANCE = (4, 6.5, 14, 32) # metres an outline may move, by zone (see zone())
OVERVIEW = 90                # the same for the zoomed-out copy
MAX_GZIP = 395_000
# The same flat projection as src/lib/map/geometry.ts, in metres.
KY = 111_200.0
KX = KY * math.cos(math.radians(51.5135))
UNIT = 200.0         # metres in one map unit (KM = 5 units)
CENTRE = Point(-0.1276 * KX, 51.5072 * KY)
RULES = json.loads((HERE / 'places.json').read_text())


def norm(name):
    name = name.lower().replace('’', "'").replace('.', '')
    return re.sub(r'^the ', '', name).strip()


ALIAS = {norm(k): v for k, v in RULES['alias'].items()}
KNOWN = {norm(n) for n in RULES['well_known']}
CEMETERIES = {norm(n) for n in RULES['keep_cemeteries']}
DROP = re.compile(RULES['drop_words'], re.I)


def called(name):
    """The name as people say it."""
    name = ALIAS.get(norm(name), name).replace('’', "'")
    name = re.sub(r'\bSt\. ', 'St ', name)
    short = re.sub(r' (National |Local )?Nature Reserve$| LNR$| \([^)]*\)$', '', name)
    name = short if ' ' in short else name
    return ALIAS.get(norm(name), name).strip()


def metres(g):
    return shapely.transform(g, lambda c: c * [KX, KY])


def polys(g):
    if g is None or g.is_empty:
        return []
    if g.geom_type == 'Polygon':
        return [g]
    return [p for x in getattr(g, 'geoms', []) for p in polys(x)]


def lines_of(g):
    if g.is_empty:
        return []
    if g.geom_type == 'LineString':
        return [g]
    return [p for x in getattr(g, 'geoms', []) for p in lines_of(x)]


def multi(g):
    return unary_union(polys(g)) if polys(g) else Polygon()


def tidy(g, r):
    """Drop spikes and threads narrower than 2r, and close cracks as narrow."""
    g = g.buffer(-r, join_style='mitre', mitre_limit=2).buffer(r, join_style='mitre', mitre_limit=2)
    g = g.buffer(r, join_style='mitre', mitre_limit=2).buffer(-r, join_style='mitre', mitre_limit=2)
    return g if g.is_valid else multi(shapely.make_valid(g))


def network():
    net = json.loads((ROOT / 'public/data/network.json').read_text())
    at = {s['id']: (s['lon'] * KX, s['lat'] * KY) for s in net['stations']}
    return MultiLineString([[at[a], at[b]] for l in net['lines'] for a, b in l['edges']])


NET = network()
shapely.prepare(NET)


def zone(g):
    """0 central London, 1 beside the track, 2 a short way off, 3 far."""
    if g.distance(CENTRE) < 7000:
        return 0
    d = g.distance(NET)
    return 1 if d < 2000 else 2 if d < 6000 else 3


# ---- parks

def green_type(t, name):
    if t.get('natural') == 'water' or t.get('waterway') or t.get('place'):
        return None
    le, la, na = t.get('leisure'), t.get('landuse'), t.get('natural')
    if la == 'cemetery' or 'cemetery' in name.lower():
        return 'cemetery' if norm(name) in CEMETERIES else None
    if le in ('park', 'common', 'recreation_ground', 'garden') or la in ('recreation_ground', 'village_green'):
        return 'garden' if le == 'garden' else 'park'
    if t.get('boundary') == 'protected_area' and not re.search(r'Forest|Park|Common|Heath|Wood|Beeches|Meadow|Marsh|Garden|Down|Hill|Warren|Open Space', name):
        return None  # world heritage sites and the like
    if t.get('boundary') == 'protected_area' or le == 'nature_reserve':
        return 'reserve'
    if na == 'heath':
        return 'heath'
    if na == 'wood' or la == 'forest':
        return 'wood'
    if name and (na in ('grassland', 'scrub') or la in ('grass', 'meadow')):
        return 'meadow'
    return None


# Smallest place worth drawing, in hectares, for each zone.
LEAST = {'park': (.5, 3, 12, 120), 'garden': (3, 6, 15, 90), 'reserve': (2, 5, 16, 100), 'heath': (3, 5, 20, 100), 'meadow': (3, 10, 30, 120), 'cemetery': (1, 1, 1, 60), 'wood': (2, 10, 35, 150)}
LEAST_UNNAMED = {'park': (1, 8, 20, 90), 'wood': (3, 15, 50, 250), 'heath': (4, 8, 25, 60)}


def collect_parks(areas):
    groups, plain = defaultdict(list), []
    for key, (t, g) in areas.items():
        name = RULES['name_by_id'].get(key) or called(t.get('name', ''))
        if (t.get('name') and not name) or DROP.search(name):
            continue
        kind = green_type(t, name)
        if not kind:
            continue
        known = norm(name) in KNOWN
        if t.get('access') in ('private', 'no') and not known and kind != 'wood' and name != 'Buckingham Palace Garden':
            continue
        g = metres(g)
        if not name and g.area < 25_000 and kind != 'park':
            continue
        if name:
            groups[norm(name)].append((name, kind, g, key, t))
        elif kind in LEAST_UNNAMED:
            plain.append((kind, g))
    named = []
    for items in groups.values():
        # The same name twice is one place if the pieces are neighbours, otherwise two places.
        blobs = polys(unary_union([i[2].buffer(200) for i in items]))
        for b in blobs:
            mine = [i for i in items if b.intersects(i[2].representative_point())]
            if not mine:
                continue
            big = max(mine, key=lambda i: i[2].area)
            g = unary_union([i[2] for i in mine])
            g = tidy(g, 11 if big[1] in ('wood', 'reserve') else 4)
            if g.is_empty:
                continue
            least = LEAST[big[1]][zone(g)] * (.5 if norm(big[0]) in KNOWN else 1)
            if g.area / 1e4 >= least:
                named.append({'name': big[0].replace('’', "'"), 'type': big[1], 'g': g, 'osm': sorted({i[3] for i in mine}), 'wiki': any('wikidata' in i[4] for i in mine)})
    named.sort(key=lambda p: -p['g'].area)
    # A small place inside a bigger one becomes a name on it, unless the bigger one is vast and the small one worth seeing.
    tree, out, inside = STRtree([p['g'] for p in named]), [], []
    for i, p in enumerate(named):
        parent = None
        for j in sorted(tree.query(p['g'])):
            if j < i and named[j]['g'].intersection(p['g']).area > .8 * p['g'].area:
                parent = named[j]
                break
        if parent is None or (parent['g'].area > 8e6 and p['g'].area > 2e5 and p['type'] != 'wood') or (norm(p['name']) in KNOWN and p['g'].area > .05 * parent['g'].area):
            out.append(p)
        elif norm(parent['name']) != norm(p['name']) and (p['wiki'] or p['g'].area > 8e4):
            inside.append(p)
    cover = unary_union([p['g'] for p in out])
    shapely.prepare(cover)
    rest = []
    for kind, g in plain:
        if g.area / 1e4 >= LEAST_UNNAMED[kind][3] / 20 and not cover.contains(g):
            rest.append((kind, tidy(g, 6)))
    blobs = {k: polys(unary_union([g for kk, g in rest if (kk == 'park') == (k == 'park')]).difference(cover)) for k in ('park', 'wood')}
    for k, gs in blobs.items():
        for g in gs:
            g = tidy(g, (8, 8, 12, 20)[zone(g)])
            for q in polys(g):
                if q.area / 1e4 >= LEAST_UNNAMED[k][zone(q)]:
                    out.append({'name': '', 'type': k, 'g': q, 'osm': [], 'wiki': False})
    return out, inside


# ---- water

LAKE = (.3, 1.5, 8, 30)


def collect_water(areas, streams):
    river, lakes = [], []
    for key, (t, g) in areas.items():
        wet = t.get('natural') == 'water' or t.get('waterway') in ('riverbank', 'dock') or t.get('landuse') in ('reservoir', 'basin')
        if not wet or t.get('intermittent') == 'yes' or t.get('covered') == 'yes' or t.get('location') == 'underground' or t.get('water') in ('wastewater', 'fountain', 'reflecting_pool', 'swimming_pool', 'sewage'):
            continue
        g = metres(g)
        if t.get('water') in ('river', 'canal', 'stream', 'lock', 'moat', 'ditch') or t.get('waterway') == 'riverbank':
            if t.get('water') not in ('moat', 'ditch'):
                river.append((t.get('name', ''), g, key))
        else:
            lakes.append((t.get('name', ''), g, key, 'wikidata' in t, t))
    out = []
    flow = tidy(unary_union([g for _, g, _ in river]).buffer(1, join_style='mitre'), 5)  # loses pontoons, slipways and ditches
    tree_names = [n for n, _ in streams]
    tree = STRtree([g for _, g in streams])
    for g in polys(flow):
        z = zone(g)
        if g.area / 1e4 < (.4, .8, 3, 10)[z]:
            continue
        length = Counter()
        for i in tree.query(g):
            length[tree_names[i]] += streams[i][1].intersection(g).length
        length = Counter({n: v for n, v in length.items() if v > 0})
        name = 'River Thames' if length.get('River Thames') else length.most_common(1)[0][0] if length else ''
        if name != 'River Thames' and g.area < (0, 7e4, 2e5, 5e5)[z]:
            continue  # the line alone will do
        if g.area < 3e4 and not (name and re.match(RULES['lines'], name)) and 'Canal' not in name:
            continue
        out.append({'name': name, 'type': 'river', 'g': g, 'osm': [], 'wiki': False})
    # One Thames, however many pieces it arrives in.
    thames = [p for p in out if p['name'] == 'River Thames']
    out = [p for p in out if p['name'] != 'River Thames'] + [{'name': 'River Thames', 'type': 'river', 'g': unary_union([p['g'] for p in thames]), 'osm': [], 'wiki': True}]
    for name, g, key, wiki, t in lakes:
        name = called(name)
        g = tidy(g, 1.5)
        if g.is_empty or g.area / 1e4 < LAKE[zone(g)] * (1 if name else 2.5):
            continue
        w = t.get('water', '')
        kind = 'dock' if re.search(r'\bDocks?\b|Basin', name) or t.get('waterway') == 'dock' or w in ('harbour', 'dock', 'basin') and 'Dock' in name else 'reservoir' if w == 'reservoir' or 'Reservoir' in name or t.get('landuse') == 'reservoir' else 'lake'
        out.append({'name': name.replace('’', "'"), 'type': kind, 'g': g, 'osm': [key], 'wiki': wiki})
    return out


def flat(places):
    """Give every scrap of ground to one place only, with neighbours sharing an exact edge. The map fills all parks as one path, so an overlap would show as a hole."""
    order = sorted(range(len(places)), key=lambda i: (not places[i]['name'], places[i]['g'].area))
    clip = box(BBOX[0] * KX, BBOX[1] * KY, BBOX[2] * KX, BBOX[3] * KY)
    shapes = [shapely.set_precision(places[i]['g'].intersection(clip), 1) for i in order]
    faces = list(polygonize(shapely.unary_union([g.boundary for g in shapes], grid_size=1)))
    tree = STRtree(shapes)
    owner = {}
    f, s = tree.query([q.representative_point() for q in faces], predicate='intersects')
    for a, b in zip(f, s):
        owner[a] = min(b, owner.get(a, 10**9))
    mine = defaultdict(list)
    for a, b in owner.items():
        mine[b].append(faces[a])
    keep = []
    for b, fs in mine.items():
        g = multi(shapely.coverage_union_all(fs))
        keep.append(dict(places[order[b]], g=g))
    return keep


def trim(g, hole, part):
    """Drop small holes and scraps."""
    ps = [Polygon(q.exterior, [r for r in q.interiors if Polygon(r).area >= hole]) for q in polys(g)]
    return multi(MultiPolygon([q for q in ps if q.area >= part or len(ps) == 1]))


def simplify(places, tolerance, hole, part):
    """Simplify each stretch of outline once, between the points where outlines meet, so places that share an edge still share it."""
    places = flat([dict(p, g=trim(p['g'], hole, part)) for p in places])
    net = shapely.line_merge(shapely.unary_union([p['g'].boundary for p in places]))
    tree, arcs = STRtree([p['g'] for p in places]), []
    # Long outlines go in lengths, so the estuary is not drawn as finely as Westminster.
    for a in [shapely.ops.substring(l, i / n, (i + 1) / n, normalized=True) for l in lines_of(net) for n in [max(1, round(l.length / 2500))] for i in range(n)]:
        near = tree.query(a, predicate='intersects')
        # A wood's edge is vague on the ground too, so it can take a coarser line.
        t = min(tolerance[zone(a)] * (1.8 if places[i]['type'] in ('wood', 'reserve') else 1) for i in near) if len(near) else tolerance[0]
        if any(places[i]['name'] == 'River Thames' for i in near) and a.centroid.x < 0.25 * KX:
            t = min(t, 8)  # upstream it is only 50 m wide, and a coarse bank would pinch it
        cut = a.simplify(t)
        # A small ring must stay a ring.
        arcs.append(cut if not a.is_ring or len(cut.coords) >= 4 else a.simplify(t / 4))
    faces = list(polygonize(shapely.unary_union(arcs)))
    spots = [shapely.maximum_inscribed_circle(q, tolerance=2) for q in faces]
    mine = defaultdict(list)
    f, i = tree.query([Point(s.coords[0]) for s in spots], predicate='intersects')
    for a, b in zip(f, i):
        mine[b].append(faces[a])
    out = []
    for b, fs in mine.items():
        g = trim(unary_union(fs), hole, part)
        if not g.is_empty:
            out.append(dict(places[b], g=g))
    # Filling a small hole can cover a neighbour that sat in it. The smaller place keeps the ground.
    out.sort(key=lambda p: -p['g'].area)
    tree = STRtree([p['g'] for p in out])
    for i, p in enumerate(out):
        for j in tree.query(p['g'], predicate='overlaps').tolist() + tree.query(p['g'], predicate='contains').tolist():
            if j > i:
                p['g'] = multi(p['g'].difference(out[j]['g']))
    return out


def degrees(g, places=5):
    """Metres back to lon,lat at five places (about a metre). Rounding can pinch a shape, so mend any it breaks."""
    out = shapely.transform(g, lambda c: np.round(c / [KX, KY], places))
    if 'Polygon' in out.geom_type:
        if not out.is_valid:
            out = shapely.set_precision(shapely.make_valid(out), 10 ** -places)
            out = multi(out)
        out = shapely.remove_repeated_points(out, 0)
    else:
        out = shapely.remove_repeated_points(out, 0)
    return out


def geojson(g):
    m = mapping(g)
    r = lambda v: [r(x) for x in v] if isinstance(v, (list, tuple)) else round(v, 5)
    return {'type': m['type'], 'coordinates': r(m['coordinates'])}


# ---- names

def label(g, name):
    """The roomiest spot in the shape, then how wide the shape is there."""
    big = max(polys(g), key=lambda q: q.area)
    solid = Polygon(big.exterior)
    spot = Point(shapely.maximum_inscribed_circle(big, tolerance=max(5, math.sqrt(big.area) / 60)).coords[0])
    w = big.bounds
    row = [l for l in lines_of(LineString([(w[0] - 1, spot.y), (w[2] + 1, spot.y)]).intersection(solid)) if l.distance(spot) < 1]
    room = max([l.length for l in row] + [.8 * math.sqrt(big.area)])
    return spot, room


def score(name, area, wiki, spot, known):
    size = 12 * math.log10(max(area, 1000) / 1000)          # 0 for a tenth of a hectare, 60 for 10,000 ha
    s = size + (30 if known else 0) + (6 if wiki else 0) + (6 if spot.distance(CENTRE) < 9000 else 0)
    return int(max(1, min(100, round(s))))


def zoom_for(name, room, rank):
    """Pixels per map unit from which the name is worth showing at 11 px. 1 unit is 200 m."""
    text = max(len(w) for w in re.split(r'\n', name)) * 5.8
    fits = text / (1.5 * room / UNIT)
    return round(max(1.0, min(40.0, fits * (1.45 - rank / 100))), 1)


def named(p, extra=None):
    spot, room = label(p['g'], p['name'])
    rank = score(p['name'], p['g'].area, p['wiki'], spot, p.get('known', False))
    return {'name': p['name'], 'label': [round(spot.x / KX, 5), round(spot.y / KY, 5)], 'rank': rank, 'zoom': zoom_for(p['name'], room, rank)}


def feature(kind, p):
    props = {'kind': kind, 'type': p['type']}
    if p['name']:
        props |= (named(p) if p['type'] != 'river' else {'name': p['name']}) | {'ha': round(p['g'].area / 1e4, 1)}
    return {'type': 'Feature', 'properties': props, 'geometry': geojson(degrees(p['g']))}


# ---- rivers and canals as lines

def collect_lines(raw, water):
    wanted, no = re.compile(RULES['lines']), re.compile(RULES['canal_drop'])
    groups = defaultdict(list)
    for t, g in raw:
        canal = t['waterway'] == 'canal' and t['name'] not in ('New River', 'River Lee Navigation', 'River Stort Navigation', 'River Wey Navigation')
        if not (wanted.match(t['name']) or (canal and not no.search(t['name']))) or t.get('tunnel') == 'culvert':
            continue
        groups['canal' if canal else 'river', t['name']].append(g)
    wet = unary_union([p['g'] for p in water])
    shapely.prepare(wet)
    thames = next(p['g'] for p in water if p['name'] == 'River Thames')
    banks = thames.boundary
    shapely.prepare(banks)
    out, whole = [], []
    clip = box(BBOX[0] * KX, BBOX[1] * KY, BBOX[2] * KX, BBOX[3] * KY)
    near = NET.buffer(6500)
    for (kind, name), gs in groups.items():
        g = unary_union(gs).intersection(clip if name == 'River Thames' else near)
        if g.length < 1500:
            continue
        g = linemerge(MultiLineString(lines_of(g))) if len(lines_of(g)) > 1 else g
        whole.append((kind, name, g))
        base = 9 if kind == 'canal' else 8
        parts = defaultdict(list)
        for l in lines_of(g):
            for covered, bit in ((True, l.intersection(wet)), (False, l.difference(wet))):
                for b in lines_of(bit):
                    if b.length < 25:
                        continue
                    if name == 'River Thames':
                        for i in range(max(1, round(b.length / 1500))):
                            n = max(1, round(b.length / 1500))
                            c = shapely.ops.substring(b, i / n, (i + 1) / n, normalized=True)
                            d = np.percentile([Point(q).distance(banks) for q in shapely.segmentize(c, 40).coords], 15)
                            parts[covered, int(max(20, min(600, round(2 * d / 20) * 20)))].append(c)
                    else:
                        parts[covered, base].append(b)
        for (covered, width), bs in sorted(parts.items()):
            m = linemerge(MultiLineString(bs)) if len(bs) > 1 else bs[0]
            m = m.simplify(30 if covered else 12)
            props = {'kind': kind, 'name': name, 'width': width}
            if covered:
                props['covered'] = True
            out.append({'type': 'Feature', 'properties': props, 'geometry': geojson(degrees(m))})
    return out, whole


def along(whole, water):
    """Names to set along the water: a spot every so often, with the angle of the water there."""
    every = {'River Thames': 9000}
    out = []
    for kind, name, g in whole:
        pick = [l for l in lines_of(g) if l.length > 2500]
        for l in pick:
            step = every.get(name, 14000)
            n = max(1, int(l.length // step))
            for i in sorted(range(n), key=lambda i: i % 3 != 1):
                at = (i + .5) / n * l.length
                best = None
                for d in range(-2000, 2001, 250):  # the straightest reach near here
                    a, b = l.interpolate(at + d - 450), l.interpolate(at + d + 450)
                    if not 450 <= at + d <= l.length - 450:
                        continue
                    straight = a.distance(b)
                    if best is None or straight > best[0]:
                        best = (straight, l.interpolate(at + d), math.degrees(math.atan2(-(b.y - a.y), b.x - a.x)))
                if not best:
                    continue
                angle = (best[2] + 90) % 180 - 90
                spot = best[1]
                if any(o['name'] == name and math.dist((spot.x, spot.y), o['_']) < step * .45 for o in out):
                    continue
                rank = 95 if name == 'River Thames' else 45 if kind == 'canal' else 50 if name in ('River Lea', 'River Lee Navigation') else 30
                out.append({'name': name, 'kind': kind, 'label': [round(spot.x / KX, 5), round(spot.y / KY, 5)], 'angle': round(angle), 'rank': rank,
                            'zoom': (2.5 if i % 3 == 1 else 6) if name == 'River Thames' else 7 if rank >= 45 else 10, '_': (spot.x, spot.y)})
    for o in out:
        del o['_']
    return out


def islands(areas, thames):
    out = []
    reach = Polygon(max(polys(thames), key=lambda q: q.area).exterior).buffer(30)
    for t, g in areas.values():
        if t.get('place') in ('island', 'islet') and t.get('name', 'Unnamed')[:7] != 'Unnamed':
            g = metres(g)
            if g.area > 6000 and g.area < 3e6 and reach.intersects(g):
                p = {'name': called(t['name']), 'g': g, 'wiki': 'wikidata' in t}
                n = named(p)
                out.append(n | {'kind': 'island', 'zoom': max(12.0, n['zoom'])})
    return out


def overview(parks, water, whole):
    """One shape for all green, one for all water, few points: what a phone draws when the whole network is in view."""
    def one(places, close, least, hole):
        g = unary_union([p['g'].buffer(close, join_style='mitre', mitre_limit=2) for p in places]).buffer(-close, join_style='mitre', mitre_limit=2)
        g = MultiPolygon([Polygon(q.exterior, [r for r in q.interiors if Polygon(r).area > hole]) for q in polys(g) if q.area > least])
        return multi(shapely.make_valid(shapely.set_precision(g.simplify(OVERVIEW), 1)))
    out = [('park', None, one(parks, 120, 500_000, 600_000)), ('water', None, one([p for p in water if p['type'] != 'river'], 20, 120_000, 100_000)),
           ('water', 'River Thames', one([p for p in water if p['name'] == 'River Thames'], 0, 200_000, 150_000))]
    # The two waters may touch once simplified; keep them apart so an even-odd fill has no holes.
    out[1] = ('water', None, multi(out[1][2].difference(out[2][2].buffer(5))))
    feats = []
    for kind, name, g in out:
        d = degrees(g, 4)
        feats.append({'type': 'Feature', 'properties': {'kind': kind} | ({'name': name} if name else {}), 'geometry': geojson(d)})
    big = {'River Thames': 60, 'River Lea': 8, 'River Lee Navigation': 9}
    for kind, name, g in whole:
        if name in big or kind == 'canal' or g.length > 18_000:
            m = MultiLineString([l for l in lines_of(g) if l.length > 1200] or lines_of(g)).simplify(OVERVIEW)
            feats.append({'type': 'Feature', 'properties': {'kind': kind, 'name': name, 'width': big.get(name, 8)}, 'geometry': geojson(degrees(m, 4))})
    return feats


def main():
    raw = pickle.loads((HERE / 'cache/osm.pickle').read_bytes())
    areas = raw['areas']
    streams = [(t, metres(g)) for t, g in raw['lines'].values()]
    parks, inside = collect_parks(areas)
    water = collect_water(areas, [(t['name'], g) for t, g in streams])
    print(f'{len(parks)} green places, {len(inside)} names inside them, {len(water)} waters', flush=True)
    for group in (parks, water):  # there are several Victoria Parks: only the largest is the well-known one
        best = {}
        for p in group:
            n = norm(p['name'])
            if n in KNOWN and p['g'].area > (best[n]['g'].area if n in best else 0):
                best[n] = p
        for p in best.values():
            p['known'] = True
    parks, water = simplify(parks, TOLERANCE, 8000, 4000), simplify(water, [t * .9 for t in TOLERANCE], 2000, 800)
    rivers, whole = collect_lines(streams, water)
    places = along(whole, water) + islands(areas, next(p['g'] for p in water if p['name'] == 'River Thames'))
    for p in inside:
        n = named(p)
        n['rank'] = max(1, n['rank'] - 12)
        places.append(n | {'kind': 'park', 'zoom': max(9.0, n['zoom'])})
    boundary = next(g for t, g in areas.values() if t.get('boundary') == 'administrative')
    boundary = {'type': 'Feature', 'properties': {'kind': 'boundary', 'name': 'Greater London', 'osm': ['relation/175342']},
                'geometry': geojson(degrees(metres(boundary).simplify(25)))}
    by_size = lambda f: -f['properties'].get('ha', 0)
    feats = [boundary] + sorted([feature('park', p) for p in parks], key=by_size) + sorted([feature('water', p) for p in water], key=by_size) + rivers
    feats = [f for f in feats if f['geometry']['coordinates']]
    data = {'type': 'FeatureCollection', 'version': 2, 'bbox': list(BBOX), 'source': 'OpenStreetMap contributors, Geofabrik county extracts',
            'sourceDate': raw['date'], 'attribution': '© OpenStreetMap contributors', 'attributionUrl': 'https://www.openstreetmap.org/copyright',
            'license': 'ODbL-1.0', 'licenseUrl': 'https://opendatacommons.org/licenses/odbl/1-0/', 'widthsEstimated': True, 'simplificationMetres': list(TOLERANCE),
            'overviewBelow': 2.6, 'overview': overview(parks, water, whole) + [boundary | {'geometry': geojson(degrees(metres(shapely.geometry.shape(boundary['geometry'])).simplify(80), 4))}],
            'places': sorted(places, key=lambda p: -p['rank']), 'features': feats}
    blob = json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode()
    size = len(gzip.compress(blob, 9))
    points = lambda fs: sum(shapely.get_num_coordinates(shapely.geometry.shape(f['geometry'])) for f in fs)
    for k in ('park', 'water', 'river', 'canal', 'boundary'):
        fs = [f for f in feats if f['properties']['kind'] == k]
        big = Counter()
        for f in fs:
            big[f['properties'].get('type'), 'named' if f['properties'].get('name') else ''] += points([f])
        print('  ', {' '.join(filter(None, a)): int(n) for a, n in big.most_common(8)})
        print(f'{k:9}{len(fs):5} shapes {points(fs):7} points')
    print(f'overview {points(data["overview"])} points, {len(gzip.compress(json.dumps(data["overview"], separators=(",", ":")).encode()))} gzipped; {len(places)} extra names')
    print(f'{len(blob):,} bytes, {size:,} gzipped')
    if size > MAX_GZIP:
        (HERE / 'cache/toobig.json').write_bytes(blob)
        raise SystemExit('Over the size limit: nothing written')
    out = ROOT / 'public/data/london.json'
    tmp = out.with_suffix('.json.tmp')
    tmp.write_bytes(blob)
    tmp.replace(out)


if __name__ == '__main__':
    main()
