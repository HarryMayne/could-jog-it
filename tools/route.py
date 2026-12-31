#!/usr/bin/env python3
"""Turn routes/<run-id>.json into a GPX and a map line, and check it.

    uv run --with requests --with pillow --with certifi python tools/route.py build <run-id>
    uv run ... python tools/route.py preview <run-id> OUT.png [--km 2-5] [--zoom 16]
    uv run ... python tools/route.py tidy [--write]   # cut little out-and-back stubs, after build and patch
    uv run ... python tools/route.py index            # rebuild public/data/routes.json
    uv run ... python tools/route.py patch <run-id>... --osm FILE.osm.pbf   # mend the built line, no server: see route_local.py

Spec: {"title","blurb","highlights":[],"warnings":[],
       "points":[["s","waterloo"], ["v",51.5,-0.1,"Gabriel's Wharf"], ["s","bank",51.5134,-0.089]]}
"s" is a station (optional lat,lon overrides the pin, e.g. an entrance on the street); "v" is a via point.
Station points must be exactly run.stations in order (or exactly reversed).
Optional "profile" (default hiking-mountain), and "local", the mends made by patch. Run patch again after a build.
"""
import argparse, io, json, math, sys, time
from pathlib import Path
from xml.sax.saxutils import escape
import requests
ROOT = Path(__file__).resolve().parent.parent
NET = json.loads((ROOT/'public/data/network.json').read_text())
ST = {s['id']: s for s in NET['stations']}; RUN = {r['id']: r for r in NET['runs']}
UA = {'User-Agent': 'tube-run-planner/1.0'}
MAIN = {'trunk','primary','secondary'}
def m(a, b):
    p = math.pi/180
    x = math.sin((b[0]-a[0])*p/2)**2 + math.cos(a[0]*p)*math.cos(b[0]*p)*math.sin((b[1]-a[1])*p/2)**2
    return 12742000*math.asin(math.sqrt(x))
def brouter(pts, profile):
    q = '|'.join(f'{b:.6f},{a:.6f}' for a, b in pts)
    for i in range(6):
        r = requests.get('https://brouter.de/brouter', params=dict(lonlats=q, profile=profile, alternativeidx=0, format='geojson'), headers=UA, timeout=120)
        if r.ok and r.text.startswith('{'): time.sleep(1); return r.json()['features'][0]
        if r.status_code not in (429, 500, 502, 503, 504): break
        time.sleep(5*(i+1))
    sys.exit(f'BRouter {r.status_code}: {r.text[:300]}')
def load(rid):
    spec = json.loads((ROOT/f'routes/{rid}.json').read_text()); run = RUN[rid]
    ids = [p[1] for p in spec['points'] if p[0] == 's']
    if ids not in (run['stations'], run['stations'][::-1]):
        sys.exit(f'{rid}: stations are not the run, in order.\n want {run["stations"]}\n got  {ids}')
    pts = []
    for p in spec['points']:
        if p[0] == 's':
            s = ST[p[1]]; pts.append((p[2], p[3]) if len(p) > 2 else (s['lat'], s['lon']))
        else: pts.append((p[1], p[2]))
    return spec, run, pts
def build(rid):
    spec, run, pts = load(rid); prof = spec.get('profile', 'hiking-mountain')
    line, asc, main, tot = [], 0, 0, 0
    i = 0
    while i < len(pts)-1:                      # chunks: long runs exceed one request
        f = brouter(pts[i:i+13], prof); i += 12
        c = f['geometry']['coordinates']; line += c if not line else c[1:]
        asc += int(f['properties']['filtered ascend'])
        rows = f['properties']['messages']; h = rows[0]; wt, d = h.index('WayTags'), h.index('Distance')
        for r in rows[1:]:
            tags = dict(t.split('=', 1) for t in r[wt].split() if '=' in t); tot += int(r[d])
            if tags.get('highway') in MAIN: main += int(r[d])
    finish(rid, spec, run, pts, line, asc)
    print(f'  {100*main/max(tot,1):.0f}% beside main roads')
    if spec.get('local'): print('  NOW run patch: this spec has local mends')
def finish(rid, spec, run, pts, line, asc):
    """Check a line of [lon, lat, height] and write its GPX and map line."""
    ll = [(c[1], c[0]) for c in line]
    cum = [0]
    for a, b in zip(ll, ll[1:]): cum.append(cum[-1]+m(a, b))
    km = cum[-1]/1000
    print(f'{rid}: {km:.1f} km, {asc} m up, straight line {run["straightKm"]} km, ratio {km/run["straightKm"]:.2f}')
    # pins far from the line, spurs (out and back over the same ground), U-turns
    for p, q in zip(spec['points'], pts):
        d = min(m(q, x) for x in ll)
        if d > 60: print(f'  CHECK {p[1] if p[0]=="s" else p[3:]} pin is {d:.0f} m off the line')
        if p[0] == 's':
            off = m(q, (ST[p[1]]['lat'], ST[p[1]]['lon']))
            if off > 300: print(f'  CHECK {p[1]} override is {off:.0f} m from the station')
    last = -1e9
    for k in range(1, len(ll)-1):
        a = k
        while a > 0 and cum[k]-cum[a] < 40: a -= 1
        b = k
        while b < len(ll)-1 and cum[b]-cum[k] < 40: b += 1
        if cum[k]-cum[a] >= 25 and cum[b]-cum[k] >= 25 and m(ll[a], ll[b]) < 12 and cum[k]-last > 80:
            last = cum[k]; print(f'  CHECK turn-back at km {cum[k]/1000:.2f} ({ll[k][0]:.5f},{ll[k][1]:.5f})')
    name = f"{ST[run['from']]['name']} to {ST[run['to']]['name']}" if spec['points'][0][1] == run['from'] else f"{ST[run['to']]['name']} to {ST[run['from']]['name']}"
    g = ['<?xml version="1.0" encoding="UTF-8"?>', '<gpx version="1.1" creator="tube-run-planner" xmlns="http://www.topografix.com/GPX/1/1">', f'<metadata><name>{escape(name)}</name></metadata>']
    for p, q in zip(spec['points'], pts):
        if p[0] == 's': g.append(f'<wpt lat="{q[0]:.6f}" lon="{q[1]:.6f}"><name>{escape(ST[p[1]]["name"])}</name></wpt>')
    g.append(f'<trk><name>{escape(name)}</name><type>running</type><trkseg>')
    for c in line: g.append(f'<trkpt lat="{c[1]:.6f}" lon="{c[0]:.6f}">' + (f'<ele>{c[2]:.1f}</ele>' if len(c) > 2 else '') + '</trkpt>')
    g.append('</trkseg></trk></gpx>')
    (ROOT/f'public/gpx/{rid}.gpx').write_text('\n'.join(g))
    (ROOT/f'public/geo/{rid}.json').write_text(json.dumps({'km': round(km, 1), 'ascent': asc, 'line': [[round(a, 5), round(b, 5)] for a, b in ll]}, separators=(',', ':')))
def patch(a):
    import re, route_local as rl
    walker = rl.Walker(a.osm)
    for rid in a.run:
        spec, run, pts = load(rid); geo = json.loads((ROOT/f'public/geo/{rid}.json').read_text())
        line = [(float(x), float(y), float(h or 0)) for x, y, h in re.findall(r'<trkpt lat="([^"]+)" lon="([^"]+)">(?:<ele>([^<]+)</ele>)?', (ROOT/f'public/gpx/{rid}.gpx').read_text())]
        was = rl.climb(line)
        for fix in sorted(spec.get('local', []), key=lambda f: -f['km'][1]): line = rl.mend(walker, line, fix)
        finish(rid, spec, run, pts, [(o, l, h) for l, o, h in line], geo['ascent']+round(rl.climb(line)-was))
def trim(line, stations, most=50, door=260):
    """Cut the stubs a pin just off the line leaves: out along a path and straight back. Not the ones near a station: its door can be 200 m from its pin."""
    line, cut, i = list(line), [], 1
    while i < len(line)-1:
        k, out = 0, 0
        while i-k-1 >= 0 and i+k+1 < len(line) and m(line[i-k-1][:2], line[i+k+1][:2]) < 4 and out+m(line[i-k][:2], line[i-k-1][:2]) <= most: out += m(line[i-k][:2], line[i-k-1][:2]); k += 1
        if k and 6 < out and i-k > 0 and i+k < len(line)-1 and min(m(line[i][:2], s) for s in stations) > door:
            cut.append((round(out), line[i][:2])); del line[i-k+1:i+k+1]; i = max(1, i-k)
        else: i += 1
    return line, cut
def tidy(a):
    import re, route_local as rl
    for rid in a.run or sorted(RUN):
        spec, run, pts = load(rid); geo = json.loads((ROOT/f'public/geo/{rid}.json').read_text())
        line = [(float(x), float(y), float(h or 0)) for x, y, h in re.findall(r'<trkpt lat="([^"]+)" lon="([^"]+)">(?:<ele>([^<]+)</ele>)?', (ROOT/f'public/gpx/{rid}.gpx').read_text())]
        new, cut = trim(line, [(ST[s]['lat'], ST[s]['lon']) for s in run['stations']])
        if not cut: continue
        print(rid, 'cut', ', '.join(f'{d} m at {q[0]:.5f},{q[1]:.5f}' for d, q in cut))
        if a.write: finish(rid, spec, run, pts, [(o, l, h) for l, o, h in new], geo['ascent']+round(rl.climb(new)-rl.climb(line)))
def index():
    out = {}
    for f in sorted((ROOT/'routes').glob('*.json')):
        g = ROOT/f'public/geo/{f.stem}.json'
        if not g.exists(): print('not built:', f.stem); continue
        s, d = json.loads(f.read_text()), json.loads(g.read_text())
        out[f.stem] = dict(km=d['km'], ascent=d['ascent'], title=s['title'], blurb=s['blurb'], highlights=s.get('highlights', []), warnings=[w for w in s.get('warnings', []) if not w.startswith('Draft route')])
    (ROOT/'public/data/routes.json').write_text(json.dumps(out, ensure_ascii=False, indent=1)); print(len(out), 'of', len(RUN), 'routes; missing', [r for r in RUN if r not in out])
def preview(a):
    from PIL import Image, ImageDraw
    spec, run, pts = load(a.run); ll = json.loads((ROOT/f'public/geo/{a.run}.json').read_text())['line']
    cum = [0]
    for p, q in zip(ll, ll[1:]): cum.append(cum[-1]+m(p, q)/1000)
    lo, hi = map(float, a.km.split('-')) if a.km else (0, cum[-1]); sel = [p for p, c in zip(ll, cum) if lo <= c <= hi]
    def px(p, z):
        n = 256*2**z; r = math.radians(p[0]); return ((p[1]+180)/360*n, (1-math.asinh(math.tan(r))/math.pi)/2*n)
    z = a.zoom or 17
    while True:
        P = [px(p, z) for p in sel]; x0, x1 = min(p[0] for p in P)-80, max(p[0] for p in P)+80; y0, y1 = min(p[1] for p in P)-80, max(p[1] for p in P)+80
        if a.zoom or (x1-x0 <= 1500 and y1-y0 <= 1500): break
        z -= 1
    if (x1-x0)*(y1-y0) > 9e6: sys.exit('too big: use --km or a lower --zoom')
    im = Image.new('RGB', (int(x1-x0), int(y1-y0)))
    cache = Path('/tmp/tube-tiles'); cache.mkdir(exist_ok=True)
    for tx in range(int(x0//256), int(x1//256)+1):
        for ty in range(int(y0//256), int(y1//256)+1):
            c = cache/f'{z}-{tx}-{ty}.png'
            if not c.exists():
                r = requests.get(f'https://tile.openstreetmap.org/{z}/{tx}/{ty}.png', headers=UA, timeout=30); r.raise_for_status(); c.write_bytes(r.content)
            im.paste(Image.open(c).convert('RGB'), (int(tx*256-x0), int(ty*256-y0)))
    d = ImageDraw.Draw(im); L = [(x-x0, y-y0) for x, y in (px(p, z) for p in ll)]
    d.line(L, fill=(220, 0, 90), width=4)
    nk = 1
    for p, c in zip(L, cum):
        if c >= nk: d.ellipse([p[0]-9, p[1]-9, p[0]+9, p[1]+9], fill='white', outline='black'); d.text((p[0]-5, p[1]-6), str(nk), fill='black'); nk += 1
    for s, q in zip(spec['points'], pts):
        x, y = px(q, z); x -= x0; y -= y0; col = (0, 60, 200) if s[0] == 's' else (255, 150, 0)
        d.ellipse([x-6, y-6, x+6, y+6], fill=col, outline='white')
        if s[0] == 's': d.text((x+9, y-6), ST[s[1]]['name'], fill=(0, 30, 120), stroke_width=2, stroke_fill='white')
    im.save(a.out); print(a.out, im.size, 'zoom', z)
if __name__ == '__main__':
    ap = argparse.ArgumentParser(); s = ap.add_subparsers(dest='c', required=True)
    b = s.add_parser('build'); b.add_argument('run'); s.add_parser('index')
    t = s.add_parser('tidy'); t.add_argument('run', nargs='*'); t.add_argument('--write', action='store_true')
    l = s.add_parser('patch'); l.add_argument('run', nargs='+'); l.add_argument('--osm', required=True)
    p = s.add_parser('preview'); p.add_argument('run'); p.add_argument('out'); p.add_argument('--km'); p.add_argument('--zoom', type=int)
    a = ap.parse_args(); patch(a) if a.c == 'patch' else tidy(a) if a.c == 'tidy' else build(a.run) if a.c == 'build' else index() if a.c == 'index' else preview(a)
