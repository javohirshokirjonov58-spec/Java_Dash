/**
 * Extracts compact game object catalog, level assets, and font from OpenGD-main.
 * Run with: node tools/extract_opengd_data.mjs [path_to_OpenGD_main]
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const defaultOpenGD = 'C:/Users/user/.gemini/antigravity/brain/e7abdc6e-78e7-4628-a3cf-87a46a8b33b6/scratch/OpenGD-main';
const openGdRoot = process.argv[2] || defaultOpenGD;
const outRoot = path.resolve(import.meta.dirname, '..');

fs.mkdirSync(path.join(outRoot, 'assets', 'data'), { recursive: true });
fs.mkdirSync(path.join(outRoot, 'assets', 'fonts'), { recursive: true });

// Copy pusab.ttf and mainLevels.json
fs.copyFileSync(
  path.join(openGdRoot, 'Content', 'Custom', 'pusab.ttf'),
  path.join(outRoot, 'assets', 'fonts', 'pusab.ttf')
);
fs.copyFileSync(
  path.join(openGdRoot, 'Content', 'Custom', 'mainLevels.json'),
  path.join(outRoot, 'assets', 'data', 'mainLevels.json')
);

const mainLevels = JSON.parse(fs.readFileSync(path.join(openGdRoot, 'Content', 'Custom', 'mainLevels.json'), 'utf8'));
const objectJson = JSON.parse(fs.readFileSync(path.join(openGdRoot, 'Content', 'Custom', 'object.json'), 'utf8'));
const longCpp = fs.readFileSync(path.join(openGdRoot, 'Source', 'LongData.cpp'), 'utf8');

// Parse hitboxes: struct Hitbox { float h, w, x, y; };
const hbMap = {};
const hbMatch = longCpp.match(/_pHitboxes\s*=\s*[^;]+;/s)[0];
for (const m of hbMatch.matchAll(/\{(\d+),\s*\{([^}]+)\}\}/g)) {
  const [h, w, x, y] = m[2].split(',').map(Number);
  hbMap[+m[1]] = [w, h, x, y];
}

// Parse radius hitboxes
const radMap = {};
const radMatch = longCpp.match(/_pHitboxRadius\s*=\s*[^;]+;/s)[0];
for (const m of radMatch.matchAll(/\{(\d+),\s*([0-9.]+)\}/g)) {
  radMap[+m[1]] = +m[2];
}

// Parse block texture strings
const blkMap = {};
const blkMatch = longCpp.match(/_pBlocks\s*=\s*[^;]+;/s)[0];
for (const m of blkMatch.matchAll(/\{(\d+),\s*"([^"]+)"\}/g)) {
  blkMap[+m[1]] = m[2];
}

// Parse solid IDs
const solidsSet = new Set();
const solMatch = longCpp.match(/_pSolids\s*=\s*std::vector<int>\{([^}]+)\}/s)[1];
for (const m of solMatch.matchAll(/\d+/g)) solidsSet.add(+m[0]);

// Parse trigger IDs
const trigSet = new Set();
const trMatch = longCpp.match(/_pTriggers\s*=\s*std::vector<int>\{([^}]+)\}/s)[1];
for (const m of trMatch.matchAll(/\d+/g)) trigSet.add(+m[0]);

// Special non-object.json type overrides from GameObjectType enum & LongData
const explicitTypes = {
  // Rings / Orbs
  36: 11,   // Yellow jump ring
  141: 12,  // Pink jump ring
  84: 13,   // Blue gravity ring
  1022: 29, // Green gravity+jump ring
  1330: 32, // Black drop ring
  1333: 35, // Red jump ring
  1704: 37, // Green dash ring
  1751: 38, // Pink gravity dash ring
  1594: 36, // Custom ring
  // Portals missing in object.json
  747: 28,  // Teleport portal
  749: 28,  // Teleport exit portal
  // Coins / Collectibles
  142: 22,  // Secret coin
  1329: 31, // User coin
  1614: 30, // Small coin / collectible
  1275: 30, // Key collectible
  // Hazards missing in object.json
  918: 2,   // Beast monster 01
  1327: 2,  // Beast monster 02
  1328: 2,  // Beast monster 03
  1584: 2,  // Beast monster 04
  919: 2,   // Black sludge hazard
  // Special blocks (2.1 modifiers)
  1755: 40, // D block (wave safe)
  1813: 40, // J block (no auto-jump)
  1829: 40, // S block (stop dash)
  1859: 40, // H block (head safe)
  // Deco missing
  1615: 7,
};

// Collect all IDs used across mainLevels (except perf duplicate 22) + core catalog IDs
const allIds = new Set([
  ...Object.keys(blkMap).map(Number),
  ...Object.keys(hbMap).map(Number),
  ...Object.keys(explicitTypes).map(Number),
  ...trigSet,
]);

for (const k of Object.keys(mainLevels)) {
  if (k === '22') continue;
  const b64 = ('H4sIAAAAAAAAA' + mainLevels[k]).replace(/_/g, '/').replace(/-/g, '+');
  const txt = zlib.gunzipSync(Buffer.from(b64, 'base64')).toString('utf8');
  for (const p of txt.split(';').slice(1)) {
    const kv = p.split(',');
    for (let i = 0; i < kv.length - 1; i += 2) {
      if (kv[i] === '1') {
        allIds.add(+kv[i + 1]);
        break;
      }
    }
  }
}

const catalog = {};
for (const id of [...allIds].sort((a, b) => a - b)) {
  const oj = objectJson[id];
  const tex = blkMap[id] || (oj?.texture_name ? oj.texture_name.replace(/\.png$/, '') : '');
  let t = explicitTypes[id] ?? oj?.object_type;
  if (t === undefined) {
    if (trigSet.has(id)) t = 40;
    else if (solidsSet.has(id)) t = 0;
    else if (tex.includes('spike') || tex.includes('pit') || tex.includes('sawblade') || tex.includes('blade')) t = 2;
    else t = 7;
  }
  // Note: OpenGD object.json sets some brick solids as type 21
  if (t === 21 || solidsSet.has(id)) {
    if (t !== 25) t = 0;
  }
  // Fake spikes / invisible deco
  const entry = { t };
  if (tex) entry.tex = tex;
  if (hbMap[id]) entry.hb = hbMap[id];
  else if (t === 0 || t === 25) entry.hb = [30, 30, -15, -15];
  else if (t === 22 || t === 31) entry.hb = [28, 28, -14, -14];

  if (radMap[id]) entry.r = radMap[id];
  if (trigSet.has(id)) entry.trig = 1;
  if (oj?.default_primary_channel !== undefined && oj.default_primary_channel !== -1) {
    entry.c1 = oj.default_primary_channel;
  }
  if (oj?.default_secondary_channel !== undefined && oj.default_secondary_channel !== -1) {
    entry.c2 = oj.default_secondary_channel;
  }
  if (oj?.default_z_layer !== undefined) entry.zl = oj.default_z_layer;
  if (oj?.default_z_order !== undefined) entry.zo = oj.default_z_order;
  if (oj?.color_channel) entry.ch = oj.color_channel === 'base' ? 0 : oj.color_channel === 'detail' ? 1 : 2;
  if (id >= 515 && id <= 640) entry.inv = 1; // OpenGD 3D invisible lines
  if ([146, 147, 204, 205, 206, 673, 674, 1340, 1343].includes(id)) entry.invisObj = 1;

  catalog[id] = entry;
}

fs.writeFileSync(path.join(outRoot, 'assets', 'data', 'objectCatalog.json'), JSON.stringify(catalog));
const sizeKB = (fs.statSync(path.join(outRoot, 'assets', 'data', 'objectCatalog.json')).size / 1024).toFixed(1);
console.log(`Generated objectCatalog.json with ${Object.keys(catalog).length} objects (${sizeKB} KB)`);
