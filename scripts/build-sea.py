# Builds src/preset/sea.json for src/sea.js: how warm the sea usually is off the coasts of Greece and Cyprus, month by
# month, and how warm it was on average in every year since 1980. A kit's reading on the shore is compared with it.
# Source: ERA5, "sea surface temperature", by the Copernicus Climate Change Service (ECMWF), CC BY 4.0. Read from
# Google's public copy (ARCO-ERA5), one file of 1.4 MB per hour: noon on three days of every month. A year is the average
# of its 36 days; "usually" is what eight of ten of a month's thirty days in the last ten years lie between.
# Usage: python3 scripts/build-sea.py   (needs: pip install numpy numcodecs; reads about 2.3 GB and keeps nothing of it)
import concurrent.futures, datetime, json, os, time, urllib.request
import numpy as np
from numcodecs import Blosc

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'src/preset/sea.json')
URL = 'https://storage.googleapis.com/gcp-public-data-arco-era5/ar/full_37-1h-0p25deg-chunk-1.zarr-v3/sea_surface_temperature/%d.0.0'
YEARS, USUAL, DAYS = range(1980, 2026), 10, (5, 15, 25)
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
years = []  # each: month, day, row, column
with concurrent.futures.ThreadPoolExecutor(6) as pool:
    for y in YEARS:
        years.append(np.stack(list(pool.map(noon, [(y, m, d) for m in range(1, 13) for d in DAYS]))).reshape(12, len(DAYS), ROWS * COLS))
        print(y, 'off Alimos: %.2f °C' % years[-1][:, :, round((NORTH - 37.75) / STEP) * COLS + round((23.5 - WEST) / STEP)].mean(), flush=True)
years = np.stack(years)
last = years[-USUAL:].transpose(1, 0, 2, 3).reshape(12, USUAL * len(DAYS), ROWS * COLS)
low, high = ([''.join(map(letter, month)) for month in np.percentile(last, share, axis=1)] for share in (10, 90))
# Every year's average, as a letter for how far it is from the average of all of them: steps of 0.05 °C, "O" is 0.
year = years.mean(axis=(1, 2))
mean = np.round(year.mean(axis=0), 2)
far = np.round((year - mean) * 20)
assert np.nanmax(abs(far)) <= 44
json.dump({'from': YEARS[-USUAL], 'to': YEARS[-1], 'north': NORTH, 'west': WEST, 'step': STEP, 'cols': COLS, 'low': low, 'high': high,
           'since': YEARS[0], 'mean': [None if np.isnan(v) else float(v) for v in mean], 'years': [''.join(' ' if np.isnan(v) else chr(79 + int(v)) for v in row) for row in far]},
          open(OUT, 'w'), separators=(',', ':'))
print(os.path.getsize(OUT) // 1000, 'KB')
