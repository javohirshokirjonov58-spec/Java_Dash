/**
 * Cross-platform gzip decompression for Geometry Dash level strings.
 * Works in browser (DecompressionStream + pure-JS RFC1951 fallback) and Node.js.
 */

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const BASE64_LOOKUP = new Uint8Array(256);
BASE64_LOOKUP.fill(255);
for (let i = 0; i < BASE64_CHARS.length; i++) {
  BASE64_LOOKUP[BASE64_CHARS.charCodeAt(i)] = i;
}

export function decodeBase64Url(str) {
  let clean = str.replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '');
  while (clean.length % 4 !== 0) clean += '=';

  const len = clean.length;
  let pad = 0;
  if (clean[len - 1] === '=') pad++;
  if (clean[len - 2] === '=') pad++;

  const outLen = (len / 4) * 3 - pad;
  const bytes = new Uint8Array(outLen);
  let p = 0;

  for (let i = 0; i < len; i += 4) {
    const a = BASE64_LOOKUP[clean.charCodeAt(i)];
    const b = BASE64_LOOKUP[clean.charCodeAt(i + 1)];
    const c = clean[i + 2] === '=' ? 0 : BASE64_LOOKUP[clean.charCodeAt(i + 2)];
    const d = clean[i + 3] === '=' ? 0 : BASE64_LOOKUP[clean.charCodeAt(i + 3)];
    const triplet = (a << 18) | (b << 12) | (c << 6) | d;
    if (p < outLen) bytes[p++] = (triplet >> 16) & 0xff;
    if (p < outLen) bytes[p++] = (triplet >> 8) & 0xff;
    if (p < outLen) bytes[p++] = triplet & 0xff;
  }
  return bytes;
}

// Pure-JS RFC 1951 deflate decompressor (fallback for browsers without DecompressionStream)
const LEN_BASE = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31,
  35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258,
];
const LEN_EXTRA = [
  0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2,
  3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0,
];
const DIST_BASE = [
  1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193,
  257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577,
];
const DIST_EXTRA = [
  0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6,
  7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13,
];
const CL_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

function buildHuffman(lengths) {
  let maxBits = 0;
  for (let i = 0; i < lengths.length; i++) {
    if (lengths[i] > maxBits) maxBits = lengths[i];
  }
  const counts = new Int32Array(maxBits + 1);
  for (let i = 0; i < lengths.length; i++) {
    if (lengths[i] > 0) counts[lengths[i]]++;
  }
  const nextCode = new Int32Array(maxBits + 1);
  let code = 0;
  for (let bits = 1; bits <= maxBits; bits++) {
    code = (code + counts[bits - 1]) << 1;
    nextCode[bits] = code;
  }
  const table = new Map();
  for (let sym = 0; sym < lengths.length; sym++) {
    const len = lengths[sym];
    if (len > 0) {
      const c = nextCode[len]++;
      table.set((len << 16) | c, sym);
    }
  }
  return { table, maxBits };
}

function inflateRawJS(src, startOffset) {
  let bytePos = startOffset;
  let bitBuf = 0;
  let bitCnt = 0;

  const ensureBits = (n) => {
    while (bitCnt < n) {
      bitBuf |= (src[bytePos++] || 0) << bitCnt;
      bitCnt += 8;
    }
  };

  const readBits = (n) => {
    ensureBits(n);
    const v = bitBuf & ((1 << n) - 1);
    bitBuf >>>= n;
    bitCnt -= n;
    return v;
  };

  const readSym = ({ table, maxBits }) => {
    let code = 0;
    for (let len = 1; len <= maxBits; len++) {
      code = (code << 1) | readBits(1);
      const sym = table.get((len << 16) | code);
      if (sym !== undefined) return sym;
    }
    throw new Error('Invalid Huffman code in gzip stream');
  };

  const fixedLitLens = new Uint8Array(288);
  fixedLitLens.fill(8, 0, 144);
  fixedLitLens.fill(9, 144, 256);
  fixedLitLens.fill(7, 256, 280);
  fixedLitLens.fill(8, 280, 288);
  const fixedLitTree = buildHuffman(fixedLitLens);

  const fixedDistLens = new Uint8Array(32);
  fixedDistLens.fill(5);
  const fixedDistTree = buildHuffman(fixedDistLens);

  let out = new Uint8Array(src.length * 4);
  let outLen = 0;
  const pushByte = (b) => {
    if (outLen >= out.length) {
      const next = new Uint8Array(out.length * 2);
      next.set(out);
      out = next;
    }
    out[outLen++] = b;
  };

  let bfinal = 0;
  while (!bfinal) {
    bfinal = readBits(1);
    const btype = readBits(2);
    if (btype === 0) {
      bitBuf = 0;
      bitCnt = 0;
      const len = src[bytePos] | (src[bytePos + 1] << 8);
      bytePos += 4;
      for (let i = 0; i < len; i++) pushByte(src[bytePos++]);
    } else {
      let litTree = fixedLitTree;
      let distTree = fixedDistTree;
      if (btype === 2) {
        const hlit = readBits(5) + 257;
        const hdist = readBits(5) + 1;
        const hclen = readBits(4) + 4;
        const clLens = new Uint8Array(19);
        for (let i = 0; i < hclen; i++) clLens[CL_ORDER[i]] = readBits(3);
        const clTree = buildHuffman(clLens);
        const total = hlit + hdist;
        const lens = new Uint8Array(total);
        let idx = 0;
        while (idx < total) {
          const sym = readSym(clTree);
          if (sym < 16) {
            lens[idx++] = sym;
          } else {
            let rep = 0;
            let val = 0;
            if (sym === 16) {
              val = lens[idx - 1];
              rep = 3 + readBits(2);
            } else if (sym === 17) {
              rep = 3 + readBits(3);
            } else {
              rep = 11 + readBits(7);
            }
            while (rep-- > 0) lens[idx++] = val;
          }
        }
        litTree = buildHuffman(lens.subarray(0, hlit));
        distTree = buildHuffman(lens.subarray(hlit));
      }
      while (true) {
        const sym = readSym(litTree);
        if (sym < 256) {
          pushByte(sym);
        } else if (sym === 256) {
          break;
        } else {
          const lIdx = sym - 257;
          const length = LEN_BASE[lIdx] + readBits(LEN_EXTRA[lIdx]);
          const dSym = readSym(distTree);
          const dist = DIST_BASE[dSym] + readBits(DIST_EXTRA[dSym]);
          for (let i = 0; i < length; i++) {
            pushByte(out[outLen - dist]);
          }
        }
      }
    }
  }

  return out.subarray(0, outLen);
}

export function gunzipBytesSyncJS(bytes) {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) {
    throw new Error('Not a valid gzip stream');
  }
  const flg = bytes[3];
  let offset = 10;
  if (flg & 0x04) {
    const xlen = bytes[offset] | (bytes[offset + 1] << 8);
    offset += 2 + xlen;
  }
  if (flg & 0x08) {
    while (bytes[offset++] !== 0) {}
  }
  if (flg & 0x10) {
    while (bytes[offset++] !== 0) {}
  }
  if (flg & 0x02) offset += 2;
  const raw = inflateRawJS(bytes, offset);
  return new TextDecoder().decode(raw);
}

export async function gunzipBase64(b64Str) {
  const fullB64 = b64Str.startsWith('H4sI') ? b64Str : `H4sIAAAAAAAAA${b64Str}`;
  const bytes = decodeBase64Url(fullB64);

  if (typeof DecompressionStream !== 'undefined') {
    try {
      const ds = new DecompressionStream('gzip');
      const stream = new Blob([bytes]).stream().pipeThrough(ds);
      const text = await new Response(stream).text();
      return text;
    } catch {
      // Fallback below
    }
  }
  return gunzipBytesSyncJS(bytes);
}
