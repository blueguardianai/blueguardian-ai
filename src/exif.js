// When and where a photo was taken: { date: '2026-06-12T10:32', lat, lon }, each only if the photo knows it. Cameras and
// phones write it into the file (Exif, the same in a JPEG and in an iPhone's HEIC). It is read here, on the device; the
// app keeps the photo without it, since storePhoto() in app.js draws it anew.
const STARTS = ['Exif\0\0II*\0', 'Exif\0\0MM\0*'].map(s => [...s].map(c => c.charCodeAt())); // a HEIC also has the word alone, in its list of parts
export async function taken(file) {
  const found = {}, bytes = new Uint8Array(await file.arrayBuffer());
  for (let at = -1; (at = bytes.indexOf(0x45, at + 1)) >= 0;) {
    if (!STARTS.some(start => start.every((c, i) => bytes[at + i] === c))) continue;
    try { read(new DataView(bytes.buffer, at + 6), found); } catch {} // a broken one: what was read so far counts
    break;
  }
  return found;
}

function read(v, found) {
  const little = v.getUint16(0) === 0x4949, u16 = at => v.getUint16(at, little), u32 = at => v.getUint32(at, little);
  const text = (at, n) => Array.from({ length: n }, (_, i) => String.fromCharCode(v.getUint8(at + i))).join('');
  // A directory has entries of 12 bytes: which one it is, its kind, how many, and the value or where it stands.
  const directory = at => new Map(Array.from({ length: u16(at) }, (_, i) => [u16(at + 2 + i * 12), at + 10 + i * 12]));
  const main = directory(u32(4));

  if (main.has(0x8769)) {
    const at = directory(u32(main.get(0x8769))).get(0x9003); // the moment itself: 2026:06:12 10:32:05, in the time of the place
    const [, y, m, d, time] = (at && text(u32(at), 16).match(/^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d)/)) || [], date = `${y}-${m}-${d}T${time}`;
    if (date > '2000' && Date.parse(date) < Date.now() + 864e5) found.date = date; // a clock that nobody set says 0000 or 1980, or a day to come
  }
  if (main.has(0x8825)) {
    const gps = directory(u32(main.get(0x8825)));
    const degrees = (side, tag) => { // three fractions: degrees, minutes, seconds
      const [d, m, s] = [0, 8, 16].map(i => u32(u32(gps.get(tag)) + i) / u32(u32(gps.get(tag)) + i + 4));
      return (d + m / 60 + (s || 0) / 3600) * (/[SW]/.test(text(gps.get(side), 1)) ? -1 : 1);
    };
    const lat = degrees(1, 2), lon = degrees(3, 4);
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat || lon)) Object.assign(found, { lat, lon }); // taken out by the phone: 0 or 0/0
  }
}
