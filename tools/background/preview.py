#!/usr/bin/env python3
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["skia-python"]
# ///
"""Draw london.json the way agents/reports/claude/real-map-data.md suggests, to check it by eye.

uv run tools/background/preview.py OUT.png LON LAT ZOOM [WIDTH HEIGHT] [--old] [--dark] [--file F]
ZOOM is pixels per map unit (200 m), as in the map engine. --old draws it as the engine did before the overview and names.
"""
import argparse, json, math
from pathlib import Path
import skia

ROOT = Path(__file__).resolve().parents[2]
LAT0, LON0 = 51.5135, -0.125
COS = math.cos(math.radians(LAT0))
unit = lambda lon, lat: (86 + (lon - LON0) * COS * 556, 52 - (lat - LAT0) * 556)

ap = argparse.ArgumentParser()
ap.add_argument('out'); ap.add_argument('lon', type=float); ap.add_argument('lat', type=float); ap.add_argument('zoom', type=float)
ap.add_argument('size', type=int, nargs='*', default=[1400, 900])
ap.add_argument('--old', action='store_true'); ap.add_argument('--dark', action='store_true'); ap.add_argument('--plain', action='store_true'); ap.add_argument('--file', default=ROOT / 'public/data/london.json')
a = ap.parse_args()
W, H = a.size
data, net = json.loads(Path(a.file).read_text()), json.loads((ROOT / 'public/data/network.json').read_text())
z, (cx, cy) = a.zoom, unit(a.lon, a.lat)
C = dict(page='#15171c', park='#1c2b22', wood='#213629', river='#1d3340', edge='#2c3039', name='#7fae8c', wet='#76a6c4') if a.dark else dict(page='#ffffff', park='#e2f1dd', wood='#d3e8cc', river='#c9e4f3', edge='#dcdfe5', name='#4d7a4a', wet='#3f7fa6')
col = lambda h: skia.Color(*(int(h[i:i + 2], 16) for i in (1, 3, 5)))
surface = skia.Surface(W * 2, H * 2)
cv = surface.getCanvas(); cv.clear(col(C['page'])); cv.scale(2, 2)


def path(geoms, closed):
    p = skia.Path()
    p.setFillType(skia.PathFillType.kEvenOdd)
    def add(c):
        if isinstance(c[0][0], (int, float)):
            q = [((x - cx) * z + W / 2, (y - cy) * z + H / 2) for x, y in (unit(*v) for v in c)]
            p.addPoly([skia.Point(*v) for v in q], closed)
        else:
            for d in c: add(d)
    for g in geoms: add(g)
    return p


def fill(gs, c): cv.drawPath(path(gs, True), skia.Paint(AntiAlias=True, Color=col(c)))
def stroke(gs, c, w, closed=False): cv.drawPath(path(gs, closed), skia.Paint(AntiAlias=True, Color=col(c), Style=skia.Paint.kStroke_Style, StrokeWidth=w, StrokeCap=skia.Paint.kRound_Cap, StrokeJoin=skia.Paint.kRound_Join))


fs = data['features'] if a.old or 'overview' not in data or z >= data['overviewBelow'] else data['overview']
pick = lambda *k: [f for f in fs if f['properties']['kind'] in k]
geo = lambda q: [f['geometry']['coordinates'] for f in q]
fill(geo(pick('park')), C['park'])
if not a.old: fill(geo([f for f in pick('park') if f['properties'].get('type') == 'wood']), C['wood'])
stroke(geo(pick('boundary')), C['edge'], 1.2, True)
fill(geo(pick('water')), C['river'])
for f in pick('river', 'canal'):
    p = f['properties']; w = p['width'] / 200
    if a.old: px = max(w * z, 3 if w > .4 else 1)
    elif p.get('covered') and z > 6: continue
    else: px = max(w * z, 1.6 if p['name'] == 'River Thames' else .8)
    stroke([f['geometry']['coordinates']], C['river'], px)
if not a.plain:
    at = {s['id']: (s['lon'], s['lat']) for s in net['stations']}
    for l in net['lines']: stroke([[at[u], at[v]] for u, v in l['edges']], l.get('color', '#888888'), 2)
if not a.old and 'places' in data:
    font, boxes = skia.Font(skia.Typeface('Helvetica'), 11), []
    names = [dict(f['properties']) for f in data['features'] if f['properties'].get('label')] + data['places']
    for n in sorted(names, key=lambda n: -n['rank']):
        if n['zoom'] > z: continue
        x, y = unit(*n['label']); x, y = (x - cx) * z + W / 2, (y - cy) * z + H / 2
        if not (0 < x < W and 0 < y < H): continue
        w = font.measureText(n['name']); ang = n.get('angle', 0); r = math.radians(ang)
        bw, bh = abs(w * math.cos(r)) + abs(12 * math.sin(r)), abs(w * math.sin(r)) + abs(12 * math.cos(r))
        b = (x - bw / 2 - 4, y - bh / 2 - 3, x + bw / 2 + 4, y + bh / 2 + 3)
        if any(b[0] < q[2] and q[0] < b[2] and b[1] < q[3] and q[1] < b[3] for q in boxes): continue
        boxes.append(b); cv.save(); cv.translate(x, y); cv.rotate(ang)
        cv.drawString(n['name'], -w / 2, 4, font, skia.Paint(AntiAlias=True, Color=col(C['name' if n['kind'] in ('park', 'island') else 'wet']))); cv.restore()
surface.makeImageSnapshot().save(a.out, skia.kPNG)
