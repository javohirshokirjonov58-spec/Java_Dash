/**
 * High-DPI Procedural Canvas 2D Renderer for Java Dash.
 * Renders all OpenGD objects, custom vector player icons across all 7 gamemodes,
 * color triggers, pulse triggers, parallax backgrounds, particles, and debug hitboxes.
 * Responsive across desktop widescreen and mobile portrait/landscape screens.
 */
import { GAMEMODES, OBJ_TYPE, SPEEDS } from './constants.js';
import { sectionForPos } from './levelParser.js';

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function resolveColor(sim, chId, alphaMult = 1, pulseOverride = null) {
  let ch = sim.colors[chId] || sim.colors[1004] || { r: 255, g: 255, b: 255, opacity: 1, copyId: -1 };
  let hops = 0;
  while (ch.copyId > -1 && sim.colors[ch.copyId] && hops < 3) {
    ch = sim.colors[ch.copyId];
    hops++;
  }
  let r = ch.r, g = ch.g, b = ch.b;
  if (ch.pulse) {
    r = r + (ch.pulse.r - r) * ch.pulse.w;
    g = g + (ch.pulse.g - g) * ch.pulse.w;
    b = b + (ch.pulse.b - b) * ch.pulse.w;
  }
  if (pulseOverride) {
    r = r + (pulseOverride.r - r) * pulseOverride.w;
    g = g + (pulseOverride.g - g) * pulseOverride.w;
    b = b + (pulseOverride.b - b) * pulseOverride.w;
  }
  const a = Math.max(0, Math.min(1, (ch.opacity ?? 1) * alphaMult));
  return { r: clampByte(r), g: clampByte(g), b: clampByte(b), a, blending: !!ch.blending };
}

function rgba(c, multA = 1) {
  return `rgba(${c.r},${c.g},${c.b},${(c.a * multA).toFixed(3)})`;
}

/**
 * Draws any player vehicle/icon centered at (0,0) of size `s` (default 30).
 * Shared between in-game renderer and Garage/Icon Kit UI previews!
 */
export function drawPlayerIcon(ctx, mode, iconId, s, primary, secondary, glow = false) {
  const half = s / 2;
  ctx.save();

  if (glow) {
    ctx.shadowColor = secondary;
    ctx.shadowBlur = s * 0.35;
  }

  if (mode === GAMEMODES.CUBE) {
    const id = iconId % 12;
    ctx.fillStyle = primary;
    ctx.strokeStyle = '#070b14';
    ctx.lineWidth = Math.max(1.5, s * 0.08);
    ctx.fillRect(-half, -half, s, s);
    ctx.strokeRect(-half, -half, s, s);

    ctx.shadowBlur = 0;
    ctx.fillStyle = secondary;

    if (id === 0) {
      // Classic GD happy cube
      const eyeW = s * 0.18;
      ctx.fillRect(-s * 0.28, -s * 0.24, eyeW, eyeW);
      ctx.fillRect(s * 0.1, -s * 0.24, eyeW, eyeW);
      ctx.fillRect(-s * 0.28, s * 0.1, s * 0.56, s * 0.14);
      ctx.strokeRect(-s * 0.28, -s * 0.24, eyeW, eyeW);
      ctx.strokeRect(s * 0.1, -s * 0.24, eyeW, eyeW);
      ctx.strokeRect(-s * 0.28, s * 0.1, s * 0.56, s * 0.14);
    } else if (id === 1) {
      // Diamond core
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.34);
      ctx.lineTo(s * 0.34, 0);
      ctx.lineTo(0, s * 0.34);
      ctx.lineTo(-s * 0.34, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = primary;
      ctx.fillRect(-s * 0.1, -s * 0.1, s * 0.2, s * 0.2);
    } else if (id === 2) {
      // Neon X
      ctx.lineWidth = s * 0.16;
      ctx.strokeStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(-s * 0.3, -s * 0.3);
      ctx.lineTo(s * 0.3, s * 0.3);
      ctx.moveTo(s * 0.3, -s * 0.3);
      ctx.lineTo(-s * 0.3, s * 0.3);
      ctx.stroke();
      ctx.fillRect(-s * 0.12, -s * 0.12, s * 0.24, s * 0.24);
    } else if (id === 3) {
      // Cyber visor
      ctx.fillRect(-s * 0.36, -s * 0.22, s * 0.72, s * 0.22);
      ctx.fillStyle = '#070b14';
      ctx.fillRect(-s * 0.22, s * 0.14, s * 0.44, s * 0.08);
    } else if (id === 4) {
      // Nested squares
      ctx.fillRect(-s * 0.32, -s * 0.32, s * 0.64, s * 0.64);
      ctx.fillStyle = primary;
      ctx.fillRect(-s * 0.18, -s * 0.18, s * 0.36, s * 0.36);
      ctx.fillStyle = secondary;
      ctx.fillRect(-s * 0.07, -s * 0.07, s * 0.14, s * 0.14);
    } else if (id === 5) {
      // Starburst
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rad = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? s * 0.38 : s * 0.17;
        if (i === 0) ctx.moveTo(Math.cos(rad) * r, Math.sin(rad) * r);
        else ctx.lineTo(Math.cos(rad) * r, Math.sin(rad) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (id === 6) {
      // Ninja headband
      ctx.fillRect(-half + 2, -s * 0.22, s - 4, s * 0.22);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-s * 0.24, -s * 0.16, s * 0.14, s * 0.1);
      ctx.fillRect(s * 0.1, -s * 0.16, s * 0.14, s * 0.1);
    } else if (id === 7) {
      // Crown core
      ctx.beginPath();
      ctx.moveTo(-s * 0.32, s * 0.2);
      ctx.lineTo(-s * 0.32, -s * 0.18);
      ctx.lineTo(-s * 0.12, 0);
      ctx.lineTo(0, -s * 0.28);
      ctx.lineTo(s * 0.12, 0);
      ctx.lineTo(s * 0.32, -s * 0.18);
      ctx.lineTo(s * 0.32, s * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (id === 8) {
      // Circuit board
      ctx.lineWidth = s * 0.1;
      ctx.strokeStyle = secondary;
      ctx.strokeRect(-s * 0.28, -s * 0.28, s * 0.56, s * 0.56);
      ctx.fillRect(-s * 0.1, -s * 0.1, s * 0.2, s * 0.2);
    } else if (id === 9) {
      // Cyclops
      ctx.beginPath();
      ctx.arc(0, -s * 0.04, s * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#070b14';
      ctx.beginPath();
      ctx.arc(0, -s * 0.04, s * 0.11, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === 10) {
      // Twin stripes
      ctx.fillRect(-s * 0.32, -s * 0.32, s * 0.2, s * 0.64);
      ctx.fillRect(s * 0.12, -s * 0.32, s * 0.2, s * 0.64);
    } else {
      // Prism triangle
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.32);
      ctx.lineTo(s * 0.32, s * 0.28);
      ctx.lineTo(-s * 0.32, s * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (mode === GAMEMODES.SHIP) {
    // Mini cube rider on top
    ctx.save();
    ctx.translate(0, -s * 0.16);
    drawPlayerIcon(ctx, GAMEMODES.CUBE, iconId, s * 0.52, primary, secondary, false);
    ctx.restore();

    // Ship hull
    ctx.fillStyle = primary;
    ctx.strokeStyle = '#070b14';
    ctx.lineWidth = Math.max(1.5, s * 0.07);
    ctx.beginPath();
    if (iconId % 3 === 1) {
      // Sleek fighter
      ctx.moveTo(-s * 0.62, s * 0.08);
      ctx.lineTo(s * 0.65, s * 0.12);
      ctx.lineTo(s * 0.22, s * 0.44);
      ctx.lineTo(-s * 0.48, s * 0.44);
      ctx.closePath();
    } else if (iconId % 3 === 2) {
      // Shark / rocket hull
      ctx.moveTo(-s * 0.6, s * 0.05);
      ctx.lineTo(s * 0.2, s * 0.05);
      ctx.lineTo(s * 0.64, s * 0.25);
      ctx.lineTo(s * 0.22, s * 0.45);
      ctx.lineTo(-s * 0.55, s * 0.42);
      ctx.closePath();
    } else {
      // Classic curved GD ship
      ctx.moveTo(-s * 0.58, s * 0.06);
      ctx.lineTo(s * 0.58, s * 0.1);
      ctx.quadraticCurveTo(s * 0.42, s * 0.46, 0, s * 0.46);
      ctx.lineTo(-s * 0.48, s * 0.42);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = secondary;
    ctx.fillRect(-s * 0.34, s * 0.18, s * 0.52, s * 0.12);
  } else if (mode === GAMEMODES.BALL) {
    const id = iconId % 6;
    ctx.fillStyle = primary;
    ctx.strokeStyle = '#070b14';
    ctx.lineWidth = Math.max(1.5, s * 0.08);
    ctx.beginPath();
    ctx.arc(0, 0, half * 0.96, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = secondary;
    const spikes = 6 + (id % 3) * 2;
    for (let i = 0; i < spikes; i++) {
      const a = (i * Math.PI * 2) / spikes;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a - 0.18) * half * 0.65, Math.sin(a - 0.18) * half * 0.65);
      ctx.lineTo(Math.cos(a) * half * 1.05, Math.sin(a) * half * 1.05);
      ctx.lineTo(Math.cos(a + 0.18) * half * 0.65, Math.sin(a + 0.18) * half * 0.65);
      ctx.closePath();
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 0, half * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (mode === GAMEMODES.UFO) {
    // Glass dome
    ctx.fillStyle = 'rgba(186,230,253,0.42)';
    ctx.strokeStyle = secondary;
    ctx.lineWidth = Math.max(1.5, s * 0.07);
    ctx.beginPath();
    ctx.arc(0, -s * 0.04, s * 0.38, Math.PI, 0);
    ctx.fill();
    ctx.stroke();

    // Mini rider inside dome
    ctx.save();
    ctx.translate(0, -s * 0.12);
    drawPlayerIcon(ctx, GAMEMODES.CUBE, iconId, s * 0.38, primary, secondary, false);
    ctx.restore();

    // Saucer base
    ctx.fillStyle = primary;
    ctx.strokeStyle = '#070b14';
    ctx.beginPath();
    ctx.ellipse(0, s * 0.16, s * 0.58, s * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = secondary;
    ctx.fillRect(-s * 0.38, s * 0.11, s * 0.76, s * 0.1);
  } else if (mode === GAMEMODES.WAVE) {
    ctx.fillStyle = primary;
    ctx.strokeStyle = '#070b14';
    ctx.lineWidth = Math.max(1.5, s * 0.12);
    ctx.beginPath();
    ctx.moveTo(s * 0.75, 0);
    ctx.lineTo(-s * 0.55, -s * 0.62);
    ctx.lineTo(-s * 0.28, 0);
    ctx.lineTo(-s * 0.55, s * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = secondary;
    ctx.beginPath();
    ctx.moveTo(s * 0.38, 0);
    ctx.lineTo(-s * 0.25, -s * 0.26);
    ctx.lineTo(-s * 0.12, 0);
    ctx.lineTo(-s * 0.25, s * 0.26);
    ctx.closePath();
    ctx.fill();
  } else if (mode === GAMEMODES.ROBOT) {
    ctx.fillStyle = primary;
    ctx.strokeStyle = '#070b14';
    ctx.lineWidth = Math.max(1.5, s * 0.08);
    // Head
    ctx.fillRect(-s * 0.38, -s * 0.46, s * 0.76, s * 0.58);
    ctx.strokeRect(-s * 0.38, -s * 0.46, s * 0.76, s * 0.58);
    // Visor
    ctx.fillStyle = secondary;
    ctx.fillRect(-s * 0.25, -s * 0.3, s * 0.52, s * 0.16);
    // Legs
    ctx.fillStyle = primary;
    ctx.fillRect(-s * 0.26, s * 0.12, s * 0.18, s * 0.36);
    ctx.strokeRect(-s * 0.26, s * 0.12, s * 0.18, s * 0.36);
    ctx.fillRect(s * 0.08, s * 0.12, s * 0.18, s * 0.36);
    ctx.strokeRect(s * 0.08, s * 0.12, s * 0.18, s * 0.36);
  } else if (mode === GAMEMODES.SPIDER) {
    ctx.fillStyle = primary;
    ctx.strokeStyle = '#070b14';
    ctx.lineWidth = Math.max(1.5, s * 0.08);
    // Spider legs
    ctx.beginPath();
    ctx.moveTo(-s * 0.2, s * 0.1);
    ctx.lineTo(-s * 0.52, s * 0.45);
    ctx.moveTo(s * 0.2, s * 0.1);
    ctx.lineTo(s * 0.52, s * 0.45);
    ctx.moveTo(0, s * 0.15);
    ctx.lineTo(-s * 0.12, s * 0.48);
    ctx.moveTo(0, s * 0.15);
    ctx.lineTo(s * 0.28, s * 0.48);
    ctx.stroke();
    // Body
    ctx.beginPath();
    ctx.roundRect(-s * 0.38, -s * 0.38, s * 0.76, s * 0.56, s * 0.12);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = secondary;
    ctx.beginPath();
    ctx.arc(s * 0.12, -s * 0.12, s * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.time = 0;
    this.camX = 0;
    this.camY = 0;
    this.dpr = 1;
    this.viewW = 800;
    this.viewH = 450;
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    this.viewW = Math.max(300, rect.width);
    this.viewH = Math.max(240, rect.height);
    this.canvas.width = Math.round(this.viewW * this.dpr);
    this.canvas.height = Math.round(this.viewH * this.dpr);
  }

  render(sim, profile, options = {}) {
    this.time += options.dt || 0.016;
    const ctx = this.ctx;
    const W = this.viewW;
    const H = this.viewH;
    const ldm = !!profile.lowDetail;
    const showHitboxes = !!options.showHitboxes;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Responsive scale for both PC widescreen and Mobile portrait/landscape
    const isPortrait = H > W * 1.05;
    const worldScale = isPortrait
      ? Math.max(0.56, Math.min(W / 500, H / 480))
      : Math.max(0.65, Math.min(W / 530, H / 305));

    const visibleWorldW = W / worldScale;
    const visibleWorldH = H / worldScale;

    // Camera follow
    const p1 = sim.p1;
    const playerScreenFrac = isPortrait ? 0.28 : 0.33;
    const targetCamX = Math.max(0, p1.x - visibleWorldW * playerScreenFrac);

    let targetCamY = 0;
    if (sim.hasCorridor) {
      targetCamY = Math.max(0, sim.camYCenter - visibleWorldH * 0.5);
    } else {
      const groundFloorScreen = isPortrait ? visibleWorldH * 0.24 : 52;
      const desiredScreenY = p1.y - this.camY;
      if (desiredScreenY > visibleWorldH - 110) {
        targetCamY = p1.y - (visibleWorldH - 110);
      } else if (desiredScreenY < 75) {
        targetCamY = Math.max(0, p1.y - 75);
      } else {
        targetCamY = this.camY;
      }
      if (p1.lastGroundY <= 25 && p1.y <= visibleWorldH - 120 && !p1.gravityFlipped) {
        targetCamY = 0;
      }
      void groundFloorScreen;
    }

    if (p1.x < 10) {
      this.camX = targetCamX;
      this.camY = targetCamY;
    } else {
      this.camX = targetCamX;
      this.camY += (targetCamY - this.camY) * Math.min(1, (options.dt || 0.016) * 8);
    }

    // Screen shake
    let shakeX = 0, shakeY = 0;
    if (sim.shakeTimer > 0) {
      shakeX = (Math.random() - 0.5) * sim.shakeStrength * 2;
      shakeY = (Math.random() - 0.5) * sim.shakeStrength * 2;
    }

    // Ground baseline in screen pixels
    const bottomPad = isPortrait ? Math.round(H * 0.22) : Math.round(H * 0.16);
    const groundScreenY = H - bottomPad;

    // 1. Background sky
    const bgCol = resolveColor(sim, 1000);
    const gCol = resolveColor(sim, 1001);
    const lineCol = resolveColor(sim, 1002);

    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, `rgb(${clampByte(bgCol.r * 0.45)},${clampByte(bgCol.g * 0.45)},${clampByte(bgCol.b * 0.45)})`);
    grad.addColorStop(0.7, `rgb(${bgCol.r},${bgCol.g},${bgCol.b})`);
    grad.addColorStop(1, `rgb(${clampByte(bgCol.r * 0.7)},${clampByte(bgCol.g * 0.7)},${clampByte(bgCol.b * 0.7)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Mirror camera transform
    if (Math.abs(sim.mirrorFactor) > 0.005) {
      const mx = 1 - 2 * sim.mirrorFactor;
      ctx.translate(W / 2, 0);
      ctx.scale(mx, 1);
      ctx.translate(-W / 2, 0);
    }

    // Parallax BG geometric tiles
    if (!ldm) {
      this._drawParallaxBG(ctx, W, H, bgCol, this.camX * worldScale * 0.18, worldScale);
    }

    // World space transform (Y-up -> Canvas Y-down!)
    ctx.save();
    ctx.translate(shakeX, groundScreenY + shakeY);
    ctx.scale(worldScale, -worldScale);
    ctx.translate(-this.camX, -this.camY);

    // 2. Corridor Ceiling & Floor bands (for Ship / UFO / Ball / Wave)
    const viewMinX = this.camX - 90;
    const viewMaxX = this.camX + visibleWorldW + 90;

    // 3. Draw visible objects by section & zOrder
    const minSec = Math.max(0, sectionForPos(viewMinX));
    const maxSec = Math.min(sim.level.sections.length - 1, sectionForPos(viewMaxX));
    const seen = new Set();
    const visibleObjs = [];

    for (let s = minSec; s <= maxSec; s++) {
      const bucket = sim.level.sections[s];
      for (let i = 0; i < bucket.length; i++) {
        const obj = bucket[i];
        if (!obj.toggledOn || obj.inv || obj.isTrigger || seen.has(obj.uid)) continue;
        seen.add(obj.uid);
        visibleObjs.push(obj);
      }
    }

    visibleObjs.sort((a, b) => (a.zLayer - b.zLayer) || (a.zOrder - b.zOrder));

    for (let i = 0; i < visibleObjs.length; i++) {
      const obj = visibleObjs[i];
      if (obj.x < viewMinX - 80 || obj.x > viewMaxX + 80) continue;
      this._drawObject(ctx, sim, obj, ldm, p1.x);
    }

    // 4. Finish portal gate at level.maxX
    this._drawFinishGate(ctx, sim.level.maxX, this.time);

    // 5. Practice Checkpoints
    if (sim.practiceMode && sim.checkpoints.length > 0) {
      for (const cp of sim.checkpoints) {
        const cx = cp.p1.x, cy = cp.p1.y;
        if (cx < viewMinX || cx > viewMaxX) continue;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.fillStyle = '#22ff88';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, 12);
        ctx.lineTo(10, 0);
        ctx.lineTo(0, -12);
        ctx.lineTo(-10, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // 6. Player Trails & Players
    this._drawPlayerAndTrail(ctx, sim.p1, profile, ldm);
    if (sim.dualMode && sim.p2.active) {
      this._drawPlayerAndTrail(ctx, sim.p2, profile, ldm, true);
    }

    // 7. Particles & Circle Waves
    for (const w of sim.circleWaves) {
      const alpha = Math.max(0, 1 - w.t / w.dur);
      ctx.save();
      ctx.strokeStyle = w.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const pt of sim.particles) {
      const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (pt.isBeam) {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 5 * alpha;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y1);
        ctx.lineTo(pt.x, pt.y2);
        ctx.stroke();
      } else {
        ctx.fillStyle = pt.color === 'primary' ? profile.primaryColor
          : pt.color === 'secondary' ? profile.secondaryColor : pt.color;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      }
      ctx.restore();
    }

    // 8. Hitbox Debug Overlay (inspired by PlayLayer::showDn)
    if (showHitboxes) {
      this._drawDebugHitboxes(ctx, sim, visibleObjs);
    }

    ctx.restore(); // End world space

    // 9. Screen-space Ground & Corridor Ceiling slabs
    const groundWorldScreenY = groundScreenY - (0 - this.camY) * worldScale;
    this._drawGroundBand(ctx, W, H, groundWorldScreenY, gCol, lineCol, this.camX * worldScale, worldScale, false);

    if (sim.hasCorridor) {
      const ceilScreenY = groundScreenY - (sim.corridorCeiling - this.camY) * worldScale;
      if (ceilScreenY > 0) {
        this._drawGroundBand(ctx, W, H, ceilScreenY, gCol, lineCol, this.camX * worldScale, worldScale, true);
      }
      if (sim.corridorFloor > 0) {
        const floorScreenY = groundScreenY - (sim.corridorFloor - this.camY) * worldScale;
        this._drawGroundBand(ctx, W, H, floorScreenY, gCol, lineCol, this.camX * worldScale, worldScale, false);
      }
    }

    ctx.restore();
  }

  _drawParallaxBG(ctx, W, H, bgCol, scrollX, worldScale) {
    const tile = Math.max(96, 120 * worldScale);
    const offset = ((scrollX % tile) + tile) % tile;
    ctx.save();
    ctx.strokeStyle = `rgba(${Math.min(255, bgCol.r + 50)},${Math.min(255, bgCol.g + 50)},${Math.min(255, bgCol.b + 50)},0.16)`;
    ctx.lineWidth = 2;
    for (let x = -offset; x < W + tile; x += tile) {
      for (let y = 0; y < H + tile; y += tile) {
        ctx.strokeRect(x + 8, y + 8, tile - 16, tile - 16);
        ctx.strokeRect(x + tile * 0.25, y + tile * 0.25, tile * 0.5, tile * 0.5);
      }
    }
    ctx.restore();
  }

  _drawGroundBand(ctx, W, H, edgeY, gCol, lineCol, scrollX, worldScale, isCeiling) {
    if (isCeiling && edgeY <= 0) return;
    if (!isCeiling && edgeY >= H) return;

    ctx.save();
    const grd = isCeiling
      ? ctx.createLinearGradient(0, edgeY, 0, 0)
      : ctx.createLinearGradient(0, edgeY, 0, H);
    grd.addColorStop(0, `rgb(${gCol.r},${gCol.g},${gCol.b})`);
    grd.addColorStop(1, `rgb(${clampByte(gCol.r * 0.35)},${clampByte(gCol.g * 0.35)},${clampByte(gCol.b * 0.35)})`);
    ctx.fillStyle = grd;

    if (isCeiling) {
      ctx.fillRect(0, 0, W, edgeY);
    } else {
      ctx.fillRect(0, edgeY, W, H - edgeY);
    }

    // Ground square pattern
    const cell = Math.max(36, 45 * worldScale);
    const off = ((scrollX % cell) + cell) % cell;
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 2;
    const startY = isCeiling ? edgeY - cell : edgeY + 4;
    for (let x = -off; x < W + cell; x += cell) {
      ctx.strokeRect(x + 4, startY, cell - 8, cell - 8);
    }

    // Horizon glow line
    ctx.strokeStyle = `rgb(${lineCol.r},${lineCol.g},${lineCol.b})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, edgeY);
    ctx.lineTo(W, edgeY);
    ctx.stroke();
    ctx.restore();
  }

  _drawPlayerAndTrail(ctx, player, profile, ldm, isP2 = false) {
    if (player.isDead) return;
    const pCol = isP2 ? profile.secondaryColor : profile.primaryColor;
    const sCol = isP2 ? profile.primaryColor : profile.secondaryColor;

    // Wave zig-zag neon trail
    if (player.gamemode === GAMEMODES.WAVE && player.waveTrail.length > 0) {
      ctx.save();
      ctx.strokeStyle = pCol;
      ctx.lineWidth = player.mini ? 4 : 7;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (!ldm) {
        ctx.shadowColor = pCol;
        ctx.shadowBlur = 10;
      }
      ctx.beginPath();
      ctx.moveTo(player.waveTrail[0].x, player.waveTrail[0].y);
      for (let i = 1; i < player.waveTrail.length; i++) {
        ctx.lineTo(player.waveTrail[i].x, player.waveTrail[i].y);
      }
      ctx.lineTo(player.x, player.y);
      ctx.stroke();
      ctx.restore();
    } else if (!ldm && player.trail.length > 1) {
      // Motion trail
      ctx.save();
      const style = profile.trailStyle || 0;
      for (let i = 0; i < player.trail.length - 1; i++) {
        if (style === 1 && i % 2 === 0) continue;
        const pt = player.trail[i];
        const frac = (i + 1) / player.trail.length;
        ctx.globalAlpha = frac * 0.35;
        ctx.fillStyle = style === 2 ? `hsl(${(i * 18 + this.time * 240) % 360}, 100%, 60%)` : sCol;
        const sz = (player.mini ? 16 : 26) * (0.3 + 0.65 * frac);
        ctx.fillRect(pt.x - sz / 2, pt.y - sz / 2, sz, sz);
      }
      ctx.restore();
    }

    // Draw player icon (Flip Y back upright since canvas world is Y-up!)
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.scale(1, player.gravityFlipped ? 1 : -1); // Canvas Y-up flip cancels default Y-down
    ctx.rotate((player.rotation * Math.PI) / 180);
    const drawSize = player.gamemode === GAMEMODES.WAVE
      ? (player.mini ? 14 : 20)
      : (player.mini ? 18 : 30);
    drawPlayerIcon(ctx, player.gamemode, profile.icons[player.gamemode] || 0, drawSize, pCol, sCol, !ldm && profile.glowEnabled);
    ctx.restore();
  }

  _drawObject(ctx, sim, obj, ldm, playerX) {
    let groupAlpha = 1;
    let groupColor = null;
    if (obj.groups) {
      for (const gid of obj.groups) {
        const grp = sim.level.groups.get(gid);
        if (grp) {
          groupAlpha *= grp.alpha;
          if (grp.colorOverride) groupColor = grp.colorOverride;
        }
      }
    }
    if (groupAlpha <= 0.02) return;

    // Invisible blocks/spikes subtly shimmer only when nearby
    let invisAlpha = 1;
    if (obj.invisObj) {
      const dist = Math.abs(obj.x - playerX);
      invisAlpha = dist < 130 ? Math.max(0.12, 1 - dist / 130) * 0.6 : 0.06;
    }

    const alpha = groupAlpha * invisAlpha;
    const col1 = resolveColor(sim, obj.c1, alpha, groupColor);
    const col2 = obj.c2 > -1 ? resolveColor(sim, obj.c2, alpha, groupColor) : col1;

    ctx.save();
    ctx.translate(obj.x, obj.y);
    if (obj.rot) ctx.rotate((-obj.rot * Math.PI) / 180);
    ctx.scale(obj.scale * (obj.flipX ? -1 : 1), obj.scale * (obj.flipY ? -1 : 1));

    const t = obj.type;
    const tex = obj.tex;

    if (t === OBJ_TYPE.SOLID) {
      this._drawSolidBlock(ctx, obj, tex, col1, col2);
    } else if (t === OBJ_TYPE.SLOPE) {
      this._drawSlope(ctx, obj, col1, col2);
    } else if (t === OBJ_TYPE.HAZARD) {
      this._drawHazard(ctx, obj, tex, col1, col2, ldm);
    } else if (t === OBJ_TYPE.PAD_YELLOW || t === OBJ_TYPE.PAD_PINK || t === OBJ_TYPE.PAD_RED || t === OBJ_TYPE.PAD_GRAV) {
      this._drawPad(ctx, t, alpha, ldm);
    } else if (t === OBJ_TYPE.RING_YELLOW || t === OBJ_TYPE.RING_PINK || t === OBJ_TYPE.RING_GRAV ||
               t === OBJ_TYPE.RING_GREEN || t === OBJ_TYPE.RING_DROP || t === OBJ_TYPE.RING_RED ||
               t === OBJ_TYPE.RING_DASH || t === OBJ_TYPE.RING_DASH_GRAV || t === OBJ_TYPE.RING_CUSTOM) {
      this._drawOrb(ctx, t, alpha, ldm);
    } else if (t === OBJ_TYPE.SPEED_PORTAL) {
      this._drawSpeedPortal(ctx, obj.id, alpha, ldm);
    } else if (t === OBJ_TYPE.SECRET_COIN || t === OBJ_TYPE.USER_COIN || t === OBJ_TYPE.COLLECTIBLE) {
      if (!sim.collectedCoins.has(obj.uid)) {
        this._drawCoin(ctx, t, alpha, ldm);
      }
    } else if (t === OBJ_TYPE.SPECIAL) {
      this._drawSpecialBlock(ctx, obj.id, alpha);
    } else if (t >= 3 && t <= 6 || t >= 14 && t <= 19 || t === 23 || t === 24 || t === 26 || t === 27 || t === 28 || t === 33) {
      this._drawPortal(ctx, t, obj.id, alpha, ldm);
    } else {
      // Deco
      this._drawDeco(ctx, obj, tex, col1, col2);
    }

    ctx.restore();
  }

  _drawSolidBlock(ctx, obj, tex, col1, col2) {
    const isPlank = tex.includes('plank');
    const isSmall = tex.includes('small');
    const w = isSmall ? 15 : 30;
    const h = isPlank ? (isSmall ? 8 : 14) : w;
    const hw = w / 2, hh = h / 2;

    if (tex.includes('blockOutline') || tex.includes('invisibleOutline')) {
      ctx.strokeStyle = rgba(col1);
      ctx.lineWidth = 2;
      ctx.strokeRect(-hw + 1, -hh + 1, w - 2, h - 2);
      return;
    }

    // Main block fill
    ctx.fillStyle = tex.includes('lightsquare') ? rgba(col2, 0.72) : 'rgba(10,16,32,0.82)';
    ctx.fillRect(-hw, -hh, w, h);

    // Inner styling
    if (tex.includes('square_02') || tex.includes('square_b') || tex.includes('grid')) {
      ctx.strokeStyle = rgba(col1, 0.45);
      ctx.lineWidth = 1;
      ctx.strokeRect(-hw + 4, -hh + 4, w - 8, h - 8);
      ctx.beginPath();
      ctx.moveTo(-hw + 4, 0); ctx.lineTo(hw - 4, 0);
      ctx.moveTo(0, -hh + 4); ctx.lineTo(0, hh - 4);
      ctx.stroke();
    } else if (tex.includes('brick')) {
      ctx.strokeStyle = rgba(col1, 0.55);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-hw, 0); ctx.lineTo(hw, 0);
      ctx.moveTo(0, 0); ctx.lineTo(0, hh);
      ctx.moveTo(-hw * 0.4, -hh); ctx.lineTo(-hw * 0.4, 0);
      ctx.stroke();
    } else {
      ctx.fillStyle = rgba(col1, 0.16);
      ctx.fillRect(-hw + 4, -hh + 4, w - 8, h - 8);
    }

    ctx.strokeStyle = rgba(col1);
    ctx.lineWidth = 2;
    ctx.strokeRect(-hw + 0.5, -hh + 0.5, w - 1, h - 1);
  }

  _drawSlope(ctx, obj, col1, col2) {
    const [w, h] = obj.hbDef || [30, 30];
    const hw = w / 2, hh = h / 2;
    ctx.beginPath();
    ctx.moveTo(-hw, -hh);
    ctx.lineTo(hw, -hh);
    ctx.lineTo(hw, hh);
    ctx.closePath();
    ctx.fillStyle = 'rgba(12,20,42,0.75)';
    ctx.fill();
    ctx.strokeStyle = rgba(col1);
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Bright ramp diagonal highlight
    ctx.strokeStyle = rgba(col2);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-hw, -hh);
    ctx.lineTo(hw, hh);
    ctx.stroke();
  }

  _drawHazard(ctx, obj, tex, col1, col2, ldm) {
    if (obj.radius > 0 || tex.includes('saw') || tex.includes('blade') || tex.includes('Cogwheel') || tex.includes('Beast')) {
      const r = (obj.radius || 22) / obj.scale;
      if (tex.includes('Beast')) {
        // Animated chomping monster
        const chomp = Math.abs(Math.sin(this.time * 7 + obj.uid)) * 0.35;
        ctx.fillStyle = '#111827';
        ctx.strokeStyle = rgba(col1);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.9, chomp, Math.PI * 2 - chomp);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(r * 0.2, r * 0.35, 3.5, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      // Rotating Sawblade
      ctx.rotate(this.time * 5.2 * (obj.uid % 2 === 0 ? 1 : -1));
      ctx.fillStyle = 'rgba(15,23,42,0.9)';
      ctx.strokeStyle = rgba(col1);
      ctx.lineWidth = 2;
      const teeth = 10;
      ctx.beginPath();
      for (let i = 0; i < teeth * 2; i++) {
        const a = (i * Math.PI) / teeth;
        const rad = i % 2 === 0 ? r * 1.05 : r * 0.72;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = rgba(col2);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (tex.includes('pit') || tex.includes('Sludge')) {
      const teeth = 3;
      const w = 30, tw = w / teeth;
      const h = tex.includes('low') ? 7 : 11;
      ctx.fillStyle = '#090d1a';
      ctx.strokeStyle = rgba(col1);
      ctx.lineWidth = 1.6;
      for (let i = 0; i < teeth; i++) {
        const sx = -15 + i * tw;
        ctx.beginPath();
        ctx.moveTo(sx, -5);
        ctx.lineTo(sx + tw / 2, -5 + h);
        ctx.lineTo(sx + tw, -5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      return;
    }

    // Standard, short, or mini spike
    const isShort = tex.includes('spike_02');
    const isMini = tex.includes('spike_03');
    const sw = isMini ? 16 : 28;
    const sh = isShort ? 14 : isMini ? 17 : 29;
    const topY = isShort ? 8 : isMini ? 9 : 15;
    const botY = topY - sh;

    if (!ldm) {
      ctx.shadowColor = 'rgba(255,255,255,0.28)';
      ctx.shadowBlur = 4;
    }
    ctx.fillStyle = '#090d1a';
    ctx.strokeStyle = rgba(col1);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-sw / 2, botY);
    ctx.lineTo(0, topY);
    ctx.lineTo(sw / 2, botY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner sharp bevel
    ctx.shadowBlur = 0;
    ctx.fillStyle = rgba(col1, 0.25);
    ctx.beginPath();
    ctx.moveTo(-sw * 0.22, botY + 2);
    ctx.lineTo(0, topY - 4);
    ctx.lineTo(0, botY + 2);
    ctx.closePath();
    ctx.fill();
  }

  _drawPad(ctx, type, alpha, ldm) {
    const color = type === OBJ_TYPE.PAD_PINK ? '#f472b6'
      : type === OBJ_TYPE.PAD_RED ? '#ef4444'
      : type === OBJ_TYPE.PAD_GRAV ? '#38bdf8' : '#fde047';
    if (!ldm) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
    }
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(0, -2, 13, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  _drawOrb(ctx, type, alpha, ldm) {
    const colorMap = {
      [OBJ_TYPE.RING_YELLOW]: '#fde047',
      [OBJ_TYPE.RING_PINK]: '#f472b6',
      [OBJ_TYPE.RING_RED]: '#ef4444',
      [OBJ_TYPE.RING_GRAV]: '#38bdf8',
      [OBJ_TYPE.RING_GREEN]: '#4ade80',
      [OBJ_TYPE.RING_DROP]: '#1e293b',
      [OBJ_TYPE.RING_DASH]: '#22ff66',
      [OBJ_TYPE.RING_DASH_GRAV]: '#ec4899',
    };
    const col = colorMap[type] || '#fde047';
    const pulse = 1 + Math.sin(this.time * 8) * 0.08;

    ctx.globalAlpha = alpha;
    if (!ldm) {
      ctx.shadowColor = col;
      ctx.shadowBlur = 12;
    }

    // Outer dashed ring
    ctx.save();
    ctx.rotate(this.time * 2.5);
    ctx.strokeStyle = type === OBJ_TYPE.RING_DROP ? '#e2e8f0' : col;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, 14 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Inner core
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Dash orb arrow
    if (type === OBJ_TYPE.RING_DASH || type === OBJ_TYPE.RING_DASH_GRAV) {
      ctx.fillStyle = '#070b14';
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(-4, 5);
      ctx.lineTo(-4, -5);
      ctx.closePath();
      ctx.fill();
    }
  }

  _drawPortal(ctx, type, id, alpha, ldm) {
    const portalColors = {
      [OBJ_TYPE.PORTAL_GRAV_INV]: ['#facc15', '↓↑'],
      [OBJ_TYPE.PORTAL_GRAV_NORM]: ['#38bdf8', '↑↓'],
      [OBJ_TYPE.PORTAL_CUBE]: ['#4ade80', '■'],
      [OBJ_TYPE.PORTAL_SHIP]: ['#f472b6', '✈'],
      [OBJ_TYPE.PORTAL_BALL]: ['#fb923c', '⚙'],
      [OBJ_TYPE.PORTAL_UFO]: ['#eab308', '🛸'],
      [OBJ_TYPE.PORTAL_WAVE]: ['#22d3ee', '▲'],
      [OBJ_TYPE.PORTAL_ROBOT]: ['#e2e8f0', '🤖'],
      [OBJ_TYPE.PORTAL_SPIDER]: ['#c084fc', '✦'],
      [OBJ_TYPE.PORTAL_SIZE_MINI]: ['#e879f9', '▫'],
      [OBJ_TYPE.PORTAL_SIZE_NORM]: ['#4ade80', '▪'],
      [OBJ_TYPE.PORTAL_DUAL]: ['#fb923c', 'Ⅱ'],
      [OBJ_TYPE.PORTAL_SOLO]: ['#38bdf8', 'Ⅰ'],
      [OBJ_TYPE.PORTAL_MIRROR_INV]: ['#f97316', '⇄'],
      [OBJ_TYPE.PORTAL_MIRROR_NORM]: ['#38bdf8', '⇆'],
      [OBJ_TYPE.PORTAL_TELEPORT]: [id === 747 ? '#38bdf8' : '#fb923c', '◎'],
    };
    const [col, sym] = portalColors[type] || ['#a855f7', '◈'];

    ctx.globalAlpha = alpha;
    if (!ldm) {
      ctx.shadowColor = col;
      ctx.shadowBlur = 14;
    }

    // Glowing elliptical portal ring
    ctx.strokeStyle = col;
    ctx.lineWidth = 4;
    ctx.fillStyle = 'rgba(8, 12, 26, 0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 14, 39, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 9, 31, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Upright icon badge inside portal
    ctx.shadowBlur = 0;
    ctx.save();
    ctx.scale(1, -1);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sym, 0, 0);
    ctx.restore();
  }

  _drawSpeedPortal(ctx, id, alpha, ldm) {
    const spMap = {
      201: { col: '#fbbf24', arrows: 1, rev: true },
      200: { col: '#38bdf8', arrows: 1 },
      202: { col: '#22c55e', arrows: 2 },
      203: { col: '#e879f9', arrows: 3 },
      1334: { col: '#f43f5e', arrows: 4 },
    };
    const info = spMap[id] || spMap[200];
    ctx.globalAlpha = alpha;
    if (!ldm) {
      ctx.shadowColor = info.col;
      ctx.shadowBlur = 10;
    }
    ctx.strokeStyle = info.col;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const dir = info.rev ? -1 : 1;
    const total = info.arrows;
    for (let i = 0; i < total; i++) {
      const ox = (i - (total - 1) / 2) * 8;
      ctx.beginPath();
      ctx.moveTo(ox - 5 * dir, -12);
      ctx.lineTo(ox + 6 * dir, 0);
      ctx.lineTo(ox - 5 * dir, 12);
      ctx.stroke();
    }
  }

  _drawCoin(ctx, type, alpha, ldm) {
    const isGold = type === OBJ_TYPE.SECRET_COIN;
    const wobble = Math.cos(this.time * 4) * 0.25 + 0.75;
    ctx.globalAlpha = alpha;
    if (!ldm) {
      ctx.shadowColor = isGold ? '#fbbf24' : '#cbd5e1';
      ctx.shadowBlur = 10;
    }
    ctx.fillStyle = isGold ? '#fbbf24' : '#e2e8f0';
    ctx.strokeStyle = isGold ? '#b45309' : '#475569';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 13 * wobble, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-2 * wobble, -6, 4 * wobble, 12);
  }

  _drawSpecialBlock(ctx, id, alpha) {
    const labels = { 1755: 'D', 1813: 'J', 1829: 'S', 1859: 'H' };
    const ch = labels[id];
    if (!ch) return;
    ctx.globalAlpha = alpha * 0.45;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-14, -14, 28, 28);
    ctx.scale(1, -1);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ch, 0, 0);
  }

  _drawDeco(ctx, obj, tex, col1, col2) {
    if (tex.includes('fakeSpike')) {
      ctx.fillStyle = 'rgba(10,16,32,0.75)';
      ctx.strokeStyle = rgba(col1, 0.75);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-13, -14);
      ctx.lineTo(0, 14);
      ctx.lineTo(13, -14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return;
    }
    if (tex.includes('cloud')) {
      ctx.fillStyle = rgba(col1, 0.35);
      ctx.beginPath();
      ctx.ellipse(0, 0, 24, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (tex.includes('arrow')) {
      ctx.strokeStyle = rgba(col1, 0.75);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-10, -8); ctx.lineTo(8, 0); ctx.lineTo(-10, 8);
      ctx.stroke();
      return;
    }
    if (tex.includes('rod') || tex.includes('bar')) {
      ctx.fillStyle = rgba(col1, 0.65);
      ctx.fillRect(-15, -2, 30, 4);
      return;
    }
    if (tex.includes('chain') || tex.includes('link')) {
      ctx.strokeStyle = rgba(col1, 0.5);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -15); ctx.lineTo(0, 15);
      ctx.stroke();
      return;
    }
    if (tex.includes('gradient')) {
      ctx.fillStyle = rgba(col1, 0.25);
      ctx.fillRect(-15, -15, 30, 30);
      return;
    }
    if (tex.includes('block') && !tex.includes('Outline')) {
      ctx.fillStyle = rgba(col2, 0.28);
      ctx.fillRect(-15, -15, 30, 30);
      return;
    }
    if (tex.includes('wheel') || tex.includes('ball') || tex.includes('circle') || tex.includes('ring')) {
      ctx.strokeStyle = rgba(col1, 0.45);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  _drawFinishGate(ctx, maxX, time) {
    ctx.save();
    ctx.translate(maxX, 0);
    const grd = ctx.createLinearGradient(0, 0, 0, 420);
    grd.addColorStop(0, '#22ff88');
    grd.addColorStop(0.5, '#38bdf8');
    grd.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = grd;
    ctx.globalAlpha = 0.35 + Math.sin(time * 5) * 0.1;
    ctx.fillRect(-10, 0, 20, 420);

    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 420);
    ctx.stroke();
    ctx.restore();
  }

  _drawDebugHitboxes(ctx, sim, visibleObjs) {
    ctx.save();
    ctx.lineWidth = 1.4;
    for (const o of visibleObjs) {
      if (!o.bounds) continue;
      if (o.type === OBJ_TYPE.HAZARD) {
        ctx.strokeStyle = 'rgba(255,40,40,0.9)';
        ctx.fillStyle = 'rgba(255,40,40,0.22)';
        if (o.radius > 0) {
          ctx.beginPath();
          ctx.arc(o.x, o.y, o.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillRect(o.bounds.minX, o.bounds.minY, o.bounds.w, o.bounds.h);
          ctx.strokeRect(o.bounds.minX, o.bounds.minY, o.bounds.w, o.bounds.h);
        }
      } else if (o.type === OBJ_TYPE.SOLID || o.type === OBJ_TYPE.SLOPE) {
        ctx.strokeStyle = 'rgba(56,189,248,0.85)';
        ctx.strokeRect(o.bounds.minX, o.bounds.minY, o.bounds.w, o.bounds.h);
      } else {
        ctx.strokeStyle = 'rgba(250,204,21,0.85)';
        ctx.strokeRect(o.bounds.minX, o.bounds.minY, o.bounds.w, o.bounds.h);
      }
    }
    for (const p of [sim.p1, sim.dualMode ? sim.p2 : null].filter(Boolean)) {
      const [ox1, oy1, ox2, oy2] = p.getOuterBounds();
      const [ix1, iy1, ix2, iy2] = p.getInnerBounds();
      ctx.strokeStyle = '#ff3b3b';
      ctx.strokeRect(ox1, oy1, ox2 - ox1, oy2 - oy1);
      ctx.strokeStyle = '#22ff66';
      ctx.strokeRect(ix1, iy1, ix2 - ix1, iy2 - iy1);
    }
    ctx.restore();
  }

  /**
   * Renders live animated MenuGameLayer backdrop behind the home menu.
   */
  renderMenuBackdrop(profile, dt = 0.016) {
    this.time += dt;
    const ctx = this.ctx;
    const W = this.viewW;
    const H = this.viewH;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    const hue = (this.time * 12) % 360;
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, `hsl(${hue}, 70%, 16%)`);
    grd.addColorStop(1, `hsl(${(hue + 40) % 360}, 80%, 28%)`);
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    const floorY = H * 0.78;
    const scroll = this.time * 240;

    // Grid BG
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 2;
    const gTile = 90;
    const gOff = (scroll * 0.25) % gTile;
    for (let x = -gOff; x < W + gTile; x += gTile) {
      for (let y = 0; y < floorY; y += gTile) {
        ctx.strokeRect(x + 6, y + 6, gTile - 12, gTile - 12);
      }
    }

    // Animated demo cubes gliding & jumping across floor
    const playerX = W * 0.22;
    const cycle = (this.time * 1.15) % 1;
    const jumpArc = cycle < 0.45 ? Math.sin((cycle / 0.45) * Math.PI) * 72 : 0;
    const rot = cycle < 0.45 ? (cycle / 0.45) * 180 : 0;
    ctx.save();
    ctx.translate(playerX, floorY - 22 - jumpArc);
    ctx.rotate((rot * Math.PI) / 180);
    drawPlayerIcon(ctx, GAMEMODES.CUBE, profile.icons[0] || 0, 42, profile.primaryColor, profile.secondaryColor, profile.glowEnabled);
    ctx.restore();

    // Scrolling floor
    ctx.fillStyle = `hsla(${(hue + 20) % 360}, 75%, 18%, 0.92)`;
    ctx.fillRect(0, floorY, W, H - floorY);
    const cell = 54;
    const fOff = scroll % cell;
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    for (let x = -fOff; x < W + cell; x += cell) {
      ctx.strokeRect(x + 4, floorY + 6, cell - 8, cell - 8);
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, floorY);
    ctx.lineTo(W, floorY);
    ctx.stroke();

    ctx.restore();
  }
}
