#!/usr/bin/env python3
"""Turn Overture Maps extracts into the 256 m tiles the game streams.

usage: build_map.py <berlin|chennai> <dir with *.jsonl extracts> <output dir> [height-raster ...]

Units in the output are decimetres. x points east, z points south, tiles are
relative to their own north-west corner. See README.md for the data sources.
"""
import sys, os, json, math, random, collections
from multiprocessing import Pool
import numpy as np, shapely
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon, box, MultiPolygon
from shapely.ops import unary_union, substring

CITY, SRC, OUT = sys.argv[1:4]
IN = CITY == 'chennai'
T = 256
CFG = {
    'chennai': dict(o=(80.25, 13.05), bb=(80.206, 13.009, 80.2925, 13.0915)),
    'berlin': dict(o=(13.319, 52.4600), bb=(13.301, 52.447, 13.341, 52.4715)),
}[CITY]
LON0, LAT0 = CFG['o']
KX, KZ = math.cos(math.radians(LAT0)) * 111319.5, 111250.0
proj = lambda lon, lat: ((lon - LON0) * KX, -(lat - LAT0) * KZ)

def geom(w):
    g = shapely.from_wkt(w)
    return shapely.transform(g, lambda a: np.column_stack([(a[:, 0] - LON0) * KX, -(a[:, 1] - LAT0) * KZ]))

def load(t):
    p = f'{SRC}/{CITY}_{t}.jsonl'
    if not os.path.exists(p): return []
    r = []
    for l in open(p):
        q = json.loads(l); g = geom(q['geometry'])
        if not g.is_valid: g = g.buffer(0)
        if g.is_empty: continue
        q['g'] = g; q['n'] = (q.get('names') or {}).get('primary') or ''
        c = (q.get('names') or {}).get('common') or []
        q['en'] = (dict(c) if isinstance(c, list) else c).get('en', '')
        r.append(q)
    return r

X0, Z1 = proj(CFG['bb'][0], CFG['bb'][1]); X1, Z0 = proj(CFG['bb'][2], CFG['bb'][3])
I0, I1, J0, J1 = math.floor(X0 / T), math.floor(X1 / T), math.floor(Z0 / T), math.floor(Z1 / T)
WORLD = box(I0 * T, J0 * T, (I1 + 1) * T, (J1 + 1) * T)
polys = lambda g: [] if g.is_empty else [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon'] if g.geom_type != 'GeometryCollection' else [p for q in g.geoms for p in polys(q)]
lines = lambda g: [] if g.is_empty else [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'LineString']

# ---------------------------------------------------------------- roads
W = dict(motorway=11, trunk=15, primary=14, secondary=11, tertiary=8.5, unclassified=6.5, residential=6, living_street=4.6, unknown=4.6, service=4, pedestrian=6, track=3) if IN else \
    dict(motorway=11, trunk=14, primary=13, secondary=13, tertiary=10, unclassified=9, residential=9.6, living_street=7, unknown=4, service=4, pedestrian=7, track=3)
W1 = dict(motorway=8, trunk=9.5, primary=9, secondary=8, tertiary=6.5) if IN else dict(motorway=8, primary=9.5, secondary=8, tertiary=7.5, residential=8)
SW = dict(trunk=2.2, primary=2.4, secondary=2.2, tertiary=1.6, pedestrian=0) if IN else dict(primary=4, secondary=4.6, tertiary=3.6, unclassified=3, residential=3.4, living_street=2.5)
PATHS = {'footway', 'path', 'cycleway', 'steps', 'bridleway'}
segs = [q for q in load('segment') if q['g'].intersects(WORLD.buffer(60))]
water_all = [q for q in load('water') if q['g'].geom_type in ('Polygon', 'MultiPolygon') and q['class'] not in ('swimming_pool', 'wastewater')]
land = load('land')
isl = [q['g'] for q in land if q['class'] in ('islet', 'island') and q['g'].geom_type == 'Polygon']
WATER = unary_union([q['g'].intersection(WORLD.buffer(300)) for q in water_all if q['g'].area > 150])
if isl: WATER = WATER.difference(unary_union(isl))
shapely.prepare(WATER)

roads, paths, rails, decks = [], [], [], []
def flags(q, key): return [(f, r.get('between') or [0, 1]) for r in (q.get(key) or []) for f in r['values']]
def ranges(q):
    """level by position, as (from, to, level)"""
    cuts = {0., 1.}; lv = [(r['value'], r.get('between') or [0, 1]) for r in (q['level_rules'] or [])]
    for _, b in lv: cuts |= set(b)
    c = sorted(cuts); out = []
    for a, b in zip(c, c[1:]):
        if b - a < 1e-6: continue
        m = (a + b) / 2; out.append([a, b, max([v for v, r in lv if r[0] <= m <= r[1]] or [min([0] + [v for v, r in lv if r[0] <= m <= r[1]])])])
    return out
def oneway(q):
    return any((a.get('when') or {}).get('heading') == 'backward' and a['access_type'] == 'denied' and not (a['when'].get('mode')) for a in (q['access_restrictions'] or []))

G = collections.defaultdict(list)          # node -> [(edge id, end)]
E = []                                     # graph edges
nid = {}
node = lambda c: nid.setdefault(c, len(nid))
for q in segs:
    c, g = q['class'], q['g']
    if g.geom_type != 'LineString': continue
    if q['subtype'] == 'rail':
        fl = [f for f, _ in flags(q, 'rail_flags')]
        rails.append(q); continue
    if q['subtype'] != 'road': continue
    if any(f in ('is_abandoned', 'is_indoor') for f, _ in flags(q, 'road_flags')): continue
    if any(f == 'is_tunnel' and b[1] - b[0] > .9 for f, b in flags(q, 'road_flags')) and c not in ('primary', 'secondary', 'tertiary', 'residential'): continue
    if c in PATHS:
        if q['subclass'] in ('sidewalk', 'crosswalk') or any(l[2] for l in ranges(q)): continue
        paths.append((g, 1.8 if c != 'cycleway' else 2.2)); continue
    if c not in W: continue
    if q['subclass'] == 'parking_aisle' and not IN: pass
    ow = oneway(q); w = W1.get(c, W[c]) if ow else W[c]
    if any(f == 'is_link' for f, _ in flags(q, 'road_flags')): w = min(w, 6)
    wr = q['width_rules']
    if wr and 2.5 < wr[0]['value'] < 25: w = wr[0]['value']
    L = g.length
    cn = sorted(((k['at'], k['connector_id']) for k in (q['connectors'] or [])), key=lambda k: k[0])
    if not cn or cn[0][0] > 0: cn = [(0, q['id'] + 'a')] + cn
    if cn[-1][0] < 1: cn = cn + [(1, q['id'] + 'b')]
    R = ranges(q)
    for (a, na), (b, nb) in zip(cn, cn[1:]):
        if (b - a) * L < .5: continue
        for ra, rb, lv in R:
            s, e = max(a, ra), min(b, rb)
            if (e - s) * L < .5: continue
            n1 = na if s == a else f"{q['id']}@{s:.6f}"; n2 = nb if e == b else f"{q['id']}@{e:.6f}"
            sub = substring(g, s, e, normalized=True).simplify(.12)
            if sub.geom_type != 'LineString' or sub.length < .3: continue
            br = lv >= 1
            if br and WATER.intersects(sub) and sub.intersection(WATER).length > .25 * sub.length: br = False; wb = True
            else: wb = False
            if lv < 0 and c == 'service': continue
            E.append(dict(c=c, w=w, ow=ow, n=q['n'], en=q['en'], g=sub, a=node(n1), b=node(n2), br=br, wb=wb or (lv >= 1 and WATER.intersects(sub)), h0=0., h1=0., lv=lv))
for i, e in enumerate(E): G[e['a']].append(i); G[e['b']].append(i)

# underpasses that can be ridden: the tagged tunnel gets ramps on both sides, and the service roads beside it move clear of the trench
UNDER = {'chennai': ['East Jones Road']}.get(CITY, []); DEPTH, USL, UW = 4.0, .075, 5.8
under, TRENCH, UALL = [], [], Polygon()
def rest(e, n):                              # (straightest continuation at node n)
    h = -heading0(E[e], n); return max((m for m in G[n] if m != e and E[m]['n'] == E[e]['n']), key=lambda m: float(h @ heading0(E[m], n)), default=None)
def heading0(e, n):
    c = np.asarray(e['g'].coords); c = c if e['a'] == n else c[::-1]; d = c[1] - c[0]; return d / (np.hypot(*d) + 1e-9)
for i in [i for i, e in enumerate(E) if e['lv'] < 0 and e['n'] in UNDER]:
    t = E[i]; R0 = DEPTH / USL; chain = [t['g']]; ok = 1
    for n in (t['a'], t['b']):
        m = rest(i, n); e = E[m] if m is not None else None
        if not e or e['g'].length < R0 + 12: ok = 0; break
        g = e['g'] if e['a'] == n else e['g'].reverse(); far = other0 = e['b'] if e['a'] == n else e['a']
        cut = R0 - 5; k = node(f'under{i}_{n}'); ramp, keep = substring(g, 0, cut), substring(g, cut, g.length)
        # the old edge keeps the far part, the ramp becomes a new edge
        e.update(g=keep, a=k, b=far); G[n].remove(m); G[k].append(m)
        E.append(dict(e, g=ramp, a=n, b=k, w=UW, lv=-1, sub=1)); G[n].append(len(E) - 1); G[k].append(len(E) - 1); chain.append(ramp)
    if not ok: continue
    t.update(sub=1, w=UW); line = shapely.line_merge(shapely.MultiLineString([LineString(c.coords) for c in chain]))
    if line.geom_type != 'LineString': print('underpass not joined'); continue
    s0, s1 = sorted((line.project(Point(t['g'].coords[0])), line.project(Point(t['g'].coords[-1])))); s0 -= 5; s1 += 5; L = line.length
    ds = sorted({0., L, s0, s1, *np.arange(0, L, 5).tolist()}); y = lambda d: -DEPTH * min(1, max(0, 1.0 if s0 <= d <= s1 else d / s0 if d < s0 else (L - d) / (L - s1)))
    pr = [(p.x, p.y, y(d)) for d in ds for p in [line.interpolate(d)]]; under.append((UW, 3, pr, [round(s0 * 10), round(s1 * 10)]))
    half = UW / 2 + .35; TRENCH += [substring(line, 0, s0).buffer(half, cap_style='flat'), substring(line, s1, L).buffer(half, cap_style='flat')]; UALL = unary_union([UALL, line.buffer(half + .1, cap_style='flat')])
    for e in E:                              # service roads
        if e.get('sub') or e['g'].distance(line) > 9 or e['lv'] > 0: continue
        beside = [p for p in e['g'].coords if line.distance(Point(p)) < 9]
        if len(beside) < 1 or e['c'] not in ('residential', 'service', 'unknown', 'living_street'): continue
        g = shapely.segmentize(e['g'], 4); out = []; w = min(e['w'], 4.4)
        for x, z in g.coords:
            p = Point(x, z); d = line.project(p); q = line.interpolate(d); r = math.hypot(x - q.x, z - q.y); edge = min(d, L - d)
            open_ = d < s0 or d > s1; need = (half + w / 2 + .2) * min(1, edge / 14)
            if open_ and .3 < r < need and edge > 0: x, z = q.x + (x - q.x) / r * need, q.y + (z - q.y) / r * need
            out.append((x, z))
        e['g'] = LineString(out).simplify(.1)
        if e['g'].distance(line) < 8 and e['g'].intersection(line.buffer(9)).length > .4 * e['g'].length: e['w'] = w
TRENCH = unary_union(TRENCH) if TRENCH else Polygon()
if IN:                                       # the lanes around the mosque are called Mosque Garden
    for e in E:
        m = e['g'].interpolate(.5, normalized=True)
        if not e['n'] and e['lv'] == 0 and e['c'] in ('residential', 'living_street') and -2495 < m.x < -2425 and 2672 < m.y < 2768: e['n'] = 'Mosque Garden'
    print('underpasses', len(under), 'Mosque Garden lanes', sum(e['n'] == 'Mosque Garden' for e in E))

# flyovers: rise to full height on the bridge, come down along the straightest continuation
H = 6.2; SL = .075
hn = collections.defaultdict(float)
def other(e, n): return e['b'] if e['a'] == n else e['a']
def heading(e, n):
    c = np.asarray(e['g'].coords); 
    if e['a'] != n: c = c[::-1]
    k = min(len(c) - 1, 3); d = c[k] - c[0]; return d / (np.hypot(*d) + 1e-9)
bn = collections.Counter()
for e in E:
    if e['br']: bn[e['a']] += 1; bn[e['b']] += 1
up = set(i for i, e in enumerate(E) if e['br'])
# long flyovers contain their own ramps, short ones need approach ramps
seen = set()
for i in list(up):
    if i in seen: continue
    comp, st = [], [i]; seen.add(i)
    while st:
        k = st.pop(); comp.append(k)
        for n in (E[k]['a'], E[k]['b']):
            for m in G[n]:
                if m in up and m not in seen: seen.add(m); st.append(m)
    total = sum(E[k]['g'].length for k in comp)
    ends = {n for k in comp for n in (E[k]['a'], E[k]['b']) if any(m not in comp for m in G[n]) or len(G[n]) == 1}
    grounded = {n for n in ends if len(G[n]) > 1}
    if total > 260:                          # own ramps
        dist = {n: 0. for n in grounded}; q = list(grounded)
        while q:
            n = min(q, key=dist.get); q.remove(n)
            for m in G[n]:
                if m in comp:
                    o = other(E[m], n); d = dist[n] + E[m]['g'].length
                    if d < dist.get(o, 1e9):
                        dist[o] = d
                        if o not in q: q.append(o)
        for n, d in dist.items(): hn[n] = max(hn[n], min(H, d * SL))
        for k in comp:                       # an edge that touches ground at both ends would be flat: split it
            e = E[k]
            if e['g'].length > 120: e['arch'] = 1
    else:
        for k in comp: hn[E[k]['a']] = hn[E[k]['b']] = H if total > 25 else 0
        for n in grounded:
            if hn[n] == 0: continue
            cur, h = n, H; prev = max((m for m in G[n] if m in comp), key=lambda m: E[m]['w'])
            for _ in range(14):
                back = -heading(E[prev], cur)
                c = [(float(back @ heading(E[m], cur)), m) for m in G[cur] if m != prev and m not in up]
                if not c or h <= 0: break
                s, m = max(c)
                if s < .7: break
                o = other(E[m], cur); h2 = h - E[m]['g'].length * SL
                up.add(m); E[m]['ramp'] = 1; hn[cur] = max(hn[cur], h)
                if h2 <= 0: E[m]['land'] = (cur, h); break
                hn[o] = max(hn[o], h2); cur, h, prev = o, h2, m

def profile(i):
    """points of an elevated edge with their heights"""
    e = E[i]; g = e['g']; L = g.length; n = max(1, int(L / 8))
    pts = [g.interpolate(k / n, normalized=True) for k in range(n + 1)]
    ha, hb = hn[e['a']], hn[e['b']]; r = []
    for k, p in enumerate(pts):
        d = L * k / n; h = ha + (hb - ha) * k / n
        if 'land' in e: h = max(0, e['land'][1] - (d if e['land'][0] == e['a'] else L - d) * SL)
        elif e.get('arch'): h = min(H, ha + d * SL, hb + (L - d) * SL)
        s = 0 if h <= 0 else h
        r.append((p.x, p.y, s))
    return r
for i in up:
    e = E[i]; pr = profile(i)
    if max(p[2] for p in pr) < .3: continue
    e['deck'] = pr; decks.append((e['w'] + 1, 0, pr))
# a raised piece that never comes down to street level is a tagging slip: put it back on the ground
par = {}
def find(n):
    while par.setdefault(n, n) != n: n = par[n]
    return n
for e in E:
    if 'deck' in e: par[find(e['a'])] = find(e['b'])
lowest = collections.defaultdict(lambda: 99.)
for e in E:
    if 'deck' in e: lowest[find(e['a'])] = min(lowest[find(e['a'])], min(p[2] for p in e['deck']))
for e in E:
    if 'deck' in e and lowest[find(e['a'])] > 1.2:
        decks[:] = [d for d in decks if d[2] is not e['deck']]; del e['deck']; print('grounded', e['n'], round(e['g'].length))
ground = [e for e in E if 'deck' not in e and e['lv'] >= 0]
# ramps still need asphalt where they touch down
for e in E:
    if 'deck' in e:
        low = [p for p in e['deck'] if p[2] < .35]
        if len(low) > 1: ground.append(dict(e, g=LineString([p[:2] for p in low]).simplify(.1), short=1))

# railways
railg = []
for q in rails:
    g = q['g'].intersection(WORLD.buffer(80)); full = q['g']; L = full.length
    if q['class'] == 'unknown' or any(f == 'is_under_construction' and (b[1]-b[0]) > .5 for f, b in flags(q, 'rail_flags')) and not IN: continue
    R = ranges(q); sub_ = q['class'] == 'subway'
    HH = 11.5 if sub_ else 8.5 if IN else 5.4
    upr = [(a * L, b * L) for a, b, l in R if l >= 1 and ((b - a) * L > 300 or not IN)]
    dn = [(a * L, b * L) for a, b, l in R if l < 0]
    sl = .03
    for ln in lines(g):
        s0 = full.project(Point(ln.coords[0])); n = max(1, int(ln.length / 12)); cur = []
        for k in range(n + 1):
            p = ln.interpolate(k / n, normalized=True); d = full.project(p)
            if any(a < d < b for a, b in dn) or (sub_ and not upr):
                if len(cur) > 1: railg.append((sub_, cur))
                cur = []; continue
            h = max([HH if a <= d <= b else HH - sl * min(abs(d - a), abs(d - b)) for a, b in upr] + [.35])
            cur.append((p.x, p.y, h))
        if len(cur) > 1: railg.append((sub_, cur))
for s, p in railg: decks.append((4.6 if IN and s else 4.2, 2 if s else 1, p))

def roadpoly(e, extra=0): return e['g'].buffer(e['w'] / 2 + extra, quad_segs=3, cap_style='round' if not e.get('short') else 'flat')
RP = np.array([roadpoly(e) for e in ground], object); RT = STRtree(RP)
SWP = [roadpoly(e, SW[e['c']]) for e in ground if e['c'] in SW]; SWT = STRtree(SWP)
PP = [g.buffer(w / 2, quad_segs=2, cap_style='flat') for g, w in paths]; PT = STRtree(PP)

# ---------------------------------------------------------------- buildings
B = [q for q in load('building') if q['g'].geom_type in ('Polygon', 'MultiPolygon') and not q['is_underground'] and WORLD.contains(q['g'].centroid)]
parts = collections.defaultdict(list)
for q in load('building_part'):
    if q.get('building_id') and q['g'].geom_type == 'Polygon': parts[q['building_id']].append(q)

# facades seen on openly licensed photos of Lepsiusstraße: f plaster colour, o post-war or modern front, q balcony colour
LEPSIUS = {'46': dict(f='#dfe5ec', o=1, q='#3f6fb0'), '92': dict(f='#f4f2ea'), '94': dict(f='#f0e2b4'), '100': dict(f='#e4e2d6', o=1)}
LM = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'landmarks.json')))[CITY]
lm_out = {}; removed = set()
bt = STRtree([q['g'] for q in B])
for k, v in LM.items():
    x, z = v.get('xz') or proj(*v['at']); p = Point(x, z); rec = dict(x=round(x, 1), z=round(z, 1), w=v.get('w', 0), d=v.get('d', 0), a=v.get('a', 0))
    if v.get('fit', 1):
        c = [i for i in bt.query(p.buffer(v.get('search', 12))) if B[i]['g'].distance(p) < v.get('search', 12)]
        if v.get('name'): c = [i for i in c if v['name'] in B[i]['n'] + B[i]['en']] or c
        if c:
            i = max(c, key=lambda i: B[i]['g'].area) if not v.get('nearest') else min(c, key=lambda i: B[i]['g'].distance(p))
            r = B[i]['g'].minimum_rotated_rectangle; co = np.asarray(r.exterior.coords); e1, e2 = co[1] - co[0], co[2] - co[1]
            if np.hypot(*e1) < np.hypot(*e2): e1, e2 = e2, e1
            rec.update(x=round(r.centroid.x, 1), z=round(r.centroid.y, 1), w=round(float(np.hypot(*e1)), 1), d=round(float(np.hypot(*e2)), 1), a=round(math.atan2(-e1[1], e1[0]), 4))
            if v.get('keep'): rec['ring'] = [round(c, 1) for c in np.asarray(B[i]['g'].geoms[0].exterior.coords if B[i]['g'].geom_type == 'MultiPolygon' else B[i]['g'].exterior.coords).ravel()]
            if not v.get('leave'): removed.add(i)
    if v.get('clear'):
        pc = p.buffer(v['clear']) if not rec['w'] or v.get('round') else Point(rec['x'], rec['z']).buffer(v['clear'])
        removed |= {i for i in bt.query(pc) if pc.contains(B[i]['g'].centroid)}
    rec.update({k2: v[k2] for k2 in ('title', 'sub', 'type', 'go') if k2 in v}); lm_out[k] = rec
B = [q for i, q in enumerate(B) if i not in removed]

ras = sys.argv[4:]
if ras:                                      # Google Open Buildings 2.5D heights, 0.5 m rasters
    import rasterio; from rasterio.features import rasterize; from rasterio.warp import transform as wt
    from rasterio.windows import from_bounds
    acc = [[] for _ in B]
    for f in ras:
        with rasterio.open(f) as d:
            c = CFG['bb']; xs, ys = wt('EPSG:4326', d.crs, [c[0], c[2], c[0], c[2]], [c[1], c[3], c[3], c[1]])
            b = (max(min(xs) - 100, d.bounds.left), max(min(ys) - 100, d.bounds.bottom), min(max(xs) + 100, d.bounds.right), min(max(ys) + 100, d.bounds.top))
            if b[0] >= b[2] or b[1] >= b[3]: continue
            w = from_bounds(*b, d.transform).round_offsets().round_lengths(); sh = (int(w.height) // 2, int(w.width) // 2)
            a = d.read(2, window=w, out_shape=sh); tr = d.window_transform(w) * rasterio.Affine.scale(w.width / sh[1], w.height / sh[0])
            sc = [];
            for i, q in enumerate(B):
                def f2(arr):
                    X, Y = wt('EPSG:4326', d.crs, (arr[:, 0] / KX + LON0).tolist(), (LAT0 - arr[:, 1] / KZ).tolist()); return np.column_stack([X, Y])
                sc.append(q['g'])
            allc = shapely.get_coordinates(sc); X, Y = wt('EPSG:4326', d.crs, (allc[:, 0] / KX + LON0).tolist(), (LAT0 - allc[:, 1] / KZ).tolist())
            sc = shapely.set_coordinates(np.array(sc, object), np.column_stack([X, Y]))
            lab = rasterize(((g, i + 1) for i, g in enumerate(sc)), out_shape=sh, transform=tr, dtype='int32')
            m = (lab > 0) & np.isfinite(a) & (a > .5); l = lab[m]; v = a[m]; o = np.argsort(l, kind='stable'); l, v = l[o], v[o]
            u, s = np.unique(l, return_index=True)
            for k, vs in zip(u, np.split(v, s[1:])): acc[k - 1].append(vs)
    n = 0
    for q, v in zip(B, acc):
        if v: q['rh'] = float(np.percentile(np.concatenate(v), 80)); n += 1
    print('raster heights for', n, 'of', len(B), flush=True)

rnd = random.Random(7)
CLS = dict(apartments=1, residential=1, terrace=1, dormitory=1, house=2, detached=2, semidetached_house=2, bungalow=2, retail=3, commercial=3, office=3, supermarket=3, hotel=3, kiosk=3,
           school=4, university=4, college=4, government=4, civic=4, public=4, hospital=4, kindergarten=4, church=5, chapel=5, temple=5, mosque=5, industrial=6, warehouse=6, garage=6, garages=6, shed=6, roof=6, carport=6, greenhouse=7, train_station=4, transportation=4, parking=6)
blds = []
for q in B:
    ps = parts.get(q['id']) if q['has_parts'] else None
    for p in (ps or [q]):
        cl = CLS.get(q['class'], 0); a = p['g'].area; nf = p.get('num_floors') or q['num_floors']; h = p.get('height') or q['height']; mh = p.get('min_height') or 0
        if a < 6: continue
        if IN:
            rh = q.get('rh')
            h = h if h and h > 25 else nf * 3.2 + .8 if nf else rh if rh else 3.4 if a < 60 else 6.5
            h = min(h * (1.0 if nf else 1.05), 90)
            if not nf: h = max(1, round(h / 3.2)) * 3.2 + .9
        else:
            if nf and cl in (0, 1, 3, 4): h = max(h or 0, nf * (3.55 if nf in (4, 5) else 3.2) + .8) if not (h and h > nf * 5) else h
            elif not h: h = {1: 17.5, 2: 7, 3: 14, 4: 13, 5: 13, 6: 3, 7: 5}.get(cl, 3 if a < 45 else 9 if a < 160 else 16)
            elif cl == 1 and h < 14 and a > 180: h = 17.5
            if cl == 6 and not nf: h = min(h, 5)
        for g in polys(p['g']):
            blds.append(dict(g=g, h=h, c=cl, mh=mh, rs=p.get('roof_shape') or q['roof_shape'], fc=p.get('facade_color') or q['facade_color'], id=q['id'], part=bool(ps)))
# keep the road clear of outlines that spill onto it
core = [UALL.buffer(.4)] * (not UALL.is_empty) + [e['g'].buffer(e['w'] / 2 * .92 + .3, quad_segs=2, cap_style='flat') for e in ground if e['c'] not in ('service', 'unknown', 'track', 'pedestrian')]
CT = STRtree(core); idx = CT.query(np.array([b['g'] for b in blds], object), 'intersects')
hit = collections.defaultdict(list)
for i, k in idx.T: hit[i].append(core[k])
for i, c in hit.items():
    g = blds[i]['g'].difference(unary_union(c)); p = polys(g); blds[i]['g'] = max(p, key=lambda p: p.area).buffer(-.3, join_style='mitre').buffer(.3, join_style='mitre') if p else Polygon()
    if blds[i]['g'].geom_type != 'Polygon': blds[i]['g'] = max(polys(blds[i]['g']), key=lambda p: p.area, default=Polygon())
for b in blds: b['g'] = shapely.geometry.polygon.orient(b['g'].simplify(.35 if IN else .15), 1) if not b['g'].is_empty else b['g']
blds = [b for b in blds if b['g'].geom_type == 'Polygon' and b['g'].area > 6 and b['g'].is_valid]
BG = np.array([b['g'] for b in blds], object); BT = STRtree(BG)
print(CITY, 'edges', len(E), 'decks', len(decks), 'buildings', len(blds), 'tiles', (I1 - I0 + 1) * (J1 - J0 + 1), flush=True)

# doors, addresses and shops
adr = collections.defaultdict(list)
if not IN:
    A = load('address'); at = BT.query_nearest(np.array([q['g'] for q in A], object), max_distance=6)
    for i, k in at.T:
        if A[i]['street'] == 'Lepsiusstraße': adr[k].append(A[i]['number'])
main = [e['g'] for e in ground if e['c'] in ('primary', 'secondary', 'tertiary', 'trunk', 'pedestrian')]; MT = STRtree(main)
allr = [e['g'] for e in ground if e['c'] not in ('service', 'track', 'unknown') or IN]; AT = STRtree(allr)
SHOP = [q for q in load('place')]
SHOPT = STRtree([q['g'] for q in SHOP])

# ---------------------------------------------------------------- ground cover
lu = load('land_use'); cover = {'g': [], 'p': [], 'n': [], 'f': []}
for q in lu + land:
    c, g = q['class'], q['g']
    if g.geom_type not in ('Polygon', 'MultiPolygon') or g.area < 12: continue
    k = {'grass': 'g', 'garden': 'g', 'park': 'g', 'meadow': 'g', 'village_green': 'g', 'grassland': 'g', 'recreation_ground': 'g', 'cemetery': 'g', 'orchard': 'g', 'allotments': 'g', 'flowerbed': 'g', 'golf_course': 'g', 'scrub': 'g', 'track': 'p', 'plaza': 'p', 'pedestrian': 'p', 'playground': 'n', 'sand': 'n', 'beach': 'n', 'forest': 'f', 'wood': 'f'}.get(c)
    if c == 'pitch': k = 'n' if IN else 'g'
    if k == 'g' and c == 'recreation_ground' and IN: k = 'n'
    if k: cover[k].append(g)
if not IN:
    for q in load('infrastructure'):
        if q['class'] == 'parking' and q['g'].geom_type == 'Polygon': cover['p'].append(q['g'])
CVT = {k: (v, STRtree(v)) for k, v in cover.items()}
INFRA = load('infrastructure')
PTS = collections.defaultdict(list)
for q in INFRA:
    if q['g'].geom_type == 'Point': PTS[q['class']].append(q['g'])

# ---------------------------------------------------------------- street furniture, trees, parked vehicles
tile_of = lambda x, z: (math.floor(x / T), math.floor(z / T))
PR = collections.defaultdict(lambda: collections.defaultdict(list))
def put(k, x, z, *r):
    i, j = tile_of(x, z)
    if I0 <= i <= I1 and J0 <= j <= J1: PR[i, j][k].append([round((x - i * T) * 10), round((z - j * T) * 10), *r])
shapely.prepare(BG)
FRONT = [(lm_out[k]['x'], lm_out[k]['z'], q) for k, q in (('theek', 21), ('mariamman', 15)) if k in lm_out]   # nothing hides these fronts
def free(x, z, r=.7, road=True):
    p = Point(x, z).buffer(r, quad_segs=2)
    if UALL.intersects(p) or any(abs(x - a) < q and abs(z - b) < q for a, b, q in FRONT): return False
    if len(BT.query(p, 'intersects')) or WATER.intersects(p): return False
    return not (road and len(RT.query(p, 'intersects')))
for q in land:
    if q['class'] == 'tree' and q['g'].geom_type == 'Point':
        tg = dict(q['source_tags'] or [])
        s = (tg.get('species', '') + tg.get('genus', '') + tg.get('taxon', '')).lower()
        k = 2 if tg.get('leaf_type') == 'needleleaved' or 'pinus' in s or 'picea' in s else 1 if any(t in s for t in ('platanus', 'acer', 'quercus', 'aesculus')) else 0
        if IN: k = rnd.choice([0, 1, 1])
        try: hgt = float(str(tg.get('height', '0')).split()[0].replace(',', '.'))
        except ValueError: hgt = 0
        s = min(20, hgt) if hgt > 3 else rnd.uniform(9, 15)
        put('t', q['g'].x, q['g'].y, k, round(s * 10))
TT = [q['g'] for q in land if q['class'] == 'tree' and q['g'].geom_type == 'Point']; TTT = STRtree(TT)
def along(g, step, start):
    d = start
    while d < g.length - start * .5:
        p = g.interpolate(d); p2 = g.interpolate(min(g.length, d + .5)); p1 = g.interpolate(max(0, d - .5))
        dx, dz = p2.x - p1.x, p2.y - p1.y; n = math.hypot(dx, dz) or 1
        yield p.x, p.y, dx / n, dz / n, d; d += step
lampPts = PTS['street_lamp']; LT = STRtree(lampPts) if lampPts else None
for p in lampPts: put('l', p.x, p.y, 0)
BEACH = unary_union([g for q in land for g in [q['g']] if q['class'] == 'beach' and g.geom_type == 'Polygon']) if IN else Polygon()
for e in ground:
    if e.get('short'): continue
    c, w, g = e['c'], e['w'], e['g']; sw = SW.get(c, 0); L = g.length
    if L < 14 or c in ('track', 'motorway'): continue
    side0 = -1 if IN else 1
    if IN:
        big = c in ('trunk', 'primary', 'secondary', 'tertiary')
        for x, z, dx, dz, d in along(g, 17 if big else 24, 9):
            for s in (-1, 1):
                if rnd.random() < (.62 if big else .3):
                    o = w / 2 + (sw - .7 if sw else 1.0) + rnd.uniform(0, .4); X, Z = x - dz * o * s, z + dx * o * s
                    if free(X, Z, .8): put('t', X, Z, rnd.choices([0, 1, 2], [3, 5, 1.2] if big else [1, 5, 2])[0], round(rnd.uniform(60, 125) if not big else rnd.uniform(85, 150)))
        for x, z, dx, dz, d in along(g, 30, 14):
            s = 1 if (e['a'] % 2) else -1; o = w / 2 + .55; X, Z = x - dz * o * s, z + dx * o * s
            if c != 'service' and free(X, Z, .2): put('l', X, Z, 1 if big else 2, round(math.atan2(dx, dz) * 100) , s)
        for x, z, dx, dz, d in along(g, 7, 7):
            for s in (-1, 1):
                if rnd.random() < (.2 if big else .28):
                    k = rnd.choices(['b', 's', 'a', 'c'], [5, 5, 2.2, 3 if w > 5 else .5])[0]; o = w / 2 - (1.0 if k == 'c' or k == 'a' else .5) + (.3 if w < 6 else 0); X, Z = x - dz * o * s, z + dx * o * s
                    if free(X, Z, .9, False): put('k', X, Z, 'bsac'.index(k), round(math.atan2(dx, dz) * 100 + (0 if k in 'ac' else s * 110 + rnd.uniform(-15, 15))), rnd.randrange(16))
    else:
        if c in ('residential', 'tertiary', 'living_street', 'unclassified', 'secondary'):
            named = 'Lepsius' in e['n']
            if c != 'secondary':
                for x, z, dx, dz, d in along(g, 5.9, 11):
                    if L - d < 10: continue
                    for s in (-1, 1):
                        if rnd.random() < (.86 if named else .74):
                            o = w / 2 - 1.05; X, Z = x - dz * o * s, z + dx * o * s
                            if free(X, Z, 1, False): put('k', X, Z, 4 if rnd.random() < .93 else 5, round(math.atan2(dx, dz) * 100) + (0 if (s < 0) == (not e['ow']) else 0), rnd.randrange(16))
            for x, z, dx, dz, d in along(g, 34, 16):
                s = 1 if int(d / 34) % 2 else -1; o = w / 2 + .6; X, Z = x - dz * o * s, z + dx * o * s
                if free(X, Z, .2) and not (LT and len(LT.query(Point(X, Z).buffer(22)))): put('l', X, Z, 0)
            for x, z, dx, dz, d in along(g, 11, 8):
                for s in (-1, 1):
                    o = w / 2 + .9; X, Z = x - dz * o * s, z + dx * o * s
                    if c != 'secondary' and rnd.random() < .5 and free(X, Z, .6) and not len(TTT.query(Point(X, Z).buffer(9), 'intersects')): put('t', X, Z, 0, round(rnd.uniform(90, 145)))
for k, dens in (('g', 1 / (260 if IN else 330)), ('f', 1 / 55)):
    for g in cover[k]:
        g = g.intersection(WORLD)
        if g.is_empty: continue
        x0, y0, x1, y1 = g.bounds; n = min(6000, int((x1 - x0) * (y1 - y0) * dens)); shapely.prepare(g)
        for _ in range(n):
            x, z = rnd.uniform(x0, x1), rnd.uniform(y0, y1)
            if g.contains(Point(x, z)) and free(x, z, 1.4) and (IN or k == 'f' or not len(TTT.query(Point(x, z).buffer(8), 'intersects'))):
                put('t', x, z, rnd.choices([0, 1, 2], [3, 4, 2] if IN else [6, 4, 1])[0], round(rnd.uniform(70, 150)))
if IN:                                       # courtyard greenery between houses
    for _ in range(26000):
        x, z = rnd.uniform(I0 * T, (I1 + 1) * T), rnd.uniform(J0 * T, (J1 + 1) * T)
        if free(x, z, 1.6) and not BEACH.contains(Point(x, z)): put('t', x, z, rnd.choices([0, 1, 2], [2, 4, 3])[0], round(rnd.uniform(60, 120)))
    if not BEACH.is_empty:                   # catamarans and stalls on the sand
        x0, y0, x1, y1 = BEACH.bounds; shapely.prepare(BEACH)
        for _ in range(9000):
            x, z = rnd.uniform(x0, x1), rnd.uniform(y0, y1)
            if BEACH.contains(Point(x, z)) and free(x, z, 3): put('o', x, z, rnd.choices([0, 1, 2], [2, 5, 4])[0], rnd.randrange(628))
for c, k in (('bench', 0), ('waste_basket', 1), ('bus_stop', 2), ('traffic_signals', 3), ('bicycle_parking', 4), ('fire_hydrant', 5), ('post_box', 6)):
    for p in PTS[c]:
        ang = 0; n = AT.query_nearest(p, max_distance=40)
        if len(n):
            r = allr[n[0]]; d = r.project(p); q0 = r.interpolate(d); ang = math.atan2(q0.x - p.x, q0.y - p.y)
        if WORLD.contains(p): put('i', p.x, p.y, k, round(ang * 100))

# ---------------------------------------------------------------- tiles
def ring(co, ox, oz):
    a = np.round((np.asarray(co)[:-1] - (ox, oz)) * 10).astype(int); return a
def enc(p, ox, oz):
    r = []
    for c in [p.exterior, *p.interiors]:
        a = ring(c.coords, ox, oz); d = np.vstack([a[:1], np.diff(a, axis=0)]); r.append(d.ravel().tolist())
    return r
def clip(g, bx, ox, oz, mina=.3, tol=.08):
    g = g.intersection(bx)
    return [enc(p, ox, oz) for p in polys(g.simplify(tol)) if p.area > mina]
bytile = collections.defaultdict(list)
for i, b in enumerate(blds):
    c = b['g'].centroid; bytile[tile_of(c.x, c.y)].append(i)

def building(i, ox, oz):
    b = blds[i]; g = b['g']; near = [k for k in BT.query(g.buffer(.45)) if k != i and blds[k]['h'] > b['h'] - 2.2 and not (b['part'] and blds[k]['id'] == b['id'])]
    nb = unary_union([BG[k].buffer(.45, quad_segs=1, join_style='mitre') for k in near]) if near else Polygon()
    c = g.centroid; mk = MT.query_nearest(c, max_distance=60); mains = main[mk[0]] if len(mk) else None
    rk = AT.query_nearest(c, max_distance=60); rd = allr[rk[0]] if len(rk) else None
    r = []; freeedges = []
    for ri, co in enumerate([g.exterior, *[h for h in g.interiors if Polygon(h).area > 14]]):
        a = np.asarray(co.coords); q = ring(co.coords, ox, oz); fl = []
        for k in range(len(a) - 1):
            p, s = a[k], a[k + 1]; m = (p + s) / 2; L = math.hypot(*(s - p)); f = 1
            if near and nb.covers(Point(*m)): f = 0
            elif rd is not None and L > 2.2 and ri == 0:
                pm = Point(*m); out = np.array([(s - p)[1], -(s - p)[0]]) / (L or 1)      # exterior is counter-clockwise in x,z(south)
                for road, code in ((mains, 3), (rd, 2)):
                    if road is None: continue
                    dd = road.distance(pm)
                    if dd < 26:
                        qn = road.interpolate(road.project(pm)); v = np.array([qn.x - m[0], qn.y - m[1]]); v /= (np.hypot(*v) or 1)
                        if v @ out > .55: f = code; break
            fl.append(f)
            if f: freeedges.append(LineString([p, s]))
        d = np.vstack([q[:1], np.diff(q, axis=0)]); r.append([x for k in range(len(q)) for x in (int(d[k][0]), int(d[k][1]), fl[k])])
    # pitched roofs: the inner ring is lifted, party walls stay straight
    rs = b['rs']; rf = []
    if not IN and b['c'] not in (6, 7) or IN and b['c'] == 0 and b['h'] < 5 and g.area < 130 and (i * 7919) % 100 < 22:
        mw = min(np.hypot(*(np.diff(np.asarray(g.minimum_rotated_rectangle.exterior.coords)[:3], axis=0)).T)) if g.area > 5 else 0
        pitched = rs in ('gabled', 'hipped', 'pyramidal', 'mansard', 'half-hipped', 'gambrel') or (rs is None and (b['c'] in (1, 2) or (b['c'] == 0 and 60 < g.area < 900)) and not b['mh']) or IN
        if pitched and mw > 4:
            of = min(3.4, mw * .3) if b['c'] != 2 and not IN and b['h'] > 11 else mw * .36
            inn = g.difference(unary_union(freeedges).buffer(of, cap_style='square', join_style='mitre')) if freeedges else g
            pp = [p for p in polys(inn.simplify(.2)) if p.area > 2]
            if pp:
                ip = max(pp, key=lambda p: p.area); rh = of * (1.0 if b['h'] > 11 else .8 if not IN else .5)
                if ip.area < g.area * .97: rf = [round(rh * 10), *enc(ip, ox, oz)]
    n = adr.get(i); m = {}
    if n: m['n'] = n[0]; m.update(LEPSIUS.get(n[0], {}))
    if b['mh']: m['m'] = round(b['mh'] * 10)
    if b['fc']: m['f'] = b['fc']
    if rf: m['r'] = rf
    return [round(b['h'] * 10), b['c'], r] + ([m] if m else [])

def tile(ij):
    i, j = ij; ox, oz = i * T, j * T; bx = box(ox, oz, ox + T, oz + T); big = bx.buffer(30)
    o = {}
    R = unary_union(RP[RT.query(bx)]) if len(RT.query(bx)) else Polygon()
    bk = BT.query(bx); BU = unary_union(BG[bk]) if len(bk) else Polygon()
    Wt = WATER.intersection(bx); hole = TRENCH.intersection(bx.buffer(1)); R = R.difference(hole)
    if not Wt.is_empty and Wt.area > 1: o['w'] = clip(Wt, bx, ox, oz, 2, .1)
    s = SWT.query(bx); S = unary_union([SWP[k] for k in s]).difference(R).difference(hole) if len(s) else Polygon()
    S = S.difference(BU) if not S.is_empty else S
    S = S.buffer(-.25, join_style='mitre').buffer(.25, join_style='mitre')
    o['r'] = clip(R, bx, ox, oz); o['s'] = clip(S, bx, ox, oz, 1.5)
    used = unary_union([R, S, Wt, hole])
    pk = PT.query(bx); P = unary_union([PP[k] for k in pk]).difference(used) if len(pk) else Polygon()
    for k in ('p', 'n', 'g', 'f'):
        v, t = CVT[k]; q = t.query(bx); g = unary_union([v[a] for a in q]) if len(q) else Polygon()
        g = g.difference(used)
        if k == 'p': g = unary_union([g, P])
        c = clip(g, bx, ox, oz, 2, .15)
        used = unary_union([used, g])
        if c: o[{'f': 'g2'}.get(k, k)] = c
    o['b0'] = clip(bx.difference(used.buffer(-.2)), bx, ox, oz, 1, .08)
    o['b'] = [building(k, ox, oz) for k in bytile.get(ij, [])]
    # lane markings, bridge rails
    da, br = [], []
    for k in RT.query(bx):
        e = ground[k]
        if e['c'] in ('primary', 'secondary', 'trunk', 'tertiary', 'motorway') and e['g'].length > 16 and not e.get('short'):
            g = substring(e['g'], 6, e['g'].length - 6)
            for ln in lines(g.intersection(bx)): da.append([1 if e['w'] > 10 else 0] + (np.round((np.asarray(ln.coords) - (ox, oz)) * 10).astype(int).ravel().tolist()))
        if e['wb'] or (WATER.intersects(e['g'])):
            for sd in (1, -1):
                l = e['g'].parallel_offset(e['w'] / 2 + SW.get(e['c'], 0) + .15, 'left' if sd > 0 else 'right').intersection(WATER.buffer(5)).intersection(bx)
                for ln in lines(l):
                    if ln.length > 2: br.append(np.round((np.asarray(ln.simplify(.2).coords) - (ox, oz)) * 10).astype(int).ravel().tolist())
    if da: o['d'] = da
    if br: o['br'] = br
    for k, v in PR[ij].items(): o[k] = v
    json.dump(o, open(f'{OUT}/{CITY}/{i}_{j}.json', 'w'), separators=(',', ':')); return ij, len(o['b'])

os.makedirs(f'{OUT}/{CITY}', exist_ok=True)
for f in os.listdir(f'{OUT}/{CITY}'): os.remove(f'{OUT}/{CITY}/{f}')
ts = [(i, j) for i in range(I0, I1 + 1) for j in range(J0, J1 + 1)]
with Pool(4) as p: res = p.map(tile, ts, chunksize=8)

names = {}; ge = []
for e in E:
    if e['c'] in ('track',): continue
    if e['lv'] < 0 and not e.get('sub'): continue
    x, y, X, Y = e['g'].bounds
    if not WORLD.intersects(e['g']): continue
    c = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'pedestrian', 'unknown', 'service'].index(e['c'])
    nm = names.setdefault((e['n'], e['en'] if e['en'] != e['n'] else ''), len(names))
    a = np.round(np.asarray(e['g'].coords)).astype(int) if 0 else np.round(np.asarray(e['g'].coords) * 2).astype(int)
    d = np.vstack([a[:1], np.diff(a, axis=0)]).ravel().tolist()
    ge.append([c, round(e['w'] * 2), int(e['ow']), nm, e['a'], e['b'], d])
used = sorted({v for e in ge for v in e[4:6]}); rn = {v: k for k, v in enumerate(used)}
for e in ge: e[4], e[5] = rn[e[4]], rn[e[5]]
dk = [[round(w * 10), k, [round(v * 10) for p in pr for v in p]] for w, k, pr in decks] + [[round(w * 10), k, [round(v * 10) for p in pr for v in p], roof] for w, k, pr, roof in under]
wat = [enc(p, 0, 0) for p in polys(WATER.intersection(WORLD).simplify(4)) if p.area > 400]
grn = [enc(p, 0, 0) for p in polys(unary_union(cover['g'] + cover['f']).intersection(WORLD).simplify(4)) if p.area > 1500]
bch = [enc(p, 0, 0) for p in polys(BEACH.intersection(WORLD).simplify(4)) if p.area > 1500]
json.dump(dict(T=T, i0=I0, i1=I1, j0=J0, j1=J1, lon0=LON0, lat0=LAT0, names=[list(k) for k in names], edges=ge, decks=dk, water=wat, green=grn, beach=bch, lm=lm_out), open(f'{OUT}/{CITY}.json', 'w'), separators=(',', ':'), ensure_ascii=False)
print('done', sum(r[1] for r in res), 'buildings', sum(os.path.getsize(f'{OUT}/{CITY}/{f}') for f in os.listdir(f'{OUT}/{CITY}')) // 1024, 'KB tiles', os.path.getsize(f'{OUT}/{CITY}.json') // 1024, 'KB index')
