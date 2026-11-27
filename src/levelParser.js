/**
 * Geometry Dash / OpenGD level string parser.
 * Converts compressed or raw GD level strings into structured objects, color channels,
 * triggers, groups, rotated hitboxes, slope geometry, and 100-unit spatial buckets.
 */
import { gunzipBase64 } from './inflate.js';
import { OBJ_TYPE } from './constants.js';

function parseColorChannelString(str, target = {}) {
  const parts = str.split('_');
  const ch = {
    r: target.r ?? 255,
    g: target.g ?? 255,
    b: target.b ?? 255,
    opacity: target.opacity ?? 1,
    blending: target.blending ?? false,
    copyId: target.copyId ?? -1,
    id: target.id ?? 0,
    hsv: target.hsv ?? null,
  };
  for (let i = 0; i < parts.length - 1; i += 2) {
    const k = +parts[i];
    const v = parts[i + 1];
    switch (k) {
      case 1: ch.r = +v; break;
      case 2: ch.g = +v; break;
      case 3: ch.b = +v; break;
      case 5: ch.blending = +v === 1; break;
      case 6: ch.id = +v; break;
      case 7: ch.opacity = +v; break;
      case 9: ch.copyId = +v; break;
      case 10: {
        const hsv = v.split('a').map(Number);
        ch.hsv = { h: hsv[0] || 0, s: hsv[1] ?? 1, v: hsv[2] ?? 1, sc: hsv[3] || 0, vc: hsv[4] || 0 };
        break;
      }
    }
  }
  return ch;
}

function parseHSV(str) {
  const p = str.split('a').map(Number);
  return { h: p[0] || 0, s: p[1] ?? 1, v: p[2] ?? 1, sc: p[3] || 0, vc: p[4] || 0 };
}

/**
 * Computes transformed axis-aligned bounding box from OpenGD hitbox [w, h, ox, oy]
 * centered at (cx, cy) with GD clockwise rotation (deg), flipX, flipY, and scale.
 */
export function computeWorldBounds(cx, cy, hb, rotDeg, flipX, flipY, scaleX, scaleY) {
  if (!hb) return null;
  const [w, h, ox, oy] = hb;
  const sx = scaleX * (flipX ? -1 : 1);
  const sy = scaleY * (flipY ? -1 : 1);
  const rad = (-rotDeg * Math.PI) / 180; // GD rot is clockwise in Y-up space
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const corners = [
    [ox, oy],
    [ox + w, oy],
    [ox + w, oy + h],
    [ox, oy + h],
  ];

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < 4; i++) {
    const lx = corners[i][0] * sx;
    const ly = corners[i][1] * sy;
    const wx = cx + lx * cos - ly * sin;
    const wy = cy + lx * sin + ly * cos;
    if (wx < minX) minX = wx;
    if (wy < minY) minY = wy;
    if (wx > maxX) maxX = wx;
    if (wy > maxY) maxY = wy;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

/**
 * Computes slope triangle orientation in Y-up world coordinates.
 * Base GD slope (rot=0, flipX=false, flipY=false):
 *   A = bottom-left (-w/2, -h/2)
 *   B = bottom-right (+w/2, -h/2)  (90-deg corner)
 *   C = top-right (+w/2, +h/2)
 */
export function computeSlopeInfo(cx, cy, hb, rotDeg, flipX, flipY, scaleX, scaleY) {
  const [w, h] = hb || [30, 30];
  const hw = (w * scaleX) / 2;
  const hh = (h * scaleY) / 2;
  const sx = flipX ? -1 : 1;
  const sy = flipY ? -1 : 1;
  const rad = (-rotDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const xf = (lx, ly) => {
    const fx = lx * sx;
    const fy = ly * sy;
    return [cx + fx * cos - fy * sin, cy + fx * sin + fy * cos];
  };

  // Base right triangle: p1=(minX,minY), corner=(maxX,minY), p2=(maxX,maxY)
  const p1 = xf(-hw, -hh);
  const corner = xf(hw, -hh);
  const p2 = xf(hw, hh);

  // Determine bounding box
  const minX = Math.min(p1[0], corner[0], p2[0]);
  const maxX = Math.max(p1[0], corner[0], p2[0]);
  const minY = Math.min(p1[1], corner[1], p2[1]);
  const maxY = Math.max(p1[1], corner[1], p2[1]);

  // Determine whether the solid triangle sits at bottom (floor ramp) or top (ceiling ramp),
  // and whether the diagonal goes up-right or down-right.
  // Check vertical center of mass of the triangle relative to bbox center:
  const triCenterY = (p1[1] + corner[1] + p2[1]) / 3;
  const boxCenterY = (minY + maxY) / 2;
  const isFloor = triCenterY < boxCenterY;

  // Hypotenuse endpoints are p1 and p2
  const leftEnd = p1[0] <= p2[0] ? p1 : p2;
  const rightEnd = p1[0] <= p2[0] ? p2 : p1;
  const dy = rightEnd[1] - leftEnd[1]; // >0 = rising left-to-right, <0 = falling

  return {
    verts: [p1, corner, p2],
    minX,
    minY,
    maxX,
    maxY,
    isFloor,
    rising: dy > 0,
    leftEnd,
    rightEnd,
    slopeRatio: (rightEnd[1] - leftEnd[1]) / Math.max(1e-4, rightEnd[0] - leftEnd[0]),
  };
}

export function sectionForPos(x) {
  const s = Math.floor(x / 100);
  return s < 0 ? 0 : s;
}

export async function decodeLevelString(rawOrCompressed) {
  if (!rawOrCompressed) return '';
  const trimmed = rawOrCompressed.trim();
  if (trimmed.startsWith('kS') || trimmed.startsWith('kA') || trimmed.includes(';')) {
    return trimmed;
  }
  return gunzipBase64(trimmed);
}

export function parseDecompressedLevel(levelStr, objectCatalog) {
  const segments = levelStr.split(';');
  const headerParts = (segments[0] || '').split(',');

  const settings = {
    gamemode: 0,
    mini: false,
    dual: false,
    twoPlayer: false,
    flipGravity: false,
    speed: 0,
    songOffset: 0,
    bgId: 1,
    groundId: 1,
  };

  const colorChannels = {
    1000: { r: 40, g: 125, b: 255, opacity: 1, blending: false, copyId: -1 },
    1001: { r: 0, g: 102, b: 255, opacity: 1, blending: false, copyId: -1 },
    1002: { r: 255, g: 255, b: 255, opacity: 1, blending: true, copyId: -1 },
    1003: { r: 255, g: 255, b: 255, opacity: 1, blending: false, copyId: -1 },
    1004: { r: 255, g: 255, b: 255, opacity: 1, blending: false, copyId: -1 },
    1005: { r: 125, g: 255, b: 0, opacity: 1, blending: true, copyId: -1 },
    1006: { r: 0, g: 255, b: 255, opacity: 1, blending: true, copyId: -1 },
    1009: { r: 0, g: 90, b: 230, opacity: 1, blending: false, copyId: -1 },
    1010: { r: 0, g: 0, b: 0, opacity: 1, blending: false, copyId: -1 },
    1011: { r: 255, g: 255, b: 255, opacity: 1, blending: false, copyId: -1 },
    1012: { r: 255, g: 255, b: 255, opacity: 1, blending: false, copyId: -1 },
  };

  const setRGB = (id, comp, val) => {
    if (!colorChannels[id]) colorChannels[id] = { r: 255, g: 255, b: 255, opacity: 1, blending: false, copyId: -1 };
    colorChannels[id][comp] = +val;
  };

  for (let i = 0; i < headerParts.length - 1; i += 2) {
    const k = headerParts[i];
    const v = headerParts[i + 1];
    switch (k) {
      case 'kS1': setRGB(1000, 'r', v); break;
      case 'kS2': setRGB(1000, 'g', v); break;
      case 'kS3': setRGB(1000, 'b', v); break;
      case 'kS4': setRGB(1001, 'r', v); break;
      case 'kS5': setRGB(1001, 'g', v); break;
      case 'kS6': setRGB(1001, 'b', v); break;
      case 'kS29': colorChannels[1000] = parseColorChannelString(v, colorChannels[1000]); break;
      case 'kS30': colorChannels[1001] = parseColorChannelString(v, colorChannels[1001]); break;
      case 'kS31': colorChannels[1002] = parseColorChannelString(v, colorChannels[1002]); break;
      case 'kS32': colorChannels[1004] = parseColorChannelString(v, colorChannels[1004]); break;
      case 'kS37': colorChannels[1003] = parseColorChannelString(v, colorChannels[1003]); break;
      case 'kS38': {
        for (const chunk of v.split('|')) {
          if (!chunk) continue;
          const ch = parseColorChannelString(chunk);
          if (ch.id) colorChannels[ch.id] = ch;
        }
        break;
      }
      case 'kA2': settings.gamemode = +v || 0; break;
      case 'kA3': settings.mini = +v === 1; break;
      case 'kA4': settings.speed = +v || 0; break;
      case 'kA6': settings.bgId = +v || 1; break;
      case 'kA7': settings.groundId = +v || 1; break;
      case 'kA8': settings.dual = +v === 1; break;
      case 'kA10': settings.twoPlayer = +v === 1; break;
      case 'kA11': settings.flipGravity = +v === 1; break;
      case 'kA13': settings.songOffset = +v || 0; break;
    }
  }

  const objects = [];
  const triggers = [];
  const groups = new Map();
  let maxX = 570;

  for (let s = 1; s < segments.length; s++) {
    const rawObj = segments[s];
    if (!rawObj) continue;
    const props = rawObj.split(',');
    let id = 0;
    let x = 0, y = 0;
    let flipX = false, flipY = false, rot = 0;
    let scale = 1;
    let mainColorId = null, secColorId = null;
    let zLayer = null, zOrder = null;
    let objGroups = null;
    let dontTransform = false;
    let mainHsv = null, secHsv = null;

    // Trigger-specific
    let r = 255, g = 255, b = 255, duration = 0.5, opacity = 1, blending = false;
    let targetColorId = 0, copiedColorId = -1, targetGroupId = 0;
    let offsetX = 0, offsetY = 0, easing = 0, easeRate = 2;
    let fadeIn = 0, hold = 0, fadeOut = 0, pulseMode = 0, pulseType = 0;
    let activateGroup = false, spawnTriggered = false, spawnDelay = 0, multiTriggered = false;
    let mainOnly = false, detailOnly = false;
    let teleportYOffset = 0, teleportSmooth = false;
    let rotDeg = 0, lockRotation = false;
    let shakeStrength = 0, shakeInterval = 0;

    for (let i = 0; i < props.length - 1; i += 2) {
      const k = +props[i];
      const v = props[i + 1];
      switch (k) {
        case 1: id = +v; break;
        case 2: x = +v; break;
        case 3: y = +v; break;
        case 4: flipX = +v === 1; break;
        case 5: flipY = +v === 1; break;
        case 6: rot = +v; break;
        case 7: r = +v; break;
        case 8: g = +v; break;
        case 9: b = +v; break;
        case 10: duration = +v; break;
        case 17: blending = +v === 1; break;
        case 21: mainColorId = +v; break;
        case 22: secColorId = +v; break;
        case 23: targetColorId = +v; break;
        case 24: zLayer = +v; break;
        case 25: zOrder = +v; break;
        case 28: offsetX = +v; break;
        case 29: offsetY = +v; break;
        case 30: easing = +v; break;
        case 32: scale = +v || 1; break;
        case 35: opacity = +v; break;
        case 43: mainHsv = parseHSV(v); break;
        case 44: secHsv = parseHSV(v); break;
        case 45: fadeIn = +v; break;
        case 46: hold = +v; break;
        case 47: fadeOut = +v; break;
        case 48: pulseMode = +v; break;
        case 49: mainHsv = parseHSV(v); break;
        case 50: copiedColorId = +v; break;
        case 51: targetGroupId = +v; break;
        case 52: pulseType = +v; break;
        case 54: teleportYOffset = +v; break;
        case 55: teleportSmooth = +v === 1; break;
        case 56: activateGroup = +v === 1; break;
        case 57: {
          objGroups = v.split('.').map(Number).filter(n => !Number.isNaN(n) && n > 0);
          break;
        }
        case 62: spawnTriggered = +v === 1; break;
        case 63: spawnDelay = +v; break;
        case 64:
        case 67: dontTransform = true; break;
        case 65: mainOnly = +v === 1; break;
        case 66: detailOnly = +v === 1; break;
        case 68: rotDeg = +v; break;
        case 70: lockRotation = +v === 1; break;
        case 75: shakeStrength = +v; break;
        case 84: shakeInterval = +v; break;
        case 85: easeRate = +v || 2; break;
        case 87: multiTriggered = +v === 1; break;
      }
    }

    if (!id) continue;
    const def = objectCatalog[id] || { t: OBJ_TYPE.DECO };
    const type = def.t;
    const isTrigger = !!def.trig;

    if (!isTrigger && x > maxX && type !== OBJ_TYPE.DECO) {
      maxX = x;
    }

    const obj = {
      uid: objects.length,
      id,
      type,
      tex: def.tex || '',
      startX: x,
      startY: y,
      x,
      y,
      rot,
      flipX,
      flipY,
      scale,
      zLayer: zLayer ?? def.zl ?? 5,
      zOrder: zOrder ?? def.zo ?? 0,
      c1: mainColorId ?? def.c1 ?? 1004,
      c2: secColorId ?? def.c2 ?? -1,
      ch: def.ch ?? 0,
      mainHsv,
      secHsv,
      inv: !!def.inv,
      invisObj: !!def.invisObj,
      dontTransform,
      groups: objGroups,
      isTrigger,
      toggledOn: true,
      alpha: 1,
      activatedP1: false,
      activatedP2: false,
      teleportYOffset,
      teleportSmooth,
      radius: def.r ? def.r * scale : 0,
      hbDef: def.hb || null,
      bounds: null,
      slope: null,
    };

    if (isTrigger) {
      obj.trig = {
        r, g, b, duration, opacity, blending,
        targetColorId: id === 29 ? 1000 : id === 30 ? 1001 : id === 900 ? 1009 : id === 915 ? 1002 : id === 105 ? 1004 : targetColorId,
        copiedColorId,
        targetGroupId,
        offsetX, offsetY, easing, easeRate,
        fadeIn, hold, fadeOut, pulseMode, pulseType,
        activateGroup, spawnTriggered, spawnDelay, multiTriggered,
        mainOnly, detailOnly, hsv: mainHsv, rotDeg, lockRotation,
        shakeStrength, shakeInterval,
        fired: false,
      };
      triggers.push(obj);
    } else if (def.hb && type !== OBJ_TYPE.DECO) {
      if (type === OBJ_TYPE.SLOPE) {
        obj.slope = computeSlopeInfo(x, y, def.hb, rot, flipX, flipY, scale, scale);
        obj.bounds = {
          minX: obj.slope.minX,
          minY: obj.slope.minY,
          maxX: obj.slope.maxX,
          maxY: obj.slope.maxY,
          w: obj.slope.maxX - obj.slope.minX,
          h: obj.slope.maxY - obj.slope.minY,
        };
      } else {
        obj.bounds = computeWorldBounds(x, y, def.hb, rot, flipX, flipY, scale, scale);
      }
    }

    if (objGroups) {
      for (const gid of objGroups) {
        if (!groups.has(gid)) {
          groups.set(gid, { objects: [], alpha: 1, offsetX: 0, offsetY: 0, colorOverride: null });
        }
        groups.get(gid).objects.push(obj);
      }
    }

    objects.push(obj);
  }

  // Build 100-unit spatial sections (same strategy as BaseGameLayer::sectionForPos)
  const numSections = Math.max(1, sectionForPos(maxX + 600) + 2);
  const sections = Array.from({ length: numSections }, () => []);
  const spawnTriggers = [];
  const startTriggers = [];

  for (const obj of objects) {
    if (obj.isTrigger) {
      if (obj.trig.spawnTriggered) {
        spawnTriggers.push(obj);
      } else if (obj.startX <= 0) {
        startTriggers.push(obj);
      } else {
        const sec = Math.min(numSections - 1, sectionForPos(obj.startX));
        sections[sec].push(obj);
      }
      continue;
    }

    // Add object to every section its bounding box overlaps (prevents large moved/scaled missed checks)
    const minS = obj.bounds ? sectionForPos(obj.bounds.minX) : sectionForPos(obj.startX);
    const maxS = obj.bounds ? sectionForPos(obj.bounds.maxX) : minS;
    for (let sec = Math.max(0, minS); sec <= Math.min(numSections - 1, maxS); sec++) {
      sections[sec].push(obj);
    }
  }

  // Sort triggers chronologically by X
  triggers.sort((a, b) => a.startX - b.startX);
  startTriggers.sort((a, b) => a.startX - b.startX);

  return {
    settings,
    initialColors: colorChannels,
    objects,
    triggers,
    startTriggers,
    spawnTriggers,
    groups,
    sections,
    maxX: Math.max(maxX + 340, 900),
  };
}
