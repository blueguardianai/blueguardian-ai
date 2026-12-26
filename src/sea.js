// How warm the sea is at a place, from Copernicus data: src/preset/sea.json, made by scripts/build-sea.py. What is usual in
// a month stands next to a reading of the kit, which says more then: in the Digital Twin (twin.js), the temperature chart and
// the visit form. How warm every year since 1980 was is a chart of stripes: on the dashboard, in a beach's window, on a slide and
// on the website.

let all = null; // the file, once it is here
export const loadSea = async () => { all ??= await (await fetch('./preset/sea.json')).json(); };
export const seaYears = () => `${all.from}–${all.to}`;

// The nearest spot of the sea: a beach lies between land and water, and its own spot may count as land. No coast of Greece is
// further from one than two steps (55 km). -1: none is near, as at a lake in the mountains.
function spot({ north, west, step, cols, low: [letters] }, lat, lon) {
  const row = (north - lat) / step, col = (lon - west) / step, rows = letters.length / cols, narrow = Math.cos(lat * Math.PI / 180);
  let best = -1, least = 2;
  for (let r = Math.max(0, Math.ceil(row - 2)); r < rows && r <= row + 2; r++) {
    for (let c = Math.max(0, Math.ceil(col - 3)); c < cols && c <= col + 3; c++) {
      const far = Math.hypot(r - row, (c - col) * narrow), i = r * cols + c;
      if (far < least && letters[i] !== ' ') [best, least] = [i, far];
    }
  }
  return best;
}

// month: 0 to 11, as a Date has it. Gives back { from, to } in °C, or null far from the seas in the file.
export function usual(data, lat, lon, month) {
  const i = spot(data, lat, lon), read = letters => (letters.charCodeAt(i) - 35) / 2 + 5;
  return i < 0 ? null : { from: read(data.low[month]), to: read(data.high[month]) };
}

// The month of this day; and, for a curve, this very day: from the middle of a month to the middle of the next it changes slowly.
export const usualAt = (lat, lon, date) => (all && lat != null ? usual(all, lat, lon, new Date(date).getMonth()) : null);
export function usualOn(lat, lon, date, data = all) {
  if (!data || lat == null) return null;
  const day = new Date(date), month = day.getMonth(), k = (day.getDate() - 15) / 30;
  const here = usual(data, lat, lon, month), next = here && usual(data, lat, lon, (month + (k < 0 ? 11 : 1)) % 12), mix = (a, b) => a + (b - a) * Math.abs(k);
  return here && { from: mix(here.from, next.from), to: mix(here.to, next.to) };
}

// What the first ten and the last ten of these years were like, both rounded: the difference is the one that people work out themselves.
export function decades(years) {
  const over = list => Math.round(list.reduce((sum, v) => sum + v, 0) / list.length * 10) / 10, then = over(years.slice(0, 10)), now = over(years.slice(-10));
  return { then, now, more: Math.round((now - then) * 10) / 10 };
}
// The average of every year at a place: { since: 1980, years: [°C, ...], then, now, more }. Or null, as above.
export function through(data, lat, lon) {
  const i = data && lat != null ? spot(data, lat, lon) : -1;
  if (i < 0) return null;
  const years = data.years.map(letters => data.mean[i] + (letters.charCodeAt(i) - 79) / 20);
  return { since: data.since, years, ...decades(years) };
}
export const yearsAt = (lat, lon) => through(all, lat, lon);
