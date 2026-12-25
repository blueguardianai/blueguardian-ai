// What a camera writes into a photo about its time and place, for the tests: the bytes that follow a JPEG's first two.
export function exif({ little = true, date = '2026:06:12 10:32:05', lat = [[37, 1], [54, 1], [1234, 100]], lon = [[23, 1], [42, 1], [5400, 100]], ns = 'N', ew = 'E' } = {}) {
  const b = new Uint8Array(188), v = new DataView(b.buffer, 10), u16 = (at, n) => v.setUint16(at, n, little), u32 = (at, n) => v.setUint32(at, n, little);
  const chars = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt()));
  const entry = (at, tag, kind, count, value) => { u16(at, tag); u16(at + 2, kind); u32(at + 4, count); typeof value === 'string' ? chars(at + 8, value) : u32(at + 8, value); };
  b.set([0xff, 0xe1, 0, 186, ...Buffer.from('Exif\0\0')]);
  chars(0, little ? 'II' : 'MM'); u16(2, 42); u32(4, 8);
  u16(8, 2); entry(10, 0x8769, 4, 1, 38); entry(22, 0x8825, 4, 1, 76);
  u16(38, 1); entry(40, 0x9003, 2, 20, 56); chars(56, date);
  u16(76, 4); entry(78, 1, 2, 2, ns); entry(90, 2, 5, 3, 130); entry(102, 3, 2, 2, ew); entry(114, 4, 5, 3, 154);
  [...lat, ...lon].forEach(([a, b], i) => { u32(130 + i * 8, a); u32(134 + i * 8, b); });
  return b;
}
