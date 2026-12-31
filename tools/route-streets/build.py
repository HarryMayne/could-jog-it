#!/usr/bin/env python3
# /// script
# requires-python = ">=3.11"
# dependencies = ["requests", "shapely>=2.1,<3"]
# ///
"""Street data for the big route view: the streets, paths, parks and water around one run.

uv run tools/route-streets/build.py waterloo-city-waterloo-bank [more run ids]
uv run tools/route-streets/build.py --all        # every run in public/geo

Reads public/geo/<id>.json, writes public/streets/<id>.json. A file whose route has not changed is
left alone (--force rebuilds it). Raw answers are cached in tools/route-streets/cache, and requests
go out one at a time. The data is OpenStreetMap's, under the ODbL.
"""
import argparse, gzip, hashlib, json, math, time
from pathlib import Path

import requests
from shapely import STRtree, make_valid, transform
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import linemerge, polygonize, unary_union

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
ENDPOINT = 'https://overpass.private.coffee/api/interpreter'  # open to any project; overpass-api.de also works when it is up
HEADERS = {'User-Agent': 'route-streets/1.0'}
VERSION = 3
LIMIT = 300_000         # bytes, gzipped
# Metres from the route: main roads, parks and water; streets; paths; and everything, down to drives and sidewalks.
SHORT, LONG = (1500, 700, 420, 40), (900, 320, 320, 40)   # a run under SHORT_KM has room to spare, so it gets more of its surroundings
SHORT_KM = 10
PIECE = 2500            # metres of route per request
MAIN = {'motorway': 0, 'trunk': 0, 'primary': 0, 'secondary': 1, 'tertiary': 1}
STREET = {'unclassified': 2, 'residential': 2, 'living_street': 2, 'pedestrian': 2, 'road': 2, 'service': 3, 'track': 3}
PATH = {'footway': 4, 'path': 4, 'cycleway': 4, 'bridleway': 4, 'steps': 5}
GREEN = ('["leisure"~"^(park|common|nature_reserve|recreation_ground|golf_course)$"]', '["landuse"~"^(cemetery|recreation_ground|forest|village_green|meadow)$"]', '["natural"~"^(wood|heath|scrub|grassland)$"]')


def pieces(route):
    out, cur, run = [], [route[0]], 0
    for a, b in zip(route, route[1:]):
        run += math.hypot((b[0] - a[0]) * 111195, (b[1] - a[1]) * 69200)
        cur.append(b)
        if run > PIECE:
            out.append(cur); cur, run = [b], 0
    return out + ([cur] if len(cur) > 1 else [])


def within(points, reach):
    """A box round some of the route. The server answers boxes far quicker than distances; the exact cut is made here."""
    lat, lon = [p[0] for p in points], [p[1] for p in points]; dy, dx = reach / 111195, reach / 69000
    return f'({min(lat) - dy:.4f},{min(lon) - dx:.4f},{max(lat) + dy:.4f},{max(lon) + dx:.4f})'


def query(piece, zones):
    WIDE, NEAR, *_ = zones
    main = '|'.join(MAIN)
    return ('[out:json][timeout:90];('
            f'way["highway"~"^({main})(_link)?$"]{within(piece, WIDE)};'
            f'way["highway"]{within(piece, NEAR)};'
            + ''.join(f'wr{g}{within(piece, WIDE)};' for g in GREEN)
            + f'wr["natural"="water"]{within(piece, WIDE)};way["waterway"~"^(river|canal|stream)$"]["tunnel"!~"."]{within(piece, WIDE)};'
            ');out geom;')


def fetch(q, endpoint, refresh):
    cache = HERE / 'cache'; cache.mkdir(exist_ok=True)
    path = cache / (hashlib.sha256(q.encode()).hexdigest()[:16] + '.json.gz')
    if path.exists() and not refresh:
        return json.loads(gzip.decompress(path.read_bytes()))
    for wait in [15] * 30 + [60] * 10 + [0]:   # a busy server says so at once and asks for 15 s; it often has room soon after
        try:
            r = requests.post(endpoint, data={'data': q}, headers=HEADERS, timeout=180)
            why = f'HTTP {r.status_code}'
            if r.ok:
                data = r.json()
                if not data.get('remark'):
                    path.write_bytes(gzip.compress(r.content)); time.sleep(3)
                    return data
                why = data['remark']
            elif r.status_code not in (429, 502, 503, 504):
                r.raise_for_status()
        except (requests.ConnectionError, requests.Timeout, ValueError) as e:
            why = type(e).__name__
        if wait:
            print(f'  {why}, waiting {wait} s', flush=True); time.sleep(wait)
    raise SystemExit(f'The street server would not answer: {why}. Nothing written; run again later to carry on.')


def encode(points):
    """Google's polyline encoding, lat then lon, five decimals."""
    out, py, px = [], 0, 0
    for x, y in points:
        y, x = round(y * 1e5), round(x * 1e5)
        for v in (y - py, x - px):
            v = ~(v << 1) if v < 0 else v << 1
            while v >= 32:
                out.append(chr((32 | v & 31) + 63)); v >>= 5
            out.append(chr(v + 63))
        py, px = y, x
    return ''.join(out)


def parts(g, kind):
    if g is None or g.is_empty: return []
    if g.geom_type == kind: return [g]
    return [p for c in getattr(g, 'geoms', []) for p in parts(c, kind)]


def area(e):
    ring = lambda pts: [(p['lon'], p['lat']) for p in pts if p]
    if e['type'] == 'way':
        c = ring(e.get('geometry', []))
        return make_valid(Polygon(c)) if len(c) > 3 and c[0] == c[-1] else None
    side = {'outer': [], 'inner': []}
    for m in e.get('members', []):
        if m['type'] == 'way' and len(m.get('geometry', [])) > 1:
            side['inner' if m.get('role') == 'inner' else 'outer'].append(LineString(ring(m['geometry'])))
    if not side['outer']: return None
    g = unary_union(list(polygonize(unary_union(side['outer']))))
    return make_valid(g.difference(unary_union(list(polygonize(unary_union(side['inner'])))))) if side['inner'] else make_valid(g)


def build(run_id, args):
    route = json.loads((ROOT / f'public/geo/{run_id}.json').read_text())['line']
    zones = WIDE, NEAR, PATHS, HERE_M = SHORT if sum(math.hypot((b[0] - a[0]) * 111.195, (b[1] - a[1]) * 69.2) for a, b in zip(route, route[1:])) < SHORT_KM else LONG
    stamp = hashlib.sha256(json.dumps([VERSION, zones, route]).encode()).hexdigest()[:12]
    target = ROOT / f'public/streets/{run_id}.json'
    if target.exists() and not args.force and not args.refresh and json.loads(target.read_text()).get('route') == stamp:
        print(f'{run_id}: up to date'); return
    found, date, todo = {}, '', pieces(route)
    for i, p in enumerate(todo):
        print(f'{run_id}: part {i + 1} of {len(todo)}', flush=True)
        data = fetch(query(p, zones), args.endpoint, args.refresh)
        date = max(date, data.get('osm3s', {}).get('timestamp_osm_base', ''))
        for e in data['elements']: found[e['type'], e['id']] = e

    lat0 = sum(p[0] for p in route) / len(route); kx, ky = 111320 * math.cos(math.radians(lat0)), 111195
    metres = lambda g: transform(g, lambda a: a * (kx, ky))
    degrees = lambda g: transform(g, lambda a: a / (kx, ky))
    track = metres(LineString([(b, a) for a, b in route]))
    zone = {r: track.buffer(r, 12) for r in zones}

    ways, areas = {}, []
    for (kind, _), e in found.items():
        t = e.get('tags', {}); hw = t.get('highway', ''); name = t.get('name', '')
        if hw:
            c = [(p['lon'], p['lat']) for p in e.get('geometry', []) if p]
            if len(c) < 2: continue
            g = metres(LineString(c)); base = hw.removesuffix('_link')
            # Sidewalks, drives and car parks are clutter unless the route uses them.
            small = t.get('footway') in ('sidewalk', 'crossing', 'traffic_island') or t.get('service') in ('parking_aisle', 'driveway', 'drive-through') or t.get('area') == 'yes' or t.get('indoor') in ('yes', 'room', 'corridor') or (base in PATH and t.get('level', '0') != '0') or t.get('access') in ('private', 'no') and t.get('foot') not in ('yes', 'designated', 'permissive')
            if base in MAIN:
                if t.get('tunnel') and g.length > 150: continue
                cls, r = MAIN[base], WIDE
            elif base in STREET: cls, r = STREET[base], NEAR
            elif base in PATH: cls, r = PATH[base], PATHS
            else: continue   # building sites, proposals, platforms
            if small: r = HERE_M
            if name and t.get('footway') == 'sidewalk': name = ''
            ways.setdefault((cls, name, r), []).append(g)
        elif t.get('waterway'):
            c = [(p['lon'], p['lat']) for p in e.get('geometry', []) if p]
            if len(c) < 2: continue
            g = metres(LineString(c))
            ways.setdefault((7 if t['waterway'] == 'stream' else 6, name, WIDE), []).append(g)
        else:
            g = area(e)
            if g is None: continue
            water = t.get('natural') == 'water'
            if not water and t.get('leisure') == 'nature_reserve' and t.get('boundary'): continue
            for p in parts(metres(g).intersection(zone[WIDE]), 'Polygon'):
                if p.area > (400 if water else 1500): areas.append((1 if water else 0, name, p))

    # The tidal Thames is mapped as coast: two banks, with the water on the right of each.
    banks = [metres(LineString([(p['lon'], p['lat']) for p in e.get('geometry', []) if p])) for e in fetch(f'[out:json][timeout:90];way["natural"="coastline"]{within(route, WIDE + 100)};out geom;', args.endpoint, args.refresh)['elements'] if len(e.get('geometry', [])) > 1]
    if banks:
        shore = unary_union(banks).intersection(zone[WIDE]); right = []
        for g in banks:
            for (x0, y0), (x1, y1) in zip(g.coords, g.coords[1:]):
                l = math.hypot(x1 - x0, y1 - y0)
                if l > 4: right.append(Point((x0 + x1) / 2 + (y1 - y0) / l, (y0 + y1) / 2 - (x1 - x0) / l))
        tree = STRtree(right)
        for face in polygonize(unary_union([shore, zone[WIDE].boundary])):
            if len(tree.query(face, 'contains')) and zone[WIDE].contains(face.representative_point()): areas.append((1, 'River Thames', face))

    # Finer near the route, coarser away from it; coarser all round if the file is still too big.
    def pack(k, reach):
        names, index, lines, shapes = [], {}, [], []
        def nm(s):
            if not s: return -1
            if s not in index: index[s] = len(names); names.append(s)
            return index[s]
        mid = track.buffer(110, 8)
        for (cls, name, r), gs in sorted(ways.items(), key=lambda x: (x[0][0], x[0][1], x[0][2])):
            cut = zone[r] if reach == 1 or r in (HERE_M, WIDE) else track.buffer(r * reach, 12)
            whole = unary_union(gs).intersection(cut)
            whole = linemerge(whole) if whole.geom_type == 'MultiLineString' else whole
            for g in parts(whole, 'LineString'):
                if g.length < 8 and not name: continue
                g = g.simplify((1.1 if g.intersects(mid) else 2.5) * k)
                lines.append([cls, nm(name), encode(degrees(g).coords)])
        for w in (0, 1):
            groups = {}
            for kind, name, p in areas:
                if kind == w: groups.setdefault(name, []).append(p)
            for name, ps in sorted(groups.items()):
                for p in parts(make_valid(unary_union(ps).simplify(3.5 * k)), 'Polygon'):
                    rings = [p.exterior] + [h for h in p.interiors if Polygon(h).area > 400]
                    shapes.append([w, nm(name), [encode(degrees(h).coords) for h in rings]])
        out = {'v': VERSION, 'route': stamp, 'source': 'OpenStreetMap contributors', 'licence': 'ODbL-1.0', 'licenceUrl': 'https://www.openstreetmap.org/copyright', 'date': date[:10],
               'reach': WIDE, 'names': names, 'lines': lines, 'areas': shapes}
        return json.dumps(out, ensure_ascii=False, separators=(',', ':')).encode()

    for k, reach in ((1, 1), (1.3, .85), (1.6, .75), (2, .65), (2.5, .5)):
        blob = pack(k, reach); size = len(gzip.compress(blob, 9, mtime=0))
        if size < LIMIT: break
    else:
        raise SystemExit(f'{run_id}: still {size:,} bytes gzipped, over {LIMIT:,}')
    target.parent.mkdir(exist_ok=True)
    tmp = target.with_suffix('.tmp'); tmp.write_bytes(blob); tmp.replace(target)
    d = json.loads(blob)
    print(f'{run_id}: {size / 1000:.0f} kB gzipped, {len(blob) / 1000:.0f} kB plain, {len(d["lines"])} lines, {len(d["areas"])} areas, {len(d["names"])} names, detail step {k}', flush=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('ids', nargs='*'); ap.add_argument('--all', action='store_true'); ap.add_argument('--force', action='store_true')
    ap.add_argument('--refresh', action='store_true', help='fetch again instead of using the cache'); ap.add_argument('--endpoint', default=ENDPOINT)
    args = ap.parse_args()
    ids = sorted(p.stem for p in (ROOT / 'public/geo').glob('*.json')) if args.all else args.ids
    if not ids: ap.error('give a run id, or --all')
    for i in ids: build(i, args)


if __name__ == '__main__':
    main()
