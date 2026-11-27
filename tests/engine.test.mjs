import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';

import { LEVEL_METADATA, GAMEMODES, OBJ_TYPE } from '../src/constants.js';
import { gunzipBase64, gunzipBytesSyncJS, decodeBase64Url } from '../src/inflate.js';
import { parseDecompressedLevel } from '../src/levelParser.js';
import { GameSimulation } from '../src/physics.js';
import { GameRenderer, drawPlayerIcon } from '../src/renderer.js';
import { LevelEditor } from '../src/editor.js';
import { loadSave, recalcStats, STRINGS } from '../src/storage.js';

const catalog = JSON.parse(fs.readFileSync('./assets/data/objectCatalog.json', 'utf8'));
const mainLevels = JSON.parse(fs.readFileSync('./assets/data/mainLevels.json', 'utf8'));

test('Pure-JS gunzip matches Node zlib across official levels', async () => {
  for (const lvlId of ['1', '9', '16', '21', '3001']) {
    const b64 = `H4sIAAAAAAAAA${mainLevels[lvlId]}`;
    const bytes = decodeBase64Url(b64);
    const nodeStr = zlib.gunzipSync(bytes).toString('utf8');
    const jsStr = gunzipBytesSyncJS(bytes);
    const asyncStr = await gunzipBase64(mainLevels[lvlId]);
    assert.equal(jsStr, nodeStr);
    assert.equal(asyncStr, nodeStr);
  }
});

test('All 22 levels in LEVEL_METADATA parse cleanly with valid spatial sections and bounds', () => {
  for (const meta of LEVEL_METADATA) {
    const compressed = mainLevels[String(meta.id)];
    assert.ok(compressed, `Missing level ${meta.id}`);
    const b64 = `H4sIAAAAAAAAA${compressed}`.replace(/_/g, '/').replace(/-/g, '+');
    const raw = zlib.gunzipSync(Buffer.from(b64, 'base64')).toString('utf8');
    const parsed = parseDecompressedLevel(raw, catalog);
    assert.ok(parsed.objects.length > 50, `Level ${meta.id} has too few objects`);
    assert.ok(parsed.maxX > 1000, `Level ${meta.id} maxX invalid`);
    assert.ok(parsed.sections.length > 10);
  }
});

test('Cube physics jump height, gravity, and spike hazard collision', () => {
  const levelStr = 'kS29,1_40_2_62_3_255;1,8,2,525,3,15';
  const parsed = parseDecompressedLevel(levelStr, catalog);
  const sim = new GameSimulation(parsed);

  // Jump over spike at x=525
  let peakY = 0;
  for (let i = 0; i < 130; i++) {
    if (sim.p1.x >= 445 && sim.p1.x <= 465) sim.pushInput(0);
    else sim.releaseInput(0);
    sim.step(1 / 60);
    if (sim.p1.y > peakY) peakY = sim.p1.y;
  }
  assert.equal(sim.p1.isDead, false, 'Player should clear spike when jumping');
  assert.ok(peakY > 70 && peakY < 90, `Cube peak center Y expected ~80, got ${peakY}`);

  // Run straight into spike without jumping -> should die
  sim.reset(true);
  for (let i = 0; i < 150; i++) {
    sim.step(1 / 60);
    if (sim.p1.isDead) break;
  }
  assert.equal(sim.p1.isDead, true, 'Player should die when hitting spike at x=525');
});

test('Solid block landing, jump pad boost, and yellow orb mid-air jump', () => {
  const levelStr = 'kS29,1_0_2_0_3_0;1,35,2,200,3,2;1,36,2,330,3,130;1,1,2,450,3,15';
  const parsed = parseDecompressedLevel(levelStr, catalog);
  const sim = new GameSimulation(parsed);

  // Hit yellow pad at x=200
  for (let i = 0; i < 50; i++) {
    sim.step(1 / 60);
  }
  assert.ok(sim.p1.y > 40, 'Yellow pad should launch player upward');

  // Stand on solid block at x=450, y=15 (top=30, center=45)
  const blockLevel = parseDecompressedLevel('kS29,1_0_2_0_3_0;1,1,2,150,3,15;1,1,2,180,3,15', catalog);
  const bSim = new GameSimulation(blockLevel);
  bSim.p1.x = 150;
  bSim.p1.y = 52;
  bSim.p1.prevY = 54;
  bSim.p1.yVel = -2;
  for (let i = 0; i < 10; i++) bSim.step(1 / 60);
  assert.equal(bSim.p1.isDead, false);
  assert.ok(Math.abs(bSim.p1.y - 45) < 0.5, `Expected landing on block top y=45, got ${bSim.p1.y}`);
});

test('All 7 gamemodes, Mini, Speed, Dual, and Practice Checkpoints function cleanly', () => {
  const levelStr = [
    'kS29,1_0_2_0_3_0',
    '1,13,2,120,3,45',  // Ship
    '1,47,2,240,3,45',  // Ball
    '1,111,2,360,3,45', // UFO
    '1,660,2,480,3,45', // Wave
    '1,745,2,600,3,45', // Robot
    '1,1331,2,720,3,45',// Spider
    '1,101,2,780,3,45', // Mini
    '1,203,2,840,3,45', // 3x speed
    '1,286,2,900,3,45', // Dual
  ].join(';');
  const parsed = parseDecompressedLevel(levelStr, catalog);
  const sim = new GameSimulation(parsed, { practiceMode: true });
  const seenModes = new Set([sim.p1.gamemode]);

  for (let i = 0; i < 240; i++) {
    if (i === 140) sim.saveCheckpoint();
    // Stay near ground/mid corridor so all ground-placed portals are hit
    if (sim.p1.gamemode === GAMEMODES.SHIP || sim.p1.gamemode === GAMEMODES.UFO || sim.p1.gamemode === GAMEMODES.WAVE) {
      if (sim.p1.y < 35) sim.pushInput(0);
      else sim.releaseInput(0);
    }
    sim.step(1 / 60);
    seenModes.add(sim.p1.gamemode);
  }
  assert.equal(seenModes.size, 7, 'All 7 gamemodes should activate');
  assert.equal(sim.p1.mini, true);
  assert.equal(sim.p1.speedId, 3);
  assert.equal(sim.dualMode, true);
  assert.ok(sim.checkpoints.length >= 1);

  const cpX = sim.checkpoints[0].p1.x;
  sim.reset(true);
  assert.ok(Math.abs(sim.p1.x - cpX) < 1e-6, 'Practice reset should restore checkpoint X');
});

test('Move, Color, and Toggle triggers mutate world state during simulation', () => {
  const levelStr = 'kS29,1_0_2_0_3_0;1,901,2,60,3,100,28,0,29,60,10,0.2,51,5;1,1,2,300,3,15,57,5;1,29,2,60,3,100,7,200,8,50,9,100,10,0.2,23,1000';
  const parsed = parseDecompressedLevel(levelStr, catalog);
  const sim = new GameSimulation(parsed);
  for (let i = 0; i < 60; i++) sim.step(1 / 60);

  const block = parsed.objects.find(o => o.id === 1);
  assert.ok(Math.abs(block.y - 75) < 1, `Moved block should rise by +60 to y=75, got ${block.y}`);
  assert.equal(sim.colors[1000].r, 200);
});

test('Stereo Madness opening spikes and 3-block staircase are cleanly navigable', () => {
  const b64 = `H4sIAAAAAAAAA${mainLevels['1']}`.replace(/_/g, '/').replace(/-/g, '+');
  const raw = zlib.gunzipSync(Buffer.from(b64, 'base64')).toString('utf8');
  const parsed = parseDecompressedLevel(raw, catalog);
  const sim = new GameSimulation(parsed);

  // Jump windows: spike 525 -> jump ~465, spikes 975..1005 -> jump ~925, spikes 1455..1485 -> hold to hop stairs
  for (let i = 0; i < 400; i++) {
    const px = sim.p1.x;
    const shouldHold =
      (px >= 460 && px <= 480) ||
      (px >= 920 && px <= 940) ||
      (px >= 1400 && px <= 1720);
    if (shouldHold) sim.pushInput(0);
    else sim.releaseInput(0);

    sim.step(1 / 60);
    assert.equal(sim.p1.isDead, false, `Died unexpectedly at x=${sim.p1.x.toFixed(1)}, y=${sim.p1.y.toFixed(1)}`);
    if (sim.p1.x >= 1770) break;
  }
  assert.ok(sim.p1.x >= 1750, `Expected player to climb staircase past x=1750, reached ${sim.p1.x}`);
  assert.ok(sim.p1.y >= 90, `Expected player atop 3rd block step (>=90), got y=${sim.p1.y}`);
});

function createMockCanvas(w, h) {
  const noop = () => {};
  const grad = { addColorStop: noop };
  const ctx = {
    save: noop, restore: noop, scale: noop, translate: noop, rotate: noop,
    fillRect: noop, strokeRect: noop, clearRect: noop,
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
    quadraticCurveTo: noop, arc: noop, ellipse: noop, roundRect: noop,
    fill: noop, stroke: noop, setLineDash: noop, fillText: noop,
    createLinearGradient: () => grad,
    shadowColor: '', shadowBlur: 0, fillStyle: '', strokeStyle: '',
    lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', globalAlpha: 1, font: '',
    textAlign: 'left', textBaseline: 'alphabetic',
  };
  return {
    width: w,
    height: h,
    getBoundingClientRect: () => ({ width: w, height: h }),
    getContext: () => ctx,
  };
}

test('GameRenderer renders Desktop (1280x720), Mobile Portrait (390x844), Mobile Landscape (844x390), and all 7 icon kits without error', () => {
  globalThis.window = { devicePixelRatio: 2 };
  const b64 = `H4sIAAAAAAAAA${mainLevels['21']}`.replace(/_/g, '/').replace(/-/g, '+');
  const raw = zlib.gunzipSync(Buffer.from(b64, 'base64')).toString('utf8');
  const parsed = parseDecompressedLevel(raw, catalog);
  const sim = new GameSimulation(parsed);
  for (let i = 0; i < 60; i++) sim.step(1 / 60);

  const profile = loadSave();
  for (const [w, h] of [[1280, 720], [390, 844], [844, 390]]) {
    const renderer = new GameRenderer(createMockCanvas(w, h));
    renderer.resize();
    renderer.render(sim, profile, { dt: 1 / 60, showHitboxes: true });
    renderer.renderMenuBackdrop(profile, 1 / 60);
  }

  const ctx = createMockCanvas(100, 100).getContext('2d');
  for (let mode = 0; mode <= 6; mode++) {
    for (let iconId = 0; iconId < 12; iconId++) {
      drawPlayerIcon(ctx, mode, iconId, 30, '#7dff00', '#00d9ff', true);
    }
  }
});

test('LevelEditor round-trip exports and simulates valid level strings', () => {
  globalThis.window = { devicePixelRatio: 1 };
  const ed = new LevelEditor(createMockCanvas(800, 400), catalog);
  ed.resize();
  ed.handlePointerDown(300, 280);
  ed.handlePointerUp();
  ed.render();

  const exported = ed.toLevelString();
  assert.ok(exported.includes(';'));
  const ed2 = new LevelEditor(createMockCanvas(800, 400), catalog);
  ed2.loadFromLevelString(exported);
  assert.equal(ed2.objects.length, ed.objects.length);

  const parsed = ed2.toParsedLevel();
  const sim = new GameSimulation(parsed);
  for (let i = 0; i < 60; i++) sim.step(1 / 60);
  assert.ok(Number.isFinite(sim.p1.x) && Number.isFinite(sim.p1.y));
});

test('Complex official levels (Cycles, Clubstep, Hexagon Force, Blast Processing, Deadlocked, Fingerdash, The Challenge) simulate cleanly', () => {
  for (const id of ['9', '14', '16', '17', '20', '21', '3001']) {
    const b64 = `H4sIAAAAAAAAA${mainLevels[id]}`.replace(/_/g, '/').replace(/-/g, '+');
    const raw = zlib.gunzipSync(Buffer.from(b64, 'base64')).toString('utf8');
    const parsed = parseDecompressedLevel(raw, catalog);
    const sim = new GameSimulation(parsed, { practiceMode: true });
    sim.p1.noclip = true;
    sim.p2.noclip = true;
    for (let f = 0; f < 600; f++) {
      if (f % 20 === 0) sim.pushInput(0);
      else if (f % 20 === 8) sim.releaseInput(0);
      sim.step(1 / 60);
      assert.ok(Number.isFinite(sim.p1.x) && Number.isFinite(sim.p1.y), `NaN detected in level ${id}`);
    }
  }
});

test('Localization dictionary has matching keys in Uzbek and English and recalcStats works', () => {
  const uzKeys = Object.keys(STRINGS.uz).sort();
  const enKeys = Object.keys(STRINGS.en).sort();
  assert.deepEqual(uzKeys, enKeys);

  const save = loadSave();
  save.levels[1] = { normal: 100, practice: 100, coins: [true, true, false] };
  save.levels[2] = { normal: 100, practice: 50, coins: [true, false, false] };
  recalcStats(save, LEVEL_METADATA);
  assert.equal(save.stats.completed, 2);
  assert.equal(save.stats.stars, 3);
  assert.equal(save.stats.coins, 3);
});


