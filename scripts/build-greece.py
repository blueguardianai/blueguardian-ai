# Builds src/preset/greece.json: the outline of Greece, for the presentation, and for the maps while they have no pictures.
# The coast is what Copernicus Sentinel-2 saw in the summer of 2026: where, on most of its clear days, there was land and not
# water (160 m a pixel). So every island from 1.5 square kilometres on is there. Free outlines of this size lack many: Kastellorizo too.
# The borders on land, and the coasts far away, are Natural Earth's (public domain, from the npm package world-atlas).
# Usage: python3 scripts/build-greece.py   (needs: pip install numpy rasterio pillow)
import concurrent.futures, importlib.util, io, json, math, os, sys, tarfile, urllib.request
sys.dont_write_bytecode = True
import numpy as np, rasterio
from rasterio import features
from rasterio.enums import Resampling
from rasterio.transform import Affine, from_origin
from rasterio.warp import reproject

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'src/preset/greece.json')
about = importlib.util.spec_from_file_location('space', os.path.join(ROOT, 'scripts/build-space.py'))
space = importlib.util.module_from_spec(about); about.loader.exec_module(space) # how to find and read the satellite's photos

# One unit of the outline is a hundredth of a degree to the south, and as many metres to the east. x = 0, y = 0: the frame's corner.
WEST, EAST, SOUTH, NORTH = 19.25, 29.75, 34.55, 41.95
AROUND = (6, 42, 29, 48) # the coasts around, for a map as wide as a screen
K, COS = 100, math.cos(math.radians(38.2))
STEP = .125 # units a pixel: 139 m
X, Y = lambda lon: (lon - WEST) * COS * K, lambda lat: (NORTH - lat) * K
W, H = round(X(EAST)), round(Y(SOUTH))
KEEP = 1.5 / 1.11 ** 2 # islands from 1.5 square kilometres on
# Islands that Natural Earth does not have, and that are nearer to another country's coast there: these are Greek.
GREEK = {'Kastellorizo': (36.147, 29.585), 'Agathonisi': (37.46, 26.97), 'Farmakonisi': (37.29, 27.09), 'Pserimos': (36.935, 27.14), 'Oinousses': (38.52, 26.23)}

# ---------- Natural Earth ----------

def atlas():
    pack = urllib.request.urlopen('https://registry.npmjs.org/world-atlas/-/world-atlas-2.0.2.tgz', timeout=60).read()
    t = json.load(tarfile.open(fileobj=io.BytesIO(pack)).extractfile('package/countries-10m.json'))
    (sx, sy), (tx, ty), arcs = t['transform']['scale'], t['transform']['translate'], []
    for a in t['arcs']:
        x = y = 0
        arcs.append([(X((x := x + dx) * sx + tx), Y((y := y + dy) * sy + ty)) for dx, dy in a])
    def ring(ids):
        o = []
        for i in ids: o += (arcs[i] if i >= 0 else arcs[~i][::-1])[1 if o else 0:]
        return o
    return [(c.get('id'), [ring(p[0]) for p in (c['arcs'] if c['type'] == 'MultiPolygon' else [c['arcs']])]) for c in t['objects']['countries']['geometries']]

# ---------- the satellite ----------

def land(tile): # on how many of the clear days each pixel was land (0 to 1, or nan: never photographed), and its place on the map
    days, dry, wet, where = 0, 0, 0, None
    scenes = sorted((s for m in (7, 8, 9) for s in space.scenes(tile, 2026, m) if s['cloud'] < 30), key=lambda s: s['cloud'])
    for n, s in enumerate(scenes):
        if n >= 9 and (n >= 24 or (days > 3).mean() > .999): break
        try:
            with rasterio.open(f"{space.STORE}{s['path']}SCL.tif", overview_level=2) as r: what, where = r.read(1), (r.transform, r.crs)
        except rasterio.errors.RasterioIOError: continue # a few scenes lack a file
        days = days + (what > 0); dry = dry + np.isin(what, (4, 5)); wet = wet + (what == 6)
    if where is None: return None, None
    share = np.where(dry + wet > 1, dry / np.maximum(dry + wet, 1), 1) # a cloud on every clear day: a white village
    return np.where(days > 1, share, np.nan).astype('float32'), where

def coast(tiles): # the same for the whole frame
    sums, weight = np.zeros((round(H / STEP), round(W / STEP)), 'float32'), 0
    frame = from_origin(WEST, NORTH, STEP / K / COS, STEP / K)
    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        for n, (part, where) in enumerate(pool.map(land, tiles)):
            if part is None: print(tiles[n], 'has no photos'); continue
            on = np.full_like(sums, np.nan)
            reproject(part, on, src_transform=where[0], src_crs=where[1], src_nodata=np.nan, dst_transform=frame, dst_crs='EPSG:4326', dst_nodata=np.nan, resampling=Resampling.bilinear)
            there = np.isfinite(on)
            sums[there] += on[there]; weight = weight + there.astype('uint8')
            print(f'{n + 1}/{len(tiles)} {tiles[n]}', flush=True)
    return np.where(weight > 0, sums / np.maximum(weight, 1), np.nan)

# ---------- from pixels to lines ----------

area = lambda p: abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1]))) / 2

def simple(p, tolerance): # Douglas-Peucker, without calling itself: some coasts are long
    if len(p) < 3: return p
    q, keep, todo = np.array(p, float), {0, len(p) - 1}, [(0, len(p) - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2: continue
        d, v = q[b] - q[a], q[a + 1:b] - q[a]
        far = np.abs(d[0] * v[:, 1] - d[1] * v[:, 0]) / np.hypot(*d) if d.any() else np.hypot(*v.T)
        far = far / (tolerance if np.isscalar(tolerance) else tolerance(q[a + 1:b]))
        i = int(far.argmax())
        if far[i] > 1: keep.add(a + 1 + i); todo += [(a, a + 1 + i), (a + 1 + i, b)]
    return [p[i] for i in sorted(keep)]
def closed(p, tolerance): # the same for a ring: from its first corner to the one furthest away, and back
    if p[0] == p[-1]: p = p[:-1]
    far = max(range(len(p)), key=lambda i: math.dist(p[0], p[i]))
    return simple(p[:far + 1], tolerance)[:-1] + simple(p[far:] + p[:1], tolerance)[:-1]

def rings(mask): # the outer edge of everything that is true
    for shape, _ in features.shapes(mask.astype('uint8'), mask=mask, transform=Affine.scale(STEP)): yield shape['coordinates'][0]

def path(shapes, digits): # as the path of an SVG
    def number(v): return f'{v:.{digits}f}'.rstrip('0').rstrip('.').replace('-0.', '-.') if digits and v else str(int(v))
    out, corners = '', 0
    for p in shapes:
        q = []
        for x, y in p:
            if not q or q[-1] != (round(x, digits), round(y, digits)): q.append((round(x, digits), round(y, digits)))
        if q[0] == q[-1]: q.pop()
        if len(q) < 3: continue
        corners += len(q)
        out += f'M{number(q[0][0])} {number(q[0][1])}l' + ' '.join(f'{number(round(c - a, digits))} {number(round(d - b, digits))}' for (a, b), (c, d) in zip(q, q[1:])).replace(' -', '-') + 'z'
    return out, corners

# ---------- all together ----------

def shapes_on(shape, step, move, polygons): # true where one of them is
    return features.rasterize([({'type': 'Polygon', 'coordinates': [r]}, 1) for r in polygons if len(r) > 3], out_shape=shape, transform=Affine.translation(*move) * Affine.scale(step), dtype='uint8').astype(bool)

place = lambda x, y: (x / COS / K + WEST, NORTH - y / K)
def squares(greek): # of the satellite's map: all that have some of Greece's coast
    return sorted({space.square(*place(*p)) for r in greek for p in r} | {space.square(lon, lat) for lat, lon in GREEK.values()})

def build(greek, foreign, share):
    ours, theirs = (shapes_on(share.shape, STEP, (0, 0), rs) for rs in (greek, foreign))
    dry = np.where(np.isfinite(share), share > .5, ours | theirs)

    # Whose is it? On land, as Natural Earth says. Where the satellite saw land beyond the coast of that map: as next to it.
    whose = np.where(dry, np.where(ours, 1, np.where(theirs, 2, 0)), 0).astype('uint8')
    while True:
        near = np.zeros_like(whose)
        for part, other in (((slice(1, None),), (slice(None, -1),)), ((slice(None, -1),), (slice(1, None),)), ((slice(None), slice(1, None)), (slice(None), slice(None, -1))), ((slice(None), slice(None, -1)), (slice(None), slice(1, None)))):
            near[part] = np.maximum(near[part], whose[other])
        new = dry & (whose == 0) & (near > 0)
        if not new.any(): break
        whose[new] = near[new]
    # What is still nobody's is an island that Natural Earth does not have.
    corners = [np.array([p for r in rs for p in r]) for rs in (greek, foreign)]
    for r in rings(dry & (whose == 0)):
        if area(r) < KEEP: continue
        middle = np.mean(r, axis=0)
        far = [float(np.hypot(*(c - middle).T).min()) for c in corners]
        name = next((n for n, (lat, lon) in GREEK.items() if math.dist(middle, (X(lon), Y(lat))) < 6), None)
        mine = bool(name) or far[0] < far[1]
        whose[shapes_on(whose.shape, STEP, (0, 0), [r]) & dry] = 1 if mine else 2
        lon, lat = place(*middle)
        print(f"{'Greek  ' if mine else 'foreign'} {lat:.3f} {lon:.3f} {area(r) * 1.11 ** 2:6.1f} km2, {far[0]:.0f} and {far[1]:.0f} units away {name or ''}")

    land = [closed(r, .4) for r in rings(whose == 1) if area(r) >= KEEP]
    # The coasts around, in one piece with what the satellite saw of them. The further away, the fewer corners.
    step, (west, north) = .5, (X(AROUND[0]), Y(AROUND[3]))
    wide = shapes_on((round((Y(AROUND[2]) - north) / step), round((X(AROUND[1]) - west) / step)), step, (west, north), foreign)
    many = round(step / STEP)
    small = (whose == 2)[:whose.shape[0] // many * many, :whose.shape[1] // many * many].reshape(whose.shape[0] // many, many, -1, many).mean((1, 3)) > .5
    y, x = round(-north / step), round(-west / step)
    wide[y:y + small.shape[0], x:x + small.shape[1]] = small
    off = lambda p: np.maximum.reduce([-p[:, 0], p[:, 0] - W, -p[:, 1], p[:, 1] - H, np.zeros(len(p))]) # how far out of the frame
    move = lambda r: [(a / STEP * step + west, b / STEP * step + north) for a, b in r]
    around = [closed(r, lambda p: .7 + np.minimum(off(p), 400) / 100) for r in map(move, rings(wide)) if area(r) >= 8 * (1 + min(float(off(np.array(r[:1]))[0]), 400) / 40)]
    (land, n), (around, m) = path(sorted(land, key=area, reverse=True), 1), path(sorted(around, key=area, reverse=True), 1)
    json.dump({'west': WEST, 'north': NORTH, 'k': K, 'cos': round(COS, 5), 'size': [W, H], 'land': land, 'near': around}, open(OUT, 'w'), separators=(',', ':'))
    print(f"{land.count('M')} pieces of Greece, {n} corners; around it {around.count('M')}, {m} corners; {os.path.getsize(OUT) // 1000} KB")

if __name__ == '__main__':
    countries = atlas()
    greek, foreign = ([r for c, rs in countries for r in rs if (c == '300') == ours] for ours in (True, False))
    build(greek, foreign, coast(squares(greek)))
