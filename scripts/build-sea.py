# Builds src/preset/sea.json: how warm the sea usually is off the coasts of Greece and Cyprus, month by month, seen from
# space. A kit's reading on the shore is compared with it (src/twin.js).
# Source: ERA5, "sea surface temperature", by the Copernicus Climate Change Service (ECMWF), CC BY 4.0. Read from
# Google's public copy (ARCO-ERA5), one file of 1.4 MB per hour. Ten full years, noon on three days of every month;
# "usually" is what eight of ten of those thirty days lie between.
# Usage: python3 scripts/build-sea.py   (needs: pip install numpy numcodecs; reads about 500 MB and keeps nothing of it)
import concurrent.futures, datetime, json, os, time, urllib.request
import numpy as np
from numcodecs import Blosc

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'src/preset/sea.json')
URL = 'https://storage.googleapis.com/gcp-public-data-arco-era5/ar/full_37-1h-0p25deg-chunk-1.zarr-v3/sea_surface_temperature/%d.0.0'
YEARS, DAYS = range(2016, 2026), (5, 15, 25)
NORTH, SOUTH, WEST, EAST, STEP = 42, 34, 19, 35, .25
ROWS, COLS = round((NORTH - SOUTH) / STEP) + 1, round((EAST - WEST) / STEP) + 1

def noon(day):  # °C around Greece at 12:00 UTC of a day; nan on land
    hour = (datetime.datetime(*day, 12) - datetime.datetime(1900, 1, 1)) // datetime.timedelta(hours=1)
    for again in range(5):
        try:
            raw = urllib.request.urlopen(URL % hour, timeout=60).read()
            break
        except OSError:
            if again == 4: raise
            time.sleep(2 ** again)
    world = np.frombuffer(Blosc().decode(raw), '<f4').reshape(721, 1440)
    top, left = round((90 - NORTH) / STEP), round(WEST / STEP)
    return world[top:top + ROWS, left:left + COLS] - 273.15

# One letter for a number: half degrees from 5 °C up, beginning with "#". A space is land.
letter = lambda v: ' ' if np.isnan(v) else chr(35 + int(np.clip(round((v - 5) * 2), 0, 55)))
low, high = [], []
with concurrent.futures.ThreadPoolExecutor(6) as pool:
    for month in range(1, 13):
        days = np.stack(list(pool.map(noon, [(y, month, d) for y in YEARS for d in DAYS])))
        for found, share in ((low, 10), (high, 90)):
            found.append(''.join(letter(v) for v in np.percentile(days, share, axis=0).ravel()))
        print(month, 'sea:', int((~np.isnan(days[0])).sum()), 'of', ROWS * COLS, 'off Alimos:', *(round(float(np.percentile(days[:, round((NORTH - 37.75) / STEP), round((23.5 - WEST) / STEP)], p)), 1) for p in (10, 50, 90)), flush=True)
json.dump({'from': YEARS[0], 'to': YEARS[-1], 'north': NORTH, 'west': WEST, 'step': STEP, 'cols': COLS, 'low': low, 'high': high}, open(OUT, 'w'), separators=(',', ':'))
print(os.path.getsize(OUT) // 1000, 'KB')
