#!/usr/bin/env python3
# /// script
# requires-python = ">=3.11"
# dependencies = ["osmium>=4", "shapely>=2.1,<3", "numpy"]
# ///
"""The street map under the big route view: all of London's streets, paths, parks and water, cut into squares.

uv run tools/route-streets/build.py <greater-london-latest.osm.pbf>

The file is the Greater London extract from https://download.geofabrik.de/europe/united-kingdom/england.html
(about 130 MB; keep it out of the repo). Takes about a minute and a half. Writes public/streets:
  main.json     the main roads of all London, for looking from far out, and the list of squares
  <x>-<y>.json  one square, a web Mercator tile at zoom 14 (about 1.5 km across)

Also reads:
  public/geo              the runs: the smallest ways, like pavements and drives, are kept only beside them
  public/data/london.json rough parks and rivers, for beyond the edge of the extract
  outside.json            streets beyond the edge, near the runs that go there; the extract has none

The data is OpenStreetMap's, under the ODbL.
"""
import argparse, gzip, json, math, time
from multiprocessing import get_context
from pathlib import Path

import numpy as np
import osmium
import shapely
from shapely.ops import linemerge, unary_union

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
VERSION = 5
CREDIT = {'source': 'OpenStreetMap contributors', 'licence': 'ODbL-1.0', 'licenceUrl': 'https://www.openstreetmap.org/copyright'}
ZOOM = 14
AROUND = 40075017 * math.cos(math.radians(51.5))   # metres round the world at London: every sum here is in these metres
WIDE = AROUND / 2 ** ZOOM                           # metres across a square
LAP = 8                                             # parks and water run this far past the edge of a square, so no gap shows
# 0 main road, 1 lesser main road, 2 street, 3 service road or track, 4 path, 5 steps, 6 river or canal, 7 stream
KIND = {'motorway': 0, 'trunk': 0, 'primary': 0, 'secondary': 1, 'tertiary': 1,
        'unclassified': 2, 'residential': 2, 'living_street': 2, 'pedestrian': 2, 'road': 2, 'service': 3, 'track': 3,
        'footway': 4, 'path': 4, 'cycleway': 4, 'bridleway': 4, 'steps': 5}
GREEN = {('leisure', v) for v in ('park', 'common', 'nature_reserve', 'recreation_ground', 'golf_course')} \
    | {('landuse', v) for v in ('cemetery', 'recreation_ground', 'forest', 'village_green', 'meadow')} \
    | {('natural', v) for v in ('wood', 'heath', 'scrub', 'grassland')}


# Places as metres, and as the short text the site reads

def metres(a):
    a = np.asarray(a, float)
    return np.column_stack([(a[:, 0] / 360 + .5) * AROUND, (.5 - np.log(np.tan(np.pi / 4 + a[:, 1] * np.pi / 360)) / (2 * np.pi)) * AROUND])


def degrees(a):
    return np.column_stack([(a[:, 0] / AROUND - .5) * 360, np.degrees(2 * np.arctan(np.exp((.5 - a[:, 1] / AROUND) * 2 * np.pi)) - np.pi / 2)])


def encode(points):
    out, py, px = [], 0, 0
    for x, y in np.rint(degrees(np.asarray(points)) * 1e5).astype(int).tolist():
        for v in (y - py, x - px):
            v = ~(v << 1) if v < 0 else v << 1
            while v >= 32:
                out.append(chr((32 | v & 31) + 63)); v >>= 5
            out.append(chr(v + 63))
        py, px = y, x
    return ''.join(out)


def decode(s):
    out, i, at = [], 0, [0, 0]
    while i < len(s):
        for w in (0, 1):
            v = shift = 0
            while True:
                b = ord(s[i]) - 63; i += 1; v |= (b & 31) << shift; shift += 5
                if b < 32: break
            at[w] += ~(v >> 1) if v & 1 else v >> 1
        out.append((at[1] / 1e5, at[0] / 1e5))
    return metres(out)


def parts(g, kind):
    if g is None or g.is_empty: return []
    if g.geom_type == kind: return [g]
    return [p for c in getattr(g, 'geoms', []) for p in parts(c, kind)]


def polygon(rings):
    return shapely.make_valid(shapely.Polygon(rings[0], [r for r in rings[1:] if len(r) > 3]))


# Reading

class Reader(osmium.SimpleHandler):
    def __init__(self):
        super().__init__(); self.roads, self.water, self.areas, self.edge, self.wkb = [], [], [], None, osmium.geom.WKBFactory()

    def way(self, w):
        t = w.tags; base = t.get('highway', '').removesuffix('_link'); river = t.get('waterway')
        if base not in KIND and (river not in ('river', 'canal', 'stream') or t.get('tunnel')): return
        c = [(n.lon, n.lat) for n in w.nodes if n.location.valid()]
        if len(c) < 2: return
        g = shapely.LineString(metres(c)); name = t.get('name', '')
        if base not in KIND: self.water.append(((7 if river == 'stream' else 6, name), g)); return
        if KIND[base] < 2 and t.get('tunnel') and g.length > 150: return
        small = t.get('footway') in ('sidewalk', 'crossing', 'traffic_island') or t.get('service') in ('parking_aisle', 'driveway', 'drive-through') \
            or t.get('area') == 'yes' or t.get('indoor') in ('yes', 'room', 'corridor') or KIND[base] > 3 and t.get('level', '0') != '0' \
            or t.get('access') in ('private', 'no') and t.get('foot') not in ('yes', 'designated', 'permissive')
        self.roads.append(((KIND[base], '' if t.get('footway') == 'sidewalk' else name), g, small))

    def area(self, a):
        t = a.tags; wet = t.get('natural') == 'water'; london = t.get('boundary') == 'administrative' and t.get('name') == 'Greater London'
        if not (wet or london or any((k, t.get(k)) in GREEN for k in ('leisure', 'landuse', 'natural'))): return
        if not wet and not london and t.get('leisure') == 'nature_reserve' and t.get('boundary'): return
        try: g = shapely.make_valid(shapely.transform(shapely.from_wkb(self.wkb.create_multipolygon(a)), metres))
        except RuntimeError: return   # a broken outline
        if london: self.edge = g
        elif g.area > (400 if wet else 1500): self.areas.append((wet, t.get('name', ''), g))


def read(pbf):
    r = Reader(); r.apply_file(str(pbf), locations=True, idx='flex_mem')
    if r.edge is None: raise SystemExit('No outline of Greater London in that file')
    return {'roads': r.roads, 'water': r.water, 'areas': r.areas, 'edge': r.edge}


def beyond(edge, lines):
    """What is known past the edge of the extract: streets and areas near some runs, and rough parks and rivers elsewhere."""
    d = json.loads((HERE / 'outside.json').read_text()); name = lambda n: d['names'][n] if n >= 0 else ''
    known = unary_union([polygon([decode(s) for s in rings]) for rings in d['covers']])
    extra = [((c, name(n)), shapely.LineString(decode(s))) for c, n, s in d['lines']]
    areas = [(w == 1, name(n), polygon([decode(s) for s in rings])) for w, n, rings in d['areas']]
    # The extract runs a little way past the edge. Leave out the ways that are in both.
    tree = shapely.STRtree([g for _, g in extra]); out = []
    for m, g in lines:
        if not edge.intersects(g) or not edge.contains(g):
            past = g.difference(edge); near = tree.query(past, 'dwithin', 8)
            if len(near) and past.difference(unary_union([extra[i][1] for i in near]).buffer(8)).length < past.length / 2: g = g.intersection(edge)
        out += [(m, q) for q in parts(g, 'LineString')]
    rough = []
    for f in json.loads((ROOT / 'public/data/london.json').read_text())['features']:
        p, g = f['properties'], shapely.geometry.shape(f['geometry'])
        if p['kind'] not in ('park', 'water', 'river', 'canal'): continue
        g = shapely.transform(g, metres); g = g.buffer(p['width'] / 2, 4) if p['kind'] in ('river', 'canal') else shapely.make_valid(g)
        rough.append((p['kind'] != 'park', '', g.difference(edge).difference(known)))
    return out + extra, areas, [r for r in rough if not r[2].is_empty]


# Writing

def pack(lines, areas, labels, step, short, extra=None):
    names, index = [], {}
    def nm(s):
        if not s: return -1
        if s not in index: index[s] = len(names); names.append(s)
        return index[s]
    by, L = {}, []
    for c, n, g in lines: by.setdefault((c, n), []).append(g)
    for (c, n), gs in sorted(by.items(), key=lambda x: x[0]):
        w = unary_union(gs); w = linemerge(w) if w.geom_type == 'MultiLineString' else w
        L += [[c, nm(n), encode(g.simplify(step).coords)] for g in parts(w, 'LineString') if n or g.length >= short]
    A = [[int(w), [encode(r.coords) for r in [p.exterior, *p.interiors]]] for w, p in areas]
    B = [[nm(n), encode([(x, y)]), wide] for n, x, y, wide in labels]
    return json.dumps({'v': VERSION, **CREDIT, **(extra or {}), 'names': names, 'lines': L, 'areas': A, 'labels': B}, ensure_ascii=False, separators=(',', ':')).encode()


def square(job):
    (x, y), lines, areas, labels, out = job; b = pack(lines, areas, labels, 1.3, 1)
    (out / f'{x}-{y}.json').write_bytes(b); return len(b), len(gzip.compress(b, 6))


def label(g):
    """The middle of the widest part, and how wide it is there."""
    q = g.representative_point(); x0, _, x1, _ = g.bounds
    across = next((s for s in parts(g.intersection(shapely.LineString([(x0 - 1, q.y), (x1 + 1, q.y)])), 'LineString') if s.distance(q) < 1), None)
    return q.x, q.y, round(across.length) if across else 0


def build(d, out):
    edge = d['edge']; shapely.prepare(edge)
    routes = [metres(np.array(json.loads(p.read_text())['line'])[:, ::-1]) for p in sorted((ROOT / 'public/geo').glob('*.json'))]
    near = unary_union([shapely.LineString(r).simplify(3).buffer(40, 4) for r in routes]); shapely.prepare(near)
    lines = [(m, g) for m, g, small in d['roads'] if not small or near.intersects(g)] + d['water']
    lines, more, rough = beyond(edge, lines); named = d['areas'] + more

    # All parks are one shape and all water another, thinned before cutting, so neighbours and squares meet exactly.
    areas = []
    for wet in (False, True):
        whole = unary_union([g for w, _, g in named + rough if w == wet]).simplify(2.5)
        for p in parts(shapely.make_valid(whole), 'Polygon'):
            if p.area > 300: areas.append((wet, shapely.Polygon(p.exterior, [h for h in p.interiors if shapely.Polygon(h).area > 300])))
    labels = {}
    for _, n, g in named:
        if not n: continue
        x, y, wide = label(max(parts(g, 'Polygon'), key=lambda p: p.area))
        if wide > 20: labels.setdefault((int(x // WIDE), int(y // WIDE)), set()).add((n, round(x, 1), round(y, 1), wide))

    cells = {}
    def spread(items, slot, lap):
        for *m, g in items:
            x0, y0, x1, y1 = (int(v // WIDE) for v in g.bounds)
            for x in range(x0, x1 + 1):
                strip = g if y0 == y1 or x0 == x1 else shapely.clip_by_rect(g, x * WIDE - lap, y0 * WIDE - lap, (x + 1) * WIDE + lap, (y1 + 1) * WIDE + lap)
                for y in range(y0, y1 + 1):
                    q = shapely.clip_by_rect(strip, x * WIDE - lap, y * WIDE - lap, (x + 1) * WIDE + lap, (y + 1) * WIDE + lap)
                    if q.is_empty: continue
                    for p in [q] if not lap else parts(shapely.make_valid(q), 'Polygon'): cells.setdefault((x, y), ([], []))[slot].append((*m, p))
    spread([(*m, g) for m, g in lines], 0, 0); spread(areas, 1, LAP)
    # Past the edge, a square with no streets has nothing to add to the rough map.
    cells = {k: v for k, v in cells.items() if v[0] or edge.intersects(shapely.box(k[0] * WIDE, k[1] * WIDE, (k[0] + 1) * WIDE, (k[1] + 1) * WIDE))}

    out.mkdir(parents=True, exist_ok=True); before = set(out.glob('*.json'))
    main = pack([(c, '', g) for (c, _), g in lines if c < 2], [], [], 7, 15, {'cells': sorted(f'{x}-{y}' for x, y in cells)})
    (out / 'main.json').write_bytes(main)
    with get_context('fork').Pool(4) as pool: size = np.array(list(pool.imap_unordered(square, ((k, *v, sorted(labels.get(k, ())), out) for k, v in cells.items()), 8))) / 1000
    for p in before - {out / 'main.json'} - {out / f'{x}-{y}.json' for x, y in cells}: p.unlink()
    print(f'main.json {len(main) / 1000:.0f} kB, {len(gzip.compress(main)) / 1000:.0f} zipped; {len(cells)} squares, {size[:, 0].sum() / 1000:.1f} MB, '
          f'{size[:, 1].sum() / 1000:.1f} zipped; each zipped: middle {np.median(size[:, 1]):.0f} kB, biggest {size[:, 1].max():.0f}')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('pbf', type=Path); ap.add_argument('--out', type=Path, default=ROOT / 'public/streets')
    args = ap.parse_args(); t = time.time()
    data = read(args.pbf); print(f'read in {time.time() - t:.0f} s', flush=True)
    build(data, args.out); print(f'done in {time.time() - t:.0f} s')
