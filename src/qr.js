// A QR code as SVG. qrcode is a global, from vendor/qrcode.js. Level M still reads when the paper got wet or folded;
// L has fewer and bigger squares, for a screen that is far away.
export function qrSvg(text, level = 'M') {
  const q = qrcode(0, level);
  q.addData(text, 'Byte'); // UTF-8 for Greek beach names
  q.make();
  return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }).replace('<svg', '<svg role="img" aria-label="QR"');
}
