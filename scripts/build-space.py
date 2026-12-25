# Builds src/space/: the shore around the reference beaches, and the team's own, from space, in the summer of 2017 and of 2026,
# and src/preset/space.json: where and when each photo was taken. The Digital Twin shows the two (src/space.js).
# Source: Copernicus Sentinel-2, level 2A, 10 m a pixel; free to use, "Contains modified Copernicus Sentinel data 2017, 2026".
# Read from its public copy on AWS (Element 84, sentinel-cogs), only the parts that are needed: about 3 GB in all.
# Usage: python3 scripts/build-space.py [place ...]   (needs: pip install numpy rasterio pillow; without names: every place)
import concurrent.futures, datetime, json, math, os, re, sys, time, unicodedata, urllib.request
os.environ |= {'GDAL_DISABLE_READDIR_ON_OPEN': 'EMPTY_DIR', 'CPL_VSIL_CURL_ALLOWED_EXTENSIONS': '.tif', 'GDAL_HTTP_MAX_RETRY': '6', 'GDAL_HTTP_RETRY_DELAY': '2'}
import numpy as np, rasterio
from PIL import Image, ImageFilter
from rasterio.enums import Resampling
from rasterio.transform import from_bounds
from rasterio.vrt import WarpedVRT
from rasterio.warp import transform, transform_bounds

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT, LIST = os.path.join(ROOT, 'src/space'), os.path.join(ROOT, 'src/preset/space.json')
STORE = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/'
YEARS, MONTHS = (2017, 2026), (6, 7, 8, 9) # the same season: the same light
SIZE, LARGE, METRES = (750, 500), (1500, 1000), 10
# The coast around the school, large enough for a projector (the example beach is on the first one), and the rest of Attica's:
# most of the team's own beaches will be there.
COAST = [('Alimos', 37.888, 23.722, LARGE), ('Vouliagmeni', 37.812, 23.8, LARGE), ('Sounio', 37.655, 24.02, SIZE), ('Lavrio', 37.715, 24.06, SIZE), ('Daskalio', 37.775, 24.075, SIZE),
  ('Porto Rafti', 37.878, 24.015, SIZE), ('Vravrona', 37.925, 24.005, SIZE), ('Artemida', 37.97, 24.0, SIZE), ('Rafina', 38.02, 24.0, SIZE), ('Nea Makri', 38.08, 23.985, SIZE)]
INNER = .2 # a beach this far inside a photo, on every side, needs none of its own

def get(path):
    for again in range(5):
        try: return urllib.request.urlopen(STORE + path, timeout=60).read()
        except OSError as e:
            if getattr(e, 'code', 0) == 404: return None
            if again == 4: raise
            time.sleep(2 ** again)

# ---------- the places ----------

def spot(p): return (p['lon'] - p['west']) / (p['east'] - p['west']), (p['north'] - p['lat']) / (p['north'] - p['south'])
def places(): # [{ name, west, south, east, north (degrees), box (the same on the map, Mercator), size }]
    out = []
    for i, (name, lat, lon, size) in enumerate(COAST + [(b['site'], b['lat'], b['lon'], SIZE) for b in json.load(open(os.path.join(ROOT, 'src/preset/beaches.json')))]):
        if any(INNER < (lon - p['west']) / (p['east'] - p['west']) < 1 - INNER and INNER < (lat - p['south']) / (p['north'] - p['south']) < 1 - INNER for p in out): continue
        plain = unicodedata.normalize('NFKD', re.sub(r' ?\(.*|,.*', '', name)).encode('ascii', 'ignore').decode()
        slug = re.sub(r'[^a-z0-9]+', '-', plain.lower()).strip('-')
        x, y = (v[0] for v in transform('EPSG:4326', 'EPSG:3857', [lon], [lat]))
        w, h = (n * METRES / 2 / math.cos(math.radians(lat)) for n in size)
        box = (x - w, y - h, x + w, y + h)
        out.append({'name': slug if all(slug != p['name'] for p in out) else f'{slug}-{len(out)}', 'box': box, 'size': size, **({'lat': lat, 'lon': lon} if i >= len(COAST) else {}),
            **dict(zip(('west', 'south', 'east', 'north'), transform_bounds('EPSG:3857', 'EPSG:4326', *box)))})
    return out

# ---------- the satellite's photos ----------

# The square of the satellite's map that holds a whole frame: the one of its north-west corner, because every square reaches
# 9.8 km further to the east and to the south.
def square(west, north):
    zone = int((west + 180) // 6) + 1
    x, y = (v[0] for v in transform('EPSG:4326', f'EPSG:326{zone}', [west], [north]))
    top = transform(f'EPSG:326{zone}', 'EPSG:4326', [x], [(y // 1e5 + 1) * 1e5])[1][0] # the letter goes by the square's own northern edge
    return f"{zone}/{'CDEFGHJKLMNPQRSTUVWX'[int((top + 80) // 8)]}/{('ABCDEFGH', 'JKLMNPQR', 'STUVWXYZ')[(zone - 1) % 3][int(x // 1e5) - 1]}{'ABCDEFGHJKLMNPQRSTUV'[(int(y // 1e5) + (0 if zone % 2 else 5)) % 20]}"

def within(ring, x, y):
    odd = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: odd = not odd
    return odd

known = {}
def scenes(tile, year, month): # [{ path, day, cloud, rings }]
    if (tile, year, month) not in known:
        found = re.findall(r'<Prefix>(sentinel-s2-l2a-cogs/[^<]*_L2A/)</Prefix>', get(f'?list-type=2&prefix=sentinel-s2-l2a-cogs/{tile}/{year}/{month}/&delimiter=/').decode())
        def about(path):
            j = json.loads(get(path + path.split('/')[-2] + '.json') or 'null')
            if not j: return None # a few have no description
            shape = j['geometry']['coordinates']
            return {'path': path, 'day': j['properties']['datetime'][:10], 'cloud': j['properties']['eo:cloud_cover'], 'rings': [[c[:2] for c in p[0]] for p in (shape if j['geometry']['type'] == 'MultiPolygon' else [shape])]}
        known[tile, year, month] = [s for s in map(about, found) if s]
    return known[tile, year, month]

def read(scene, band, place, scale=1, how=Resampling.cubic, move=(0, 0)): # move: by how many pixels to the east and south
    step = (place['box'][2] - place['box'][0]) / place['size'][0]
    west, south, east, north = (v + (move[0], -move[1])[i % 2] * step for i, v in enumerate(place['box']))
    w, h = (n // scale for n in place['size'])
    small = {'overview_level': 2} if scale > 4 else {} # each file also holds smaller copies of its photo: this one has 80 m a pixel
    with rasterio.open(f"{STORE}{scene['path']}{band}.tif", **small) as r, WarpedVRT(r, crs='EPSG:3857', transform=from_bounds(west, south, east, north, w, h), width=w, height=h, resampling=how) as v:
        return v.read(1)

# Every day of both summers on which the satellite saw a whole place under a mostly clear sky, the clearest first: for each year
# [{ scene, seen (the satellite's own map of what is what, SCL), coarse, mark }]. Each day is compared with how the place usually
# looks, because on a single day that map takes white villages for clouds and a glittering sea for land.
SEA, LAND = (6,), (4, 5, 7)
def clearest(place):
    west, south, east, north = (place[k] for k in ('west', 'south', 'east', 'north'))
    tile, years = square(west, north), []
    for year in YEARS:
        whole = [s for m in MONTHS for s in scenes(tile, year, m) if s['cloud'] < 25 and all(any(within(r, x, y) for r in s['rings']) for x in (west, east) for y in (south, north))]
        years.append([])
        for s in sorted(whole, key=lambda s: s['cloud'])[:18]:
            try:
                seen = read(s, 'SCL', place, 2, Resampling.nearest)
                if (seen == 0).any(): continue # the edge of what it photographed that day
                years[-1].append({'scene': s, 'seen': seen, 'coarse': np.stack([read(s, b, place, 10, Resampling.average) for b in ('B04', 'B03', 'B02')]) / 1e4})
            except rasterio.errors.RasterioIOError: pass # a few scenes lack a file
    sea = np.mean([np.isin(d['seen'][::5, ::5], SEA) for days in years for d in days], axis=0) > .3
    for days in years:
        usual = np.median([d['coarse'] for d in days], axis=0)
        for d in days:
            bright, dark = (d['coarse'] - usual).min(0) > .04, (d['coarse'] < .7 * usual).all(0) & ~sea
            d['mark'] = 2 * float((bright | dark).mean()) # clouds and their shadows
            if sea.any(): d['mark'] += float(np.dot((1, 1, -1), np.percentile(d['coarse'][0][sea], (80, 95, 20)))) + 2 * max(0, .02 - float(np.median(d['coarse'][2][sea]))) # a dark, smooth sea: no haze, no glitter, but still blue
            if not sea.all(): d['mark'] += .1 * float(np.abs(np.log(np.median(d['coarse'][:, ~sea], axis=1) / np.median(usual[:, ~sea], axis=1))).mean()) # on some days the air was taken out of the picture wrongly
        days.sort(key=lambda d: d['mark'])
    return years

def bands(scene, place, move=(0, 0)): return np.stack([read(scene, b, place, move=move) for b in ('B04', 'B03', 'B02')]) / 1e4

# By how many pixels the older photo lies beside the newer one (the satellite knows its place to within about one).
def shift(old, new):
    h, w = old.shape
    edge = lambda a: np.hypot(*np.gradient(np.clip(a, 0, .4))) * np.outer(np.hanning(h), np.hanning(w))
    f = np.fft.fft2(edge(new)) * np.conj(np.fft.fft2(edge(old)))
    c = np.fft.fftshift(np.fft.ifft2(f / (np.abs(f) + 1e-9)).real)
    c = c[h // 2 - 4:h // 2 + 5, w // 2 - 4:w // 2 + 5].clip(0) ** 2
    top = np.unravel_index(c.argmax(), c.shape)
    part = [slice(max(0, t - 1), t + 2) for t in top]
    y, x = np.mgrid[part[0], part[1]]
    return [4 - float((c[part[0], part[1]] * v).sum() / c[part[0], part[1]].sum()) for v in (x, y)]

# How bright what the satellite measured is shown: the sea is dark and roofs are bright, and both should have their details.
def look(a):
    a = np.clip(a, 0, None) / .6
    a = np.clip(1.35 * a / (a + .35), 0, 1) ** .9
    grey = a.mean(0)
    return np.moveaxis(np.clip(grey + (a - grey) * 1.22, 0, 1) * 255, 0, 2).round().astype('uint8')

def build(place):
    name = place['name']
    (then, was), (now, seen) = ((days[0]['scene'], days[0]['seen']) for days in clearest(place))
    if 'lat' in place: # a beach whose place on the map is not at the sea: nothing to see
        x, y = (round(v * n / 2) for v, n in zip(spot(place), place['size']))
        if not np.isin(seen[max(0, y - 35):y + 35, max(0, x - 35):x + 35], SEA).any(): return print(name, 'is not at the sea')
    new, old = bands(now, place), bands(then, place)
    move = shift(old[1], new[1])
    if max(map(abs, move)) < 3: old = bands(then, place, move)
    left = shift(old[1], new[1])
    # The older photo gets the newer one's colours, so that what differs is the shore and not the air, the sun or the satellite: in
    # every band the sea's middle value, and the land's, come to the same place.
    full = lambda a: np.repeat(np.repeat(a, 2, 0), 2, 1)
    sea, land = full(np.isin(was, SEA) | np.isin(seen, SEA)), full(np.isin(was, LAND) & np.isin(seen, LAND))
    soft = np.asarray(Image.fromarray((sea * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(2))) / 255
    for o, n in zip(old, new):
        more = np.median(n[sea]) - np.median(o[sea]) if sea.sum() > 2000 else 0
        by = np.clip(np.median(n[land]) / np.median(o[land]), .75, 1.33) if land.sum() > 2000 else 1
        o[:] = (o + more) * soft + o * by * (1 - soft)
    for year, a in zip(YEARS, (old, new)): Image.fromarray(look(a)).save(os.path.join(OUT, f'{name}-{year}.avif'), quality=58, speed=2, subsampling='4:2:0')
    print(f'{name:28} {then["day"]} {now["day"]}  moved {move[0]:+.1f} {move[1]:+.1f}, left {left[0]:+.1f} {left[1]:+.1f}  ' + ' + '.join(f'{os.path.getsize(os.path.join(OUT, f"{name}-{y}.avif")) // 1000}' for y in YEARS) + ' KB', flush=True)
    return {'name': name, **{k: round(place[k], 5) for k in ('west', 'south', 'east', 'north')}, 'days': [then['day'], now['day']]}

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    all_places, old = places(), {p['name']: p for p in json.load(open(LIST))} if os.path.exists(LIST) else {}
    wanted = [p for p in all_places if len(sys.argv) < 2 or p['name'] in sys.argv[1:]]
    print(len(all_places), 'places,', len(wanted), 'to photograph')
    with concurrent.futures.ThreadPoolExecutor(10) as pool:
        for place, p in zip(wanted, pool.map(build, wanted)): old[place['name']] = p
    json.dump([old[p['name']] for p in all_places if old.get(p['name'])], open(LIST, 'w'), separators=(',', ':'))
