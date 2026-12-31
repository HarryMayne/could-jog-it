"""Mend stretches of a built route without a routing server: a small walking router over an OpenStreetMap file.

    tools/route.sh patch <run-id> [<run-id> ...] --osm <greater-london-latest.osm.pbf>

Each spec can hold "local", a list of mends made to the built line, last first:
  {"why": "...", "km": [4.2, 4.5], "from": [lat, lon], "to": [lat, lon], "via": [[lat, lon], ...]}
"from" and "to" are places on the line; "km" says where on the line as
built, before any mend, for a line that passes twice. "from" can be "start"
and "to" can be "end": the line then begins or finishes at the place itself, given as "at": [lat, lon];
with "trim" the line already passes that place and is only cut short.
The rest of the line is untouched. Heights on a mended stretch run evenly between its two ends.
Only covers the file given. The first use reads the whole file, about a minute, and keeps a copy beside it.
"""
import heapq, math, pickle, sys, time
from collections import defaultdict
from pathlib import Path

KX, KY = 111320*math.cos(math.radians(51.5)), 111250
NO = {'private', 'no', 'customers', 'permit', 'residents', 'delivery', 'military', 'employees', 'staff', 'restricted', 'agricultural', 'forestry', 'key'}
YES = {'yes', 'designated', 'permissive', 'public', 'destination', 'official', 'use_sidepath'}
WAYS = {'trunk': 3, 'primary': 2.6, 'secondary': 2, 'tertiary': 1.5, 'unclassified': 1.25, 'residential': 1.15, 'living_street': 1.1, 'road': 1.4,
        'service': 1.4, 'track': 1.05, 'pedestrian': 1, 'footway': 1, 'path': 1, 'bridleway': 1.05, 'cycleway': 1.1, 'steps': 1.7}
TICKETS = {'turnstile', 'ticket_barrier', 'full-height_turnstile'}
def barred(t): return t['foot'] not in YES if 'foot' in t else t.get('access') in NO
def way_cost(t):
    """How much longer a metre feels, or None where nobody may or should run."""
    h = t.get('highway', '').removesuffix('_link')
    if h not in WAYS or barred(t) or t.get('area') == 'yes' and h not in ('pedestrian', 'footway'): return None
    if t.get('indoor') not in (None, 'no') or 'conveying' in t or t.get('toll') == 'yes' or t.get('closed') == 'yes' or 'foot:conditional' in t or 'construction' in t: return None
    if t.get('railway') or t.get('public_transport') == 'platform' or t.get('tunnel') == 'yes' and t.get('covered') == 'yes' and h == 'corridor': return None
    c = WAYS[h]
    if h in ('trunk', 'primary', 'secondary') and t.get('sidewalk') in ('no', 'none'): return None
    if h == 'service' and t.get('service') in ('driveway', 'parking_aisle', 'drive-through'): c = 2.5
    if t.get('footway') in ('sidewalk', 'traffic_island'): c = 1.3
    if 'opening_hours' in t: c *= 4
    return c
def node_shut(t):
    if t.get('barrier') in TICKETS or t.get('amenity') == 'ticket_validator' or t.get('railway') in ('subway_entrance', 'train_station_entrance'): return True
    if 'foot:conditional' in t or 'opening_hours' in t and 'barrier' in t: return True
    return barred(t) or t.get('locked') == 'yes' and t.get('foot') not in YES
def load(pbf):
    keep = Path(str(pbf)+'.walk.pickle')
    if keep.exists() and keep.stat().st_mtime > Path(__file__).stat().st_mtime: return pickle.loads(keep.read_bytes())
    import osmium
    t0, ways, shut = time.time(), [], set()
    class Read(osmium.SimpleHandler):
        def node(self, n):
            if len(n.tags) and node_shut({k.k: k.v for k in n.tags}): shut.add(n.id)
        def way(self, w):
            if 'highway' not in w.tags: return
            t = {k.k: k.v for k in w.tags}; c = way_cost(t)
            if c is None: return
            p = [(n.ref, n.lat, n.lon) for n in w.nodes if n.location.valid()]
            if len(p) > 1: ways.append((w.id, c, t.get('name') or t['highway'], p))
    Read().apply_file(str(pbf), locations=True, idx='flex_mem')
    keep.write_bytes(pickle.dumps((ways, shut), 5)); print(f'read {len(ways)} ways in {time.time()-t0:.0f} s', file=sys.stderr)
    return ways, shut
class Walker:
    def __init__(self, pbf):
        ways, self.shut = load(pbf); self.at, self.next, self.cells = {}, defaultdict(list), defaultdict(list)
        for w, c, name, p in ways:
            for (a, la, lo), (b, lb, lc) in zip(p, p[1:]):
                A, B = (lo*KX, la*KY), (lc*KX, lb*KY); d = math.dist(A, B); self.at[a], self.at[b] = A, B
                self.next[a].append((b, d, c, name)); self.next[b].append((a, d, c, name))
                for x in range(int(min(A[0], B[0])//60), int(max(A[0], B[0])//60)+1):
                    for y in range(int(min(A[1], B[1])//60), int(max(A[1], B[1])//60)+1): self.cells[x, y].append((a, b, d, c, name))
    def snap(self, p):
        """The nearest open way: (distance, place on it, piece of way)."""
        best = None; q = (p[1]*KX, p[0]*KY); x, y = int(q[0]//60), int(q[1]//60)
        for i in (x-1, x, x+1):
            for j in (y-1, y, y+1):
                for s in self.cells.get((i, j), ()):
                    a, b = self.at[s[0]], self.at[s[1]]; v = (b[0]-a[0], b[1]-a[1]); l = v[0]**2+v[1]**2
                    u = 0 if not l else max(0, min(1, ((q[0]-a[0])*v[0]+(q[1]-a[1])*v[1])/l)); z = (a[0]+u*v[0], a[1]+u*v[1]); d = math.dist(q, z)
                    if best is None or d < best[0]: best = (d, z, s, u)
        if best is None or best[0] > 40: sys.exit(f'no open way within 40 m of {p}')
        return best
    def leg(self, p, q):
        """Least-cost walk between two places, as [(lat, lon)], with the names passed."""
        (d0, zp, sp, up), (d1, zq, sq, uq) = self.snap(p), self.snap(q); goal = {}
        for n, f in ((sq[0], uq), (sq[1], 1-uq)): goal[n] = min(goal.get(n, 1e9), f*sq[2]*sq[3])
        heap, cost, back = [], {}, {}
        for n, f in ((sp[0], up), (sp[1], 1-up)):
            c = f*sp[2]*sp[3]
            if c < cost.get(n, 1e18): cost[n] = c; back[n] = (None, sp[4], f*sp[2]); heapq.heappush(heap, (c, n))
        end, total = None, 1e18
        if set(sp[:2]) == set(sq[:2]): total = abs(up-(uq if sp[0] == sq[0] else 1-uq))*sp[2]*sp[3]
        while heap:
            c, n = heapq.heappop(heap)
            if c > cost[n]: continue
            if c >= total: break
            if n in goal and c+goal[n] < total: total, end = c+goal[n], n
            if n in self.shut: continue
            for b, d, k, name in self.next[n]:
                if c+d*k < cost.get(b, 1e18): cost[b] = c+d*k; back[b] = (n, name, d); heapq.heappush(heap, (cost[b], b))
        if total == 1e18: sys.exit(f'no open way on foot from {p} to {q}')
        mid, names = [], []
        while end is not None: mid.append(self.at[end]); end, name, d = back[end]; names.append((name, d))
        line = [zp]+mid[::-1]+[zq]
        return [(y/KY, x/KX) for x, y in line], names[::-1]
    def walk(self, places):
        line, names = [], []
        for p, q in zip(places, places[1:]): l, n = self.leg(p, q); line += l if not line else l[1:]; names += n
        out = []
        for n, d in names:
            if out and out[-1][0] == n: out[-1][1] += d
            else: out.append([n, d])
        return line, ', '.join(f'{n} {d:.0f} m' for n, d in out if d >= 15)
def dist(a, b): return math.hypot((a[0]-b[0])*KY, (a[1]-b[1])*KX)
def length(l): return sum(dist(a, b) for a, b in zip(l, l[1:]))
def place(line, p, km):
    """Where on the line a place is: (index of the point before, the place itself). Of several passes, the one nearest km."""
    run, near = 0, []
    for i, (a, b) in enumerate(zip(line, line[1:])):
        v = ((b[1]-a[1])*KX, (b[0]-a[0])*KY); l = v[0]**2+v[1]**2; q = ((p[1]-a[1])*KX, (p[0]-a[0])*KY)
        u = 0 if not l else max(0, min(1, (q[0]*v[0]+q[1]*v[1])/l)); z = tuple(a[k]+u*(b[k]-a[k]) for k in range(3))
        near.append((dist(p, z), abs((run+u*math.sqrt(l))/1000-km), i, z)); run += math.sqrt(l)
    d = min(n[0] for n in near if n[1] < 1)
    if d > 8: sys.exit(f'{p} is {d:.0f} m off the line near km {km}')
    return min((n for n in near if n[0] < d+3 and n[1] < 1), key=lambda n: n[1])[2:]
def climb(line, step=10):
    up, low, top = 0, line[0][2], line[0][2]
    for *_, h in line:
        if h > top: top = h
        elif top-h > step: up += max(0, top-low) if top-low > step else 0; low = top = h
        if h < low: low = top = h
    return up+(top-low if top-low > step else 0)
def mend(walker, line, fix):
    """One mend. line is [(lat, lon, height)]."""
    a, b = fix['km']
    i, A = (None, (*fix['at'], line[0][2])) if fix['from'] == 'start' else place(line, fix['from'], a)
    j, B = (None, (*fix['at'], line[-1][2])) if fix['to'] == 'end' else place(line, fix['to'], b)
    if i is not None and j is not None and (j, ) < (i, ): sys.exit(f'{fix["why"]}: the end comes before the beginning')
    if dist(A, B) < 2 and not fix.get('via'): new, names = [], 'cut'
    elif fix.get('trim'):                      # the line already passes "at": just stop or begin there
        k, Z = place(line, fix['at'], fix['km'][1 if fix['from'] == 'start' else 0])
        return [Z]+line[k+1:] if fix['from'] == 'start' else line[:k+1]+[Z]
    else: new, names = walker.walk([A[:2], *map(tuple, fix.get('via', [])), B[:2]])
    if new and max(dist(new[0], A), dist(new[-1], B)) > 12: print(f'  CHECK join is {max(dist(new[0], A), dist(new[-1], B)):.0f} m off an open way: {fix["why"]}')
    pts = [A[:2]]*(i is not None)+new+[B[:2]]*(j is not None); full, run, mid = length(pts) or 1, 0, []
    for k, p in enumerate(pts):
        if k: run += dist(pts[k-1], p)
        if not mid or dist(mid[-1], p) > .5: mid.append((*p, A[2]+(B[2]-A[2])*run/full))
    out = (line[:i+1] if i is not None else [])+mid+(line[j+1:] if j is not None else [])
    print(f'  {fix["why"]}: now {length(pts):.0f} m by {names}')
    return [p for k, p in enumerate(out) if not k or dist(out[k-1], p) > .2]
