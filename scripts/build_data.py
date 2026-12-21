#!/usr/bin/env python3
"""Build data/<region>/ from an OpenStreetMap extract.

  pip install osmium
  curl -LO https://download.geofabrik.de/asia/azerbaijan-latest.osm.pbf
  python scripts/build_data.py azerbaijan-latest.osm.pbf

Map data (c) OpenStreetMap contributors, ODbL 1.0.
Coordinates are stored as degrees * 1e5 minus OFF, one record per line.
"""
import collections, json, math, pathlib, re, sys
import osmium

ROOT = pathlib.Path(__file__).resolve().parent.parent
OFF = (4976000, 4029000)
RANK = {'motorway': 0, 'trunk': 0, 'motorway_link': 0, 'trunk_link': 0, 'primary': 1, 'primary_link': 1,
        'secondary': 2, 'secondary_link': 2, 'tertiary': 2, 'tertiary_link': 2, 'residential': 3, 'unclassified': 3,
        'living_street': 4, 'service': 5, 'track': 5, 'footway': 6, 'path': 6, 'pedestrian': 6, 'cycleway': 6, 'steps': 7}
CLOSED = {'no', 'private', 'military', 'customers', 'delivery', 'permit'}
OPEN = {'yes', 'designated', 'permissive', 'official'}
ONEWAY, BRIDGE, NO_FOOT, NO_BIKE, BIKE_PATH, BIKE_BOTH = 1, 2, 4, 8, 16, 32


def classify(t):
    """OSM tags -> (class, flags, reversed) or None when nobody may use the street."""
    c = RANK.get(t.get('highway'))
    if c is None or t.get('area') == 'yes' or t.get('indoor') == 'yes':
        return None
    if t.get('tunnel', 'no') not in ('no', 'building_passage'):
        return None
    if t.get('motorroad') == 'yes':
        c = 0
    if t.get('service') == 'parking_aisle':
        return None
    shut = t.get('access') in CLOSED
    foot, bike = t.get('foot'), t.get('bicycle')
    f = 0
    if foot in CLOSED or (shut and foot not in OPEN):
        f |= NO_FOOT
    if bike in CLOSED or bike == 'dismount' or (shut and bike not in OPEN):
        f |= NO_BIKE
    if f & NO_FOOT and f & NO_BIKE and c:
        return None
    if t.get('highway') == 'cycleway' or bike in OPEN:
        f |= BIKE_PATH
    ow = t.get('oneway')
    if ow in ('yes', '1', 'true', '-1') or t.get('junction') in ('roundabout', 'circular') or (c == 0 and ow != 'no'):
        f |= ONEWAY
        if t.get('oneway:bicycle') == 'no' or t.get('cycleway', '').startswith('opposite'):
            f |= BIKE_BOTH
    if t.get('bridge', 'no') != 'no':
        f |= BRIDGE
    return c, f, ow == '-1'


class Reader(osmium.SimpleHandler):
    def __init__(self, boxes):
        super().__init__()
        self.boxes = boxes
        self.out = {k: {'ways': [], 'areas': [], 'coast': [], 'places': []} for k in boxes}

    def hit(self, pts):
        x0, x1 = min(p[0] for p in pts), max(p[0] for p in pts)
        y0, y1 = min(p[1] for p in pts), max(p[1] for p in pts)
        return [k for k, b in self.boxes.items() if x1 >= b[0] - .06 and x0 <= b[2] + .06 and y1 >= b[1] - .05 and y0 <= b[3] + .05]

    def node(self, n):
        t = n.tags
        metro = t.get('station') == 'subway' or (t.get('railway') == 'station' and t.get('subway') == 'yes')
        name = t.get('name:az') or t.get('name')
        if not name or re.fullmatch(r'Y\d+', name) or not (metro or t.get('place') in ('suburb', 'quarter', 'neighbourhood')):
            return
        for k in self.hit([(n.location.lon, n.location.lat)]):
            self.out[k]['places'].append([name, round(n.location.lon, 6), round(n.location.lat, 6), 'm' if metro else 'p'])

    def way(self, w):
        t = dict(w.tags)
        kind = classify(t)
        coast = t.get('natural') == 'coastline'
        if not kind and not coast:
            return
        pts = [(n.lon, n.lat) for n in w.nodes if n.location.valid()]
        if len(pts) < 2:
            return
        for k in self.hit(pts):
            if coast:
                self.out[k]['coast'].append(pts)
            else:
                self.out[k]['ways'].append((kind[0], kind[1], pts[::-1] if kind[2] else pts))

    def area(self, a):
        t = a.tags
        if t.get('natural') == 'water':
            c = 'w'
        elif t.get('leisure') in ('park', 'garden') or t.get('landuse') in ('grass', 'forest', 'recreation_ground', 'cemetery'):
            c = 'g'
        else:
            return
        for ring in a.outer_rings():
            pts = [(n.lon, n.lat) for n in ring if n.location.valid()]
            if len(pts) > 3:
                for k in self.hit(pts):
                    self.out[k]['areas'].append((c, pts))


def simplify(p, kx, ky, tol=2.5):
    if len(p) < 3:
        return p
    ax, ay = p[0][0] * kx, p[0][1] * ky
    dx, dy = p[-1][0] * kx - ax, p[-1][1] * ky - ay
    L = math.hypot(dx, dy)
    m = k = 0
    for i in range(1, len(p) - 1):
        x, y = p[i][0] * kx - ax, p[i][1] * ky - ay
        e = abs(dx * y - dy * x) / L if L > 1 else math.hypot(x, y)
        if e > m:
            m, k = e, i
    return [p[0], p[-1]] if m < tol else simplify(p[:k + 1], kx, ky, tol)[:-1] + simplify(p[k:], kx, ky, tol)


def graph(ways, box):
    q = lambda p: (round(p[0] * 1e6), round(p[1] * 1e6))
    lines = []
    for c, f, p in ways:
        p = [q(x) for x in p]
        p = [x for i, x in enumerate(p) if not i or x != p[i - 1]]
        run = []
        for x in p + [None]:
            if x and box[0] * 1e6 <= x[0] <= box[2] * 1e6 and box[1] * 1e6 <= x[1] <= box[3] * 1e6:
                run.append(x)
            else:
                if len(run) > 1:
                    lines.append((c, f, run))
                run = []
    use = collections.Counter()
    for _, _, p in lines:
        for i, x in enumerate(p):
            use[x] += 1 if 0 < i < len(p) - 1 else 2
    ky = .11095
    kx = .11132 * math.cos(math.radians((box[1] + box[3]) / 2))
    ids, edges = {}, []
    for c, f, p in lines:
        s = 0
        for i in range(1, len(p)):
            if use[p[i]] > 1:
                a, b = ids.setdefault(p[s], len(ids)), ids.setdefault(p[i], len(ids))
                edges.append((c, f, a, b, simplify(p[s:i + 1], kx, ky)[1:-1]))
                s = i
    root = list(range(len(ids)))

    def find(a):
        while root[a] != a:
            root[a] = root[root[a]]
            a = root[a]
        return a
    for e in edges:
        root[find(e[2])] = find(e[3])
    big = collections.Counter(find(i) for i in range(len(ids))).most_common(1)[0][0]
    pts, new, rows = list(ids), {}, []
    r5 = lambda p: [round(p[0] / 10) - OFF[0], round(p[1] / 10) - OFF[1]]
    for c, f, a, b, g in edges:
        if find(a) == big:
            rows.append([c, f, new.setdefault(a, len(new)), new.setdefault(b, len(new))] + [v for p in g for v in r5(p)])
    return [r5(pts[o]) for o in new], rows


def clip(ring, box):
    for ax, lim, s in ((0, box[0], 1), (0, box[2], -1), (1, box[1], 1), (1, box[3], -1)):
        out = []
        for i in range(len(ring)):
            a, b = ring[i - 1], ring[i]
            ia, ib = (a[ax] - lim) * s >= 0, (b[ax] - lim) * s >= 0
            if ia != ib:
                t = (lim - a[ax]) / (b[ax] - a[ax])
                out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
            if ib:
                out.append(b)
        ring = out
        if not ring:
            break
    return ring


def area2(r):
    return sum(r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1] for i in range(len(r)))


def sea(coast, box):
    """Coastline ways keep the water on their right. Returns (water rings, island rings)."""
    head = {p[0]: list(p) for p in coast}
    chains = []
    while head:
        _, c = head.popitem()
        while c[-1] in head and c[-1] != c[0]:
            c += head.pop(c[-1])[1:]
        chains.append(c)
    merged = True
    while merged:
        merged = False
        for a in chains:
            for b in chains:
                if a is not b and a[-1] == b[0]:
                    a += b[1:]
                    chains.remove(b)
                    merged = True
                    break
            if merged:
                break
    W, S, E, N = box
    inside = lambda p: W <= p[0] <= E and S <= p[1] <= N

    def cross(a, b):  # point on the box edge between an inside and an outside point
        lo, hi = (a, b) if inside(a) else (b, a)
        for _ in range(40):
            m = ((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2)
            lo, hi = (m, hi) if inside(m) else (lo, m)
        return lo
    water, land, runs = [], [], []
    for c in chains:
        if c[0] == c[-1] and all(map(inside, c)):
            (water if area2(c) < 0 else land).append(c)
            continue
        if c[0] == c[-1]:
            k = next(i for i, p in enumerate(c) if not inside(p))
            c = c[k:] + c[1:k + 1]
        run = []
        for i, p in enumerate(c):
            if inside(p):
                if i and not run and not inside(c[i - 1]):
                    run = [cross(c[i - 1], p)]
                run.append(p)
            elif run:
                runs.append(run + [cross(c[i - 1], p)])
                run = []
        if run:
            runs.append(run)

    def pos(p):  # clockwise position on the box edge, starting at the north-west corner
        w, h = E - W, N - S
        d = {'n': abs(p[1] - N), 'e': abs(p[0] - E), 's': abs(p[1] - S), 'w': abs(p[0] - W)}
        k = min(d, key=d.get)
        return {'n': p[0] - W, 'e': w + N - p[1], 's': w + h + E - p[0], 'w': 2 * w + h + p[1] - S}[k]
    total = 2 * (E - W + N - S)
    corners = sorted((pos(p), p) for p in ((W, N), (E, N), (E, S), (W, S)))
    while runs:
        ring = runs.pop()
        first = pos(ring[0])
        while True:
            here = pos(ring[-1])
            gap = lambda q: (q - here) % total
            nxt = min(runs, key=lambda r: gap(pos(r[0])), default=None)
            close = nxt is None or gap(first) <= gap(pos(nxt[0]))
            goal = gap(first if close else pos(nxt[0]))
            ring += [p for _, p in sorted((gap(q), p) for q, p in corners if gap(q) < goal)]
            if close:
                break
            runs.remove(nxt)
            ring += nxt
        water.append(ring)
    return water, land


def dump(path, rows):
    path.write_text('[\n' + ',\n'.join(json.dumps(r, separators=(',', ':'), ensure_ascii=False) for r in rows) + '\n]\n', encoding='utf-8')


def build(src):
    regions = json.loads((ROOT / 'regions.json').read_text(encoding='utf-8'))
    reader = Reader({r['id']: r['box'] for r in regions})
    reader.apply_file(str(src), locations=True)
    for r in regions:
        got, b = reader.out[r['id']], r['box']
        nodes, edges = graph(got['ways'], b)
        if len(nodes) < 500:
            sys.exit(f"{r['id']}: only {len(nodes)} junctions found, data left unchanged")
        wide = (b[0] - .05, b[1] - .04, b[2] + .05, b[3] + .04)
        rows = []

        def add(k, ring, step):
            o = []
            for p in clip(ring, wide):
                if not o or abs(p[0] - o[-1][0]) + abs(p[1] - o[-1][1]) > step:
                    o.append(p)
            if len(o) > 2:
                rows.append([k] + [round(v * 1e5) - OFF[i] for p in o for i, v in enumerate(p)])
        water, land = sea(got['coast'], wide)
        for w in water:
            add('w', w, .0002)
        for w in land:
            add('l', w, .0001)
        for k, ring in got['areas']:
            if abs(area2(ring)) / 2 > (3e-7 if k == 'w' else 9e-7):
                add(k, ring, .0001)
        places, seen = [], set()
        for p in sorted(got['places'], key=lambda p: p[3]):
            if p[0] not in seen and b[0] <= p[1] <= b[2] and b[1] <= p[2] <= b[3]:
                seen.add(p[0])
                places.append(p)
        d = ROOT / 'data' / r['id']
        d.mkdir(parents=True, exist_ok=True)
        dump(d / 'nodes.json', nodes)
        dump(d / 'edges.json', edges)
        dump(d / 'base.json', rows)
        dump(d / 'metro.json', places)
        (d / 'start.json').unlink(missing_ok=True)
        print(f"{r['id']}: {len(nodes)} junctions, {len(edges)} streets, {len(rows)} areas, {len(places)} places")
    (ROOT / 'data' / 'index.json').write_text(json.dumps([r['id'] for r in regions]) + '\n')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    build(sys.argv[1])
