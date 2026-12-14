# Builds the reference beaches of the community map (src/preset/beaches.json) from open data:
#   litter          EMODnet Chemistry, "Beach litter Mediterranean 2024 unrestricted": every Greek survey,
#                   as items per 100 m of shore, by item group and material
#   sea temperature NOAA OISST v2.1 daily (satellites and in-situ), on the day of each record (NOAA PSL OPeNDAP)
#   pH              Copernicus Marine monthly surface pH, multi-year product to 2023 (USF ERDDAP)
# The 2018 MIO-ECSDE & HELMEPA study rows (kind "study") already in the file are kept as they are.
# Usage: python3 -I scripts/build-presets.py   (downloads into .cache/presets, about 8 MB plus one small request per record)
import csv, json, sys, os, re, uuid, time, datetime, zipfile, urllib.request, urllib.parse, collections, xml.etree.ElementTree as ET
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'src/preset/beaches.json')
CACHE = os.path.join(ROOT, '.cache/presets')
os.makedirs(CACHE, exist_ok=True)
ZIP_URL = 'https://nodc.ogs.it/repository/aggregated-datasets/litter/EMODnet_beachLitter_Mediterranean_2024_unrestricted.zip'

# Minimal xlsx reader (the workbook is one zip of XML sheets).
NS = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', 'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'}
def col(ref): n = 0; [n := n * 26 + ord(c) - 64 for c in re.match(r'[A-Z]+', ref).group()]; return n - 1
def sheets(path):
    z = zipfile.ZipFile(path)
    ss = [''.join(t.text or '' for t in si.iter('{%s}t' % NS['m'])) for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('m:si', NS)] if 'xl/sharedStrings.xml' in z.namelist() else []
    wb = ET.fromstring(z.read('xl/workbook.xml'))
    rels = {r.get('Id'): r.get('Target') for r in ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))}
    out = []
    for s in wb.find('m:sheets', NS):
        target = rels[s.get('{%s}id' % NS['r'])].lstrip('/')
        out.append((s.get('name'), z, 'xl/' + target if not target.startswith('xl/') else target, ss))
    return out
def sheet_rows(z, name, ss):  # one list per row, empty cells as ''
    for _, row in ET.iterparse(z.open(name)):
        if row.tag != '{%s}row' % NS['m']: continue
        vals = {}
        for c in row.findall('m:c', NS):
            v = c.find('m:v', NS); t = c.get('t')
            if t == 'inlineStr': x = ''.join(i.text or '' for i in c.iter('{%s}t' % NS['m']))
            elif v is None: continue
            else: x = ss[int(v.text)] if t == 's' else v.text
            vals[col(c.get('r'))] = x
        row.clear()
        yield [vals.get(i, '') for i in range(max(vals) + 1)] if vals else []
zpath = os.path.join(CACHE, 'emodnet-med-2024.zip')
if not os.path.exists(zpath): urllib.request.urlretrieve(ZIP_URL, zpath)
with zipfile.ZipFile(zpath) as outer:
    name = next(n for n in outer.namelist() if n.endswith('.xlsx') and not n.startswith('__MACOSX'))
    xpath = os.path.join(CACHE, 'emodnet-med-2024.xlsx')
    if not os.path.exists(xpath): open(xpath, 'wb').write(outer.read(name))
SHEETS = sheets(xpath)  # 0 beaches, 1 surveys, 3 litter items
rd = lambda i: list(sheet_rows(SHEETS[i][1], SHEETS[i][2], SHEETS[i][3]))
B, S, L = rd(0), rd(1), rd(3)

# code: (english name, greek name, english area, greek area)
NAMES = {
 'GR0007': ('Neo Faliro (SEF)', 'Νέο Φάληρο (ΣΕΦ)', 'Piraeus', 'Πειραιάς'),
 'GR0008': ('Mavro Lithari', 'Μαύρο Λιθάρι', 'Anavyssos', 'Ανάβυσσος'),
 'GR0009': ('Romanos', 'Ρωμανός', 'Messinia', 'Μεσσηνία'),
 'GR0010': ('Divari', 'Ντιβάρι', 'Messinia', 'Μεσσηνία'),
 'GR0011': ('Voidokilia', 'Βοϊδοκοιλιά', 'Messinia', 'Μεσσηνία'),
 'GR0012': ('Triopetra', 'Τριόπετρα', 'Rethymno, Crete', 'Ρέθυμνο, Κρήτη'),
 'GR0013': ('Kalamokania', 'Καλαμοκάνια', 'Lasithi, Crete', 'Λασίθι, Κρήτη'),
 'GR0014': ('Fodele', 'Φόδελε', 'Heraklion, Crete', 'Ηράκλειο, Κρήτη'),
 'GR0015': ('Arina', 'Αρίνα', 'Heraklion, Crete', 'Ηράκλειο, Κρήτη'),
 'GR0016': ('Otzias', 'Οτζιάς', 'Kea', 'Κέα'),
 'GR0017': ('Koundouros', 'Κούνδουρος', 'Kea', 'Κέα'),
 'GR0018': ('Agria', 'Αγριά', 'Volos', 'Βόλος'),
 'GR0019': ('Kitros', 'Κίτρος', 'Pieria', 'Πιερία'),
 'GR0020': ('Nees Pagases', 'Νέες Παγασές', 'Volos', 'Βόλος'),
 'GR0021': ('Peraia', 'Περαία', 'Thessaloniki', 'Θεσσαλονίκη'),
 'GR0022': ('East Alexandroupoli', 'Ανατολική Αλεξανδρούπολη', 'Evros', 'Έβρος'),
 'GR0023': ('West Alexandroupoli', 'Δυτική Αλεξανδρούπολη', 'Evros', 'Έβρος'),
 'MLGR01': ('Apothika', 'Αποθήκα', 'Chios', 'Χίος'),
 'MLGR02': ('Komi', 'Κώμη', 'Chios', 'Χίος'),
 'MLGR03': ('Lithi', 'Λιθί', 'Chios', 'Χίος'),
 'MLWGR001': ('Ierapetra East', 'Ιεράπετρα Ανατολικά', 'Lasithi, Crete', 'Λασίθι, Κρήτη'),
 'MLWGR002': ('Ierapetra West', 'Ιεράπετρα Δυτικά', 'Lasithi, Crete', 'Λασίθι, Κρήτη'),
 'MLWGR003': ('Korfos', 'Κόρφος', 'Corinthia', 'Κορινθία'),
 'MLWGR005': ('Kalamaria', 'Καλαμαριά', 'Thessaloniki', 'Θεσσαλονίκη'),
 'MLWGR006': ('Afantou', 'Αφάντου', 'Rhodes', 'Ρόδος'),
 'MLWGR008': ('Kokkini Hani', 'Κοκκίνη Χάνι', 'Heraklion, Crete', 'Ηράκλειο, Κρήτη'),
 'MLWGR009': ('Agios Nikolaos 1', 'Άγιος Νικόλαος 1', 'Samos', 'Σάμος'),
 'MLWGR010': ('Agios Nikolaos 2 (church)', 'Άγιος Νικόλαος 2 (εκκλησία)', 'Samos', 'Σάμος'),
 'MLWGR011': ('Agia Galini (port)', 'Αγία Γαλήνη (λιμάνι)', 'Rethymno, Crete', 'Ρέθυμνο, Κρήτη'),
 'MLWGR012': ('Agia Marina 1', 'Αγία Μαρίνα 1', 'Koropi, Attica', 'Κορωπί, Αττική'),
 'MLWGR014': ('Alinda', 'Άλιντα', 'Leros', 'Λέρος'),
 'MLWGR015': ('Aselinos', 'Ασέληνος', 'Skiathos', 'Σκιάθος'),
 'MLWGR017': ('National Resistance Monument beach', 'Παραλία Μνημείου Εθνικής Αντίστασης', 'Chios', 'Χίος'),
 'MLWGR018': ('Cherronisi', 'Χερρόνησος', 'Kynouria, Arcadia', 'Κυνουρία, Αρκαδία'),
 'MLWGR020': ('Faneromeni', 'Φανερωμένη', 'Salamina', 'Σαλαμίνα'),
 'MLWGR021': ('Faros', 'Φάρος', 'Lefkada', 'Λευκάδα'),
 'MLWGR022': ('Fotini', 'Φωτεινή', 'Chalkida, Evia', 'Χαλκίδα, Εύβοια'),
 'MLWGR023': ('Kalogria', 'Καλόγρια', 'Achaea', 'Αχαΐα'),
 'MLWGR024': ('Kato Vervena (Paliochano)', 'Κάτω Βέρβενα (Παλιόχανο)', 'Kynouria, Arcadia', 'Κυνουρία, Αρκαδία'),
 'MLWGR025': ('Kazarba', 'Καζάρμπα', 'Kynouria, Arcadia', 'Κυνουρία, Αρκαδία'),
 'MLWGR026': ('Laganas', 'Λαγανάς', 'Zakynthos', 'Ζάκυνθος'),
 'MLWGR028': ('Mavro Lithari 2', 'Μαύρο Λιθάρι 2', 'Anavyssos', 'Ανάβυσσος'),
 'MLWGR030': ('Megalo Kavouri', 'Μεγάλο Καβούρι', 'Vouliagmeni', 'Βουλιαγμένη'),
 'MLWGR031': ('Mykali', 'Μυκάλη', 'Samos', 'Σάμος'),
 'MLWGR032': ('Olive grove beach', 'Παραλία του ελαιώνα', 'Thasos', 'Θάσος'),
 'MLWGR034': ('Schinias', 'Σχινιάς', 'Marathon', 'Μαραθώνας'),
 'MLWGR036': ('Arkos, south beach', 'Άρκος, νότια παραλία', 'Skiathos', 'Σκιάθος'),
 'MLWGR037': ('Varkiza', 'Βάρκιζα', 'Attica', 'Αττική'),
 'MLWGR038': ('Perdika', 'Πέρδικα', 'Aegina', 'Αίγινα'),
 'MLWGR040': ('Glyfada, 3rd beach', 'Γλυφάδα, 3η πλαζ', 'Glyfada', 'Γλυφάδα'),
 'MLWGR041': ('Agia Marina (Copamar)', 'Αγία Μαρίνα (Copamar)', 'Koropi, Attica', 'Κορωπί, Αττική'),
 'MLWGR044': ('Bella Vista', 'Bella Vista', 'Chios', 'Χίος'),
 'MLWGR045': ('Edem', 'Έδεμ', 'Palaio Faliro', 'Παλαιό Φάληρο'),
 'MLWGR047': ('Freattyda', 'Φρεαττύδα', 'Piraeus', 'Πειραιάς'),
 'MLWGR050': ('Ladiou', 'Λαδιού', 'Kea', 'Κέα'),
 'MLWGR052': ('Palaia Fokaia', 'Παλαιά Φώκαια', 'Attica', 'Αττική'),
 'MLWGR055': ('Spathi', 'Σπαθί', 'Kea', 'Κέα'),
}
# Item groups shown to students (TSG-ML G codes and Joint List J codes for the same thing).
GROUPS = {
 'butts': 'G27 J27', 'pieces': 'G79 J79 G76 G75 J78', 'foam': 'G82 J82 G81 J81 J256 J240 G83', 'string': 'G50 J242 G56 G49 J49 J250',
 'straws': 'G35 J231', 'caps': 'G21 J21 G22 J22 G23 J23 G24 J24', 'buds': 'G95 J95', 'wrappers': 'G30 J30', 'bags': 'G3 G4 G5 J3 J4 J5',
 'sheets': 'J67 G67', 'bottles': 'G7 G8 J7 J8', 'cups': 'G33 J33 G34 J34', 'glass': 'G200 G208 G202 G210', 'paper': 'G156 G158 G148',
 'packs': 'G152 G25 J25', 'cans': 'G175 G176', 'lighters': 'G26 J26', 'sticks': 'J31 G31',
}
GROUP_OF = {c: g for g, cs in GROUPS.items() for c in cs.split()}
def material(code, name):
    n = name.lower()
    if code.startswith('G') and code[1:].isdigit():
        k = int(code[1:])
        for hi, m in ((124, 'plastic'), (134, 'rubber'), (145, 'cloth'), (158, 'paper'), (173, 'wood'), (198, 'metal'), (210, 'glass')):
            if k <= hi: return m
        return 'other'
    for m, words in (('plastic', 'plastic polystyrene foam polymer tobacco products with filters nylon'), ('rubber', 'rubber'), ('cloth', 'cloth textile clothing'),
                     ('paper', 'paper cardboard'), ('wood', 'wood'), ('metal', 'metal aluminium can foil'), ('glass', 'glass ceramic')):
        if any(w in n for w in words.split()): return m
    return 'other'

def get(url, name):
    path = os.path.join(CACHE, re.sub(r'[^\w.-]', '_', name))
    if os.path.exists(path): return open(path).read()
    for _ in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'school-beach-project'}), timeout=240) as r: body = r.read().decode()
            open(path, 'w').write(body); return body
        except Exception as e: err = e; time.sleep(2)
    print('fetch failed', url, err, file=sys.stderr); return None

def sst_day(lat, lon, day):  # NOAA OISST v2.1 daily (satellites + in situ), via NOAA PSL OPeNDAP: nearest sea cell within 2 cells
    d = datetime.date.fromisoformat(day)
    t, i, j = d.timetuple().tm_yday - 1, round((lat + 89.875) / 0.25), round((lon % 360 - 0.125) / 0.25)
    q = f'sst[{t}:1:{t}][{i-2}:1:{i+2}][{j-2}:1:{j+2}]'
    body = get(f'https://psl.noaa.gov/thredds/dodsC/Datasets/noaa.oisst.v2.highres/sst.day.mean.{d.year}.nc.ascii?' + urllib.parse.quote(q, safe=':'), f'psl_{lat}_{lon}_{day}.txt')
    best = None
    for line in (body or '').splitlines():
        m = re.match(r'\[0\]\[(\d+)\], (.+)$', line)
        if not m: continue
        for k, v in enumerate(m.group(2).split(', ')):
            v = float(v)
            if v < -100: continue  # land
            dist = (int(m.group(1)) - 2) ** 2 + (k - 2) ** 2
            if best is None or dist < best[0]: best = (dist, round(v, 1))
    return best and best[1]

def ph_series(lat, lon, t0, t1):  # nearest sea cell within 1 degree (enclosed gulfs have none closer); {yyyy-mm: ph}
    q = f'ph[({t0}):1:({t1})][({lat-1:.2f}):1:({lat+1:.2f})][({lon-1:.2f}):1:({lon+1:.2f})]'
    body = get('https://erddap.marine.usf.edu/erddap/griddap/cmems_ocean_carbon_my.csv?' + urllib.parse.quote(q, safe='[]():,'), f'ph2_{lat}_{lon}_{t0}_{t1}.csv')
    if not body: return {}
    best = {}
    for line in body.splitlines()[2:]:
        t, la, lo, v = line.split(',')
        if v in ('', 'NaN'): continue
        d = (float(la) - lat) ** 2 + (float(lo) - lon) ** 2
        m = t[:7]
        if m not in best or d < best[m][0]: best[m] = (d, round(float(v), 2))
    return {m: v for m, (d, v) in best.items()}

xl_date = lambda x: datetime.date(1899, 12, 30) + datetime.timedelta(days=int(float(x)))
bh, sh = B[0], S[0]
beach = {r[0]: dict(zip(bh, r)) for r in B[1:] if r and r[0] in NAMES}
surveys = [dict(zip(sh, r)) for r in S[1:] if r and r[0] in NAMES]
codes = {s['SurveyCode'] for s in surveys}
items = collections.defaultdict(list)
for r in L[1:]:
    if r and r[0] in codes: items[r[0]].append(r)

KIND = {'MSFD_monitoring': 'msfd', 'Monitoring': 'monitoring', 'Cleaning': 'cleanup'}
rows = []
for s in sorted(surveys, key=lambda s: (s['BeachCode'], float(s['SurveyDate']))):
    b = beach[s['BeachCode']]; en, el, area_en, area_el = NAMES[s['BeachCode']]
    length = float(s['SurveyLength'] or 0)
    if not length or not items[s['SurveyCode']]: continue
    per = 100 / length
    groups, mats, total = collections.Counter(), collections.Counter(), 0
    for _, lst, code, name, _, n, *_ in items[s['SurveyCode']]:
        n = float(n or 0)
        if n <= 0: continue
        total += n
        groups[GROUP_OF.get(code, 'other')] += n
        mats[material(code, name)] += n
    lat, lon = round(float(b['BeachLatitude']), 5), round(float(b['BeachLongitude']), 5)
    day = xl_date(s['SurveyDate'])
    rows.append({
        'id': str(uuid.uuid5(uuid.NAMESPACE_URL, 'emodnet-beach-litter/' + s['SurveyCode'])),
        'school': 'Preset', 'site': f'{en} ({el}), {area_en}' if el != en else f'{en}, {area_en}', 'name': [el, en], 'area': [area_el, area_en],
        'lat': lat, 'lon': lon, 'visited_at': f'{day.isoformat()}T12:00:00+00:00', 'stage': 'monitor',
        'temp': None, 'ph': None, 'litter': round(total * per),
        'kind': KIND.get(s['SurveyType'], 'monitoring'),
        'items': {g: round(n * per) for g, n in groups.most_common() if round(n * per)},
        'materials': {m: round(n * per) for m, n in mats.most_common() if round(n * per)},
        'notes': 'Πηγή / Source: EMODnet Chemistry, Beach litter (Mediterranean, 2024). Αντικείμενα ανά 100 m ακτής / Items per 100 m of shore.',
        'counts': {}, 'shared_photos': [],
        '_beach': s['BeachCode'], '_month': day.isoformat()[:7],
    })
# Several 100 m sections surveyed on the same day at the same beach make one record: their average.
merged = collections.OrderedDict()
for r in rows: merged.setdefault((r['_beach'], r['visited_at']), []).append(r)
rows = []
for rs in merged.values():
    r = rs[0]
    if len(rs) > 1:
        avg = lambda key: {k: round(sum(x[key].get(k, 0) for x in rs) / len(rs)) for k in {k for x in rs for k in x[key]}}
        r['litter'] = round(sum(x['litter'] for x in rs) / len(rs))
        r['items'] = dict(sorted(((k, v) for k, v in avg('items').items() if v), key=lambda kv: (-kv[1], kv[0])))
        r['materials'] = dict(sorted(((k, v) for k, v in avg('materials').items() if v), key=lambda kv: (-kv[1], kv[0])))
        r['sections'] = len(rs)
    rows.append(r)
# pH: one request per beach over its survey months (Copernicus data ends 2023-12)
by_beach = collections.defaultdict(list)
for r in rows: by_beach[r['_beach']].append(r)
for code, rs in by_beach.items():
    ms = sorted(r['_month'] for r in rs)
    ph = ph_series(rs[0]['lat'], rs[0]['lon'], ms[0] + '-15', ms[-1] + '-15')
    for r in rs: r['ph'] = ph.get(r['_month'])
# Sea temperature: one small request per record, six at a time (the server is slow per request, not per byte)
from concurrent.futures import ThreadPoolExecutor
with ThreadPoolExecutor(6) as pool:
    for r, v in zip(rows, pool.map(lambda r: sst_day(r['lat'], r['lon'], r['visited_at'][:10]), rows)): r['temp'] = v
for r in rows: del r['_beach'], r['_month']
study = [r for r in json.load(open(OUT, encoding='utf-8')) if r.get('kind') == 'study']
rows = study + rows
with open(OUT, 'w', encoding='utf-8') as f:
    f.write('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in rows) + '\n]\n')
print(f'{len(rows)} records, {len({r["site"] for r in rows})} beaches, sea temperature {sum(r["temp"] is not None for r in rows)}, pH {sum(r["ph"] is not None for r in rows)}')
