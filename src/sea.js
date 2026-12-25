// How warm the sea usually is at a place, month by month, from ten years of Copernicus data: src/preset/sea.json, made by
// scripts/build-sea.py. A reading of the kit says more next to it. Shown by the Digital Twin (twin.js), the temperature
// chart and the visit form.

let all = null; // the file, once it is here
export const loadSea = async () => { all ??= await (await fetch('./preset/sea.json')).json(); };
export const seaYears = () => `${all.from}–${all.to}`;

// month: 0 to 11, as a Date has it. Gives back { from, to } in °C, or null far from the seas in the file.
export function usual({ north, west, step, cols, low, high }, lat, lon, month) {
  const row = (north - lat) / step, col = (lon - west) / step, rows = low[0].length / cols, narrow = Math.cos(lat * Math.PI / 180);
  let best = -1, least = 4; // the nearest spot of the sea: a beach lies between land and water, and its own spot may count as land
  for (let r = Math.max(0, Math.ceil(row - 4)); r < rows && r <= row + 4; r++) {
    for (let c = Math.max(0, Math.ceil(col - 6)); c < cols && c <= col + 6; c++) {
      const far = Math.hypot(r - row, (c - col) * narrow), i = r * cols + c;
      if (far < least && low[month][i] !== ' ') [best, least] = [i, far];
    }
  }
  if (best < 0) return null;
  const read = letters => (letters.charCodeAt(best) - 35) / 2 + 5;
  return { from: read(low[month]), to: read(high[month]) };
}

// The month of this day; and, for a curve, this very day: from the middle of a month to the middle of the next it changes slowly.
export const usualAt = (lat, lon, date) => (all && lat != null ? usual(all, lat, lon, new Date(date).getMonth()) : null);
export function usualOn(lat, lon, date, data = all) {
  if (!data || lat == null) return null;
  const day = new Date(date), month = day.getMonth(), k = (day.getDate() - 15) / 30;
  const here = usual(data, lat, lon, month), next = here && usual(data, lat, lon, (month + (k < 0 ? 11 : 1)) % 12), mix = (a, b) => a + (b - a) * Math.abs(k);
  return here && { from: mix(here.from, next.from), to: mix(here.to, next.to) };
}
