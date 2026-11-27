/**
 * Generates crisp PNG launcher icons for Android mipmap densities using pure Node zlib.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(w, h, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

function drawIconRGBA(size) {
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * 2 - 1;
      const ny = (y / size) * 2 - 1;
      const idx = (y * size + x) * 4;

      // Dark blue gradient rounded background
      const t = (x + y) / (2 * size);
      let r = Math.round(15 + t * 14);
      let g = Math.round(23 + t * 58);
      let b = Math.round(42 + t * 174);

      // Outer cube
      if (Math.abs(nx) <= 0.62 && Math.abs(ny) <= 0.62) {
        if (Math.abs(nx) >= 0.54 || Math.abs(ny) >= 0.54) {
          r = 7; g = 11; b = 20; // crisp dark outline
        } else {
          r = 125; g = 255; b = 0; // neon lime cube
        }
      }

      // Eyes & mouth in neon cyan
      const inLeftEye = nx >= -0.36 && nx <= -0.14 && ny >= -0.28 && ny <= -0.06;
      const inRightEye = nx >= 0.14 && nx <= 0.36 && ny >= -0.28 && ny <= -0.06;
      const inMouth = nx >= -0.36 && nx <= 0.36 && ny >= 0.14 && ny <= 0.32;
      if (inLeftEye || inRightEye || inMouth) {
        r = 0; g = 229; b = 255;
      }

      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      buf[idx + 3] = 255;
    }
  }
  return encodePNG(size, size, buf);
}

const resBase = path.resolve(import.meta.dirname, '..', 'android', 'app', 'src', 'main', 'res');
const densities = [
  ['mipmap-mdpi', 48],
  ['mipmap-hdpi', 72],
  ['mipmap-xhdpi', 96],
  ['mipmap-xxhdpi', 144],
  ['mipmap-xxxhdpi', 192],
];

for (const [dir, sz] of densities) {
  const outDir = path.join(resBase, dir);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'ic_launcher.png'), drawIconRGBA(sz));
}
console.log('Generated Android launcher icons for 5 densities.');
