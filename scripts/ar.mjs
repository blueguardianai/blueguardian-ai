// "On your table": a 3D Lab model as a phone's camera shows it on a real table, as big as it comes out of a school printer.
// From the file that a 3D printer gets, the two files that phones open, both without a library:
//   glb()   Android, with Google's Scene Viewer (glTF 2.0)
//   usdz()  iPhone and iPad, with AR Quick Look (a USD scene as text, in a zip that is not compressed)
import { crc32 } from 'node:zlib';

// The model with every corner once, in metres and with y up: that is what both want. A corner where two flat sides meet
// is there once for each side, so the edge stays sharp.
export function mesh({ corners, at, dir }, scale) {
  const seen = new Map(), points = [], normals = [], index = [];
  for (let i = 0; i < corners; i++) {
    const [x, y, z] = at.subarray(i * 3, i * 3 + 3).map(v => Math.round(v * scale * 100) / 100), n = dir.subarray(i * 3, i * 3 + 3);
    const key = [x, y, z, ...n.map(v => Math.round(v * 100))].join();
    if (!seen.has(key)) {
      seen.set(key, points.length);
      points.push([x / 1000, z / 1000, -y / 1000]);
      normals.push([n[0], n[2], -n[1]]);
    }
    index.push(seen.get(key));
    if (i % 3 === 2 && new Set(index.slice(-3)).size < 3) index.length -= 3; // so thin that nothing is left of it
  }
  const side = by => [0, 1, 2].map(k => points.reduce((v, p) => by(v, p[k]), points[0][k]));
  return { points, normals, index, low: side(Math.min), high: side(Math.max) };
}

// A colour of the style sheet (oklch) as the amounts of red, green and blue light.
export function light(l, c, h) {
  const a = c * Math.cos(h / 180 * Math.PI), b = c * Math.sin(h / 180 * Math.PI);
  const [L, M, S] = [l + .3963377774 * a + .2158037573 * b, l - .1055613458 * a - .0638541728 * b, l - .0894841775 * a - 1.291485548 * b].map(v => v ** 3);
  return [4.0767416621 * L - 3.3077115913 * M + .2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - .3413193965 * S, -.0041960863 * L - .7034186147 * M + 1.707614701 * S]
    .map(v => Math.round(Math.min(1, Math.max(0, v)) * 1e4) / 1e4);
}
const ROUGH = .55; // plastic out of a printer shines a little

export function glb({ points, normals, index, low, high }, name, color) {
  const small = (points.length < 65536 ? Uint16Array : Uint32Array).from(index), parts = [Float32Array.from(points.flat()), Float32Array.from(normals.flat()), small];
  const bytes = parts.map(p => Buffer.from(p.buffer)), full = bytes.map(b => Buffer.concat([b, Buffer.alloc(-b.length & 3)]));
  let from = 0;
  const views = full.map((b, i) => ({ buffer: 0, byteOffset: (from += b.length) - b.length, byteLength: bytes[i].length, target: i < 2 ? 34962 : 34963 }));
  const scene = {
    asset: { version: '2.0', generator: 'BlueGuardian AI' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name, mesh: 0 }],
    meshes: [{ name, primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    materials: [{ name: 'Plastic', pbrMetallicRoughness: { baseColorFactor: [...color, 1], metallicFactor: 0, roughnessFactor: ROUGH } }],
    accessors: [{ bufferView: 0, componentType: 5126, count: points.length, type: 'VEC3', min: low.map(Math.fround), max: high.map(Math.fround) },
      { bufferView: 1, componentType: 5126, count: points.length, type: 'VEC3' },
      { bufferView: 2, componentType: small.BYTES_PER_ELEMENT === 2 ? 5123 : 5125, count: index.length, type: 'SCALAR' }],
    bufferViews: views, buffers: [{ byteLength: from }],
  };
  const text = Buffer.from(JSON.stringify(scene)), json = Buffer.concat([text, Buffer.alloc(-text.length & 3, ' ')]);
  const head = Buffer.alloc(20), next = Buffer.alloc(8);
  head.write('glTF');
  [2, 28 + json.length + from, json.length].forEach((v, i) => head.writeUInt32LE(v, 4 + i * 4));
  head.write('JSON', 16);
  next.writeUInt32LE(from);
  next.write('BIN\0', 4);
  return Buffer.concat([head, json, next, ...full]);
}

export function usdz({ points, normals, index, low, high }, name, color) {
  const list = (rows, digits) => rows.map(p => `(${p.map(v => +v.toFixed(digits) || 0).join(', ')})`).join(', ');
  const file = Buffer.from(`#usda 1.0
(
    defaultPrim = "Model"
    metersPerUnit = 1
    upAxis = "Y"
)

def Xform "Model" (
    assetInfo = {
        string name = ${JSON.stringify(name)}
    }
    kind = "component"
)
{
    def Mesh "Print" (
        prepend apiSchemas = ["MaterialBindingAPI"]
    )
    {
        float3[] extent = [${list([low, high], 5)}]
        int[] faceVertexCounts = [${Array(index.length / 3).fill(3).join(', ')}]
        int[] faceVertexIndices = [${index.join(', ')}]
        rel material:binding = </Model/Plastic>
        normal3f[] normals = [${list(normals, 3)}] (
            interpolation = "vertex"
        )
        point3f[] points = [${list(points, 5)}]
        uniform token subdivisionScheme = "none"
    }

    def Material "Plastic"
    {
        token outputs:surface.connect = </Model/Plastic/Surface.outputs:surface>

        def Shader "Surface"
        {
            uniform token info:id = "UsdPreviewSurface"
            color3f inputs:diffuseColor = (${color.join(', ')})
            float inputs:metallic = 0
            float inputs:roughness = ${ROUGH}
            token outputs:surface
        }
    }
}
`);
  return zip('model.usda', file);
}

// One file in a zip, as it is: Quick Look reads it in place, so its first byte has to be at a multiple of 64.
function zip(name, file) {
  const local = Buffer.alloc(64), entry = Buffer.alloc(46 + name.length), end = Buffer.alloc(22), day = 1 | 1 << 5 | 45 << 9; // any date will do: 1 January 2025
  const common = [[20, 2], [0, 2], [0, 2], [0, 2], [day, 2], [crc32(file), 4], [file.length, 4], [file.length, 4], [name.length, 2]];
  const put = (to, at, values) => values.reduce((o, [v, size]) => to.writeUIntLE(v, o, size), at);
  put(local, 0, [[0x04034b50, 4], ...common, [64 - 30 - name.length, 2]]);
  local.write(name, 30);
  put(local, 30 + name.length, [[0x1986, 2], [64 - 34 - name.length, 2]]); // a filler, with the number that USD itself gives it
  put(entry, 0, [[0x02014b50, 4], [20, 2], ...common]);
  entry.write(name, 46);
  put(end, 0, [[0x06054b50, 4], [0, 4], [1, 2], [1, 2], [entry.length, 4], [64 + file.length, 4]]);
  return Buffer.concat([local, file, entry, end]);
}
