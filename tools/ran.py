"""The route somebody really ran, from their Garmin, for the map of a finished run.

    GARMIN_TOKENS=<folder> python tools/ran.py            # every finished run that has none yet
    GARMIN_TOKENS=<folder> python tools/ran.py <entry-id> # one again

Writes public/geo/ran/<entry-id>.json, public/gpx/ran/<entry-id>.gpx and src/lib/ran.json.
These are public, so they hold a line and nothing else: no times, no activity id, and nothing
from before the first station or after the last, which could lead to somebody's home.
Needs the garminconnect package and a folder of saved tokens.
"""
import json, math, os, re, sys, urllib.request
from pathlib import Path
from xml.sax.saxutils import escape
ROOT = Path(__file__).resolve().parent.parent
LOG = 'https://raw.githubusercontent.com/HarryMayne/could-jog-it-photos/main/log.json'
NEAR = 300   # metres: a station's pin can be a street away from its door


def metres(a, b): return math.hypot((b[0] - a[0]) * 111195, (b[1] - a[1]) * 111195 * math.cos(math.radians((a[0] + b[0]) / 2)))
def length(l): return sum(metres(a, b) for a, b in zip(l, l[1:]))


def trim(line, first, last):
    """From where the run is closest to its first station to where it is closest to its last, whichever way it went. None if it misses one."""
    def visits(s):
        """The closest point of each separate time the line comes near."""
        out, best = [], None
        for i, p in enumerate(line):
            d = metres(p, s)
            if d <= NEAR: best = (d, i) if best is None or d < best[0] else best
            elif best: out.append(best[1]); best = None
        return out + ([best[1]] if best else [])
    a, b = visits(first), visits(last)
    if not a or not b: return None
    # The longest way from one to the other: a warm-up past the start does not count as starting twice.
    i, j = max(((i, j) for i in a for j in b), key=lambda q: abs(q[1] - q[0]))
    return line[i:j + 1] if i < j else line[j:i + 1][::-1]


def thin(line, tol=2.5):
    """Douglas-Peucker: the same line with fewer points."""
    keep, todo = {0, len(line) - 1}, [(0, len(line) - 1)]; k = math.cos(math.radians(line[0][0])); xy = [(o * 111195 * k, a * 111195) for a, o in line]
    while todo:
        a, b = todo.pop(); (ax, ay), (bx, by) = xy[a], xy[b]; dx, dy = bx - ax, by - ay; l2 = dx * dx + dy * dy; far, at = tol, None
        for i in range(a + 1, b):
            x, y = xy[i][0] - ax, xy[i][1] - ay; t = max(0, min(1, (x * dx + y * dy) / l2)) if l2 else 0; d = math.hypot(x - t * dx, y - t * dy)
            if d > far: far, at = d, i
        if at: keep.add(at); todo += [(a, at), (at, b)]
    return [line[i] for i in sorted(keep)]


def main():
    from garminconnect import Garmin
    net = json.loads((ROOT/'public/data/network.json').read_text()); runs = {r['id']: r for r in net['runs']}; st = {s['id']: s for s in net['stations']}
    log = json.load(urllib.request.urlopen(LOG, timeout=30)); index = ROOT/'src/lib/ran.json'; out = json.loads(index.read_text()) if index.exists() else {}
    want = [e for e in log['entries'] if e['runId'] in runs and (e['id'] in sys.argv[1:] if sys.argv[1:] else e['id'] not in out)]
    if not want: return print('Nothing to add.')
    g = Garmin(); g.login(os.environ['GARMIN_TOKENS'])
    for e in want:
        run = runs[e['runId']]; lo, hi = min(map(min, e['done'])), max(map(max, e['done'])); at = lambda i: (st[run['stations'][i]]['lat'], st[run['stations'][i]]['lon']); found = []
        for a in g.get_activities_by_date(e['date'], e['date']):
            if 'run' not in a['activityType']['typeKey']: continue
            gpx = g.download_activity(a['activityId'], dl_fmt=Garmin.ActivityDownloadFormat.GPX).decode()
            line = trim([(float(x), float(y)) for x, y in re.findall(r'<trkpt lat="([-\d.]+)" lon="([-\d.]+)"', gpx)], at(lo), at(hi))
            # The watch's own distance, less whatever was cut off: adding up GPS points comes out long.
            if line: whole = length([(float(x), float(y)) for x, y in re.findall(r'<trkpt lat="([-\d.]+)" lon="([-\d.]+)"', gpx)]); found.append((length(line), line, a['distance'] / 1000 * length(line) / whole))
        if not found: print(e['id'], 'no run on Garmin that day goes between its stations'); continue
        _, line, km = max(found, key=lambda f: f[0]); missed = [st[s]['name'] for s in run['stations'][lo:hi + 1] if min(metres(p, (st[s]['lat'], st[s]['lon'])) for p in line) > NEAR]
        line = [[round(a, 5), round(o, 5)] for a, o in thin(line)]; km = round(km, 1); name = f"{st[run['stations'][lo]]['name']} to {st[run['stations'][hi]]['name']}"
        for d in ('geo', 'gpx'): (ROOT/'public'/d/'ran').mkdir(exist_ok=True)
        (ROOT/f"public/geo/ran/{e['id']}.json").write_text(json.dumps({'km': km, 'line': line}, separators=(',', ':')))
        (ROOT/f"public/gpx/ran/{e['id']}.gpx").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="TFUltra" xmlns="http://www.topografix.com/GPX/1/1">\n<trk><name>' + escape(name) + '</name><type>running</type><trkseg>\n' + ''.join(f'<trkpt lat="{a}" lon="{o}"/>\n' for a, o in line) + '</trkseg></trk>\n</gpx>\n')
        out[e['id']] = {'km': km}; print(e['id'], f'{km} km, {len(line)} points', *(['not near', missed] if missed else []))
    index.write_text(json.dumps(dict(sorted(out.items())), indent=1) + '\n')


if __name__ == '__main__': main()
