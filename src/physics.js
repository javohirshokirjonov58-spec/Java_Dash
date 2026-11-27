/**
 * Deterministic Geometry Dash / OpenGD Simulation & Physics Engine.
 * Supports all 7 gamemodes (Cube, Ship, Ball, UFO, Wave, Robot, Spider),
 * Mini/Normal, Gravity Flip, Dual Mode, Mirror Portals, Speed Portals,
 * Teleports, Slopes, Pads, Orbs (including Dash Orbs), D/J/S/H blocks,
 * Color/Pulse/Move/Alpha/Toggle/Spawn/Shake triggers, and Practice Checkpoints.
 */
import { PHYSICS, SPEEDS, GAMEMODES, OBJ_TYPE, easeValue } from './constants.js';
import { sectionForPos } from './levelParser.js';

function rectsIntersect(ax1, ay1, ax2, ay2, bx1, by1, bx2, by2) {
  return ax1 < bx2 && ax2 > bx1 && ay1 < by2 && ay2 > by1;
}

function rectIntersectsCircle(rx1, ry1, rx2, ry2, cx, cy, r) {
  const closestX = Math.max(rx1, Math.min(cx, rx2));
  const closestY = Math.max(ry1, Math.min(cy, ry2));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < r * r;
}

function cloneColors(colorMap) {
  const out = {};
  for (const [k, v] of Object.entries(colorMap)) {
    out[k] = { ...v, hsv: v.hsv ? { ...v.hsv } : null };
  }
  return out;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export class PlayerState {
  constructor(id = 1) {
    this.id = id;
    this.reset();
  }

  reset() {
    this.x = 0;
    this.y = 15;
    this.prevX = 0;
    this.prevY = 15;
    this.yVel = 0;
    this.xVel = SPEEDS[0].xVel;
    this.speedMult = SPEEDS[0].mult;
    this.speedId = 0;
    this.gamemode = GAMEMODES.CUBE;
    this.mini = false;
    this.gravityFlipped = false;
    this.onGround = true;
    this.isRising = false;
    this.isDead = false;
    this.isHolding = false;
    this.justPressed = false;
    this.queuedHold = false;
    this.dashMode = 0; // 0: none, 1: straight dash, -1: flipped dash
    this.dashAngle = 0;
    this.robotHoldTimer = 0;
    this.rotation = 0;
    this.rotVel = 0;
    this.jumps = 0;
    this.noclip = false;
    this.lastGroundY = 15;
    this.touchedPad = null;
    this.touchedRing = null;
    this.trail = [];
    this.waveTrail = [];
    this.active = true;
  }

  get size() {
    if (this.gamemode === GAMEMODES.WAVE) {
      return this.mini ? 8 : 12;
    }
    return this.mini ? PHYSICS.PLAYER_SIZE * PHYSICS.MINI_SCALE : PHYSICS.PLAYER_SIZE;
  }

  get flipMod() {
    return this.gravityFlipped ? -1 : 1;
  }

  getOuterBounds() {
    const h = this.size / 2;
    return [this.x - h, this.y - h, this.x + h, this.y + h];
  }

  getInnerBounds() {
    const h = (this.size * PHYSICS.INNER_HITBOX_RATIO) / 2;
    return [this.x - h, this.y - h, this.x + h, this.y + h];
  }

  clone() {
    const p = new PlayerState(this.id);
    Object.assign(p, this);
    p.trail = [];
    p.waveTrail = [...this.waveTrail];
    p.touchedPad = null;
    p.touchedRing = null;
    return p;
  }
}

export class GameSimulation {
  constructor(parsedLevel, options = {}) {
    this.level = parsedLevel;
    this.sfx = options.sfx || null;
    this.practiceMode = !!options.practiceMode;
    this.autoCheckpoint = options.autoCheckpoint ?? true;
    this.timeScale = 1.0;

    this.p1 = new PlayerState(1);
    this.p2 = new PlayerState(2);
    this.p2.active = false;

    this.dualMode = false;
    this.mirrorTarget = 0;
    this.mirrorFactor = 0;
    this.camX = 0;
    this.camY = 0;
    this.camYCenter = 150;
    this.corridorFloor = 0;
    this.corridorCeiling = 1350;
    this.hasCorridor = false;

    this.attempts = 1;
    this.elapsedSec = 0;
    this.deadTimer = 0;
    this.completed = false;
    this.completeTimer = 0;
    this.shakeTimer = 0;
    this.shakeStrength = 0;

    this.colors = cloneColors(parsedLevel.initialColors);
    this.colorActions = [];
    this.pulseActions = [];
    this.moveActions = [];
    this.alphaActions = [];
    this.spawnQueue = [];
    this.checkpoints = [];
    this.particles = [];
    this.circleWaves = [];
    this.collectedCoins = new Set();
    this.triggeredUIDs = new Set();
    this.nextTriggerIdx = 0;

    this.autoCheckpointTimer = 0;
    this.enterEffectId = 0;

    this.reset(true);
  }

  reset(newAttempt = false) {
    if (newAttempt) this.attempts++;
    this.p1.reset();
    this.p2.reset();
    this.p2.active = false;

    this.colors = cloneColors(this.level.initialColors);
    this.colorActions = [];
    this.pulseActions = [];
    this.moveActions = [];
    this.alphaActions = [];
    this.spawnQueue = [];
    this.particles = [];
    this.circleWaves = [];
    this.triggeredUIDs.clear();
    this.nextTriggerIdx = 0;

    // Reset all mutable object states
    for (const obj of this.level.objects) {
      obj.x = obj.startX;
      obj.y = obj.startY;
      obj.alpha = 1;
      obj.toggledOn = true;
      obj.activatedP1 = false;
      obj.activatedP2 = false;
      if (obj.isTrigger) obj.trig.fired = false;
      if (!obj._baseBounds && obj.bounds) {
        obj._baseBounds = { ...obj.bounds };
      } else if (obj._baseBounds) {
        obj.bounds = { ...obj._baseBounds };
      }
      if (obj.slope) {
        if (!obj._baseSlope) {
          obj._baseSlope = {
            ...obj.slope,
            verts: obj.slope.verts.map(v => [...v]),
            leftEnd: [...obj.slope.leftEnd],
            rightEnd: [...obj.slope.rightEnd],
          };
        } else {
          obj.slope = {
            ...obj._baseSlope,
            verts: obj._baseSlope.verts.map(v => [...v]),
            leftEnd: [...obj._baseSlope.leftEnd],
            rightEnd: [...obj._baseSlope.rightEnd],
          };
        }
      }
    }

    for (const grp of this.level.groups.values()) {
      grp.alpha = 1;
      grp.offsetX = 0;
      grp.offsetY = 0;
      grp.colorOverride = null;
    }

    const s = this.level.settings;
    this.dualMode = s.dual;
    this.mirrorTarget = 0;
    this.mirrorFactor = 0;
    this.deadTimer = 0;
    this.completed = false;
    this.completeTimer = 0;
    this.shakeTimer = 0;
    this.enterEffectId = 0;
    this.collectedCoins.clear();

    this.setSpeed(this.p1, s.speed);
    this.setSpeed(this.p2, s.speed);
    this.setGamemode(this.p1, s.gamemode, 150);
    this.setGamemode(this.p2, s.gamemode, 150);
    this.setMini(this.p1, s.mini);
    this.setMini(this.p2, s.mini);
    if (s.flipGravity) {
      this.p1.gravityFlipped = true;
      this.p1.y = 270;
    }

    if (this.dualMode) {
      this.p2.active = true;
      this.p2.gravityFlipped = !this.p1.gravityFlipped;
      this.p2.y = this.corridorCeiling - this.p2.size / 2;
    }

    // Fire start triggers at X <= 0
    for (const trig of this.level.startTriggers) {
      this._activateTrigger(trig);
    }

    this.camX = 0;
    this.camY = 0;

    // Restore latest checkpoint if in Practice Mode
    if (this.practiceMode && this.checkpoints.length > 0) {
      this._restoreCheckpoint(this.checkpoints[this.checkpoints.length - 1]);
    }
  }

  saveCheckpoint() {
    if (this.p1.isDead || this.completed) return false;
    const cp = {
      p1: this.p1.clone(),
      p2: this.p2.clone(),
      dualMode: this.dualMode,
      mirrorTarget: this.mirrorTarget,
      camYCenter: this.camYCenter,
      corridorFloor: this.corridorFloor,
      corridorCeiling: this.corridorCeiling,
      hasCorridor: this.hasCorridor,
      colors: cloneColors(this.colors),
      nextTriggerIdx: this.nextTriggerIdx,
      elapsedSec: this.elapsedSec,
      groupStates: Array.from(this.level.groups.entries()).map(([gid, g]) => [
        gid,
        { alpha: g.alpha, offsetX: g.offsetX, offsetY: g.offsetY },
      ]),
      firedTriggers: this.level.triggers.filter(t => t.trig.fired).map(t => t.uid),
      toggledOff: this.level.objects.filter(o => !o.toggledOn).map(o => o.uid),
      coins: [...this.collectedCoins],
    };
    this.checkpoints.push(cp);
    this.circleWaves.push({ x: this.p1.x, y: this.p1.y, r: 8, maxR: 60, t: 0, dur: 0.45, color: '#22ff88' });
    return true;
  }

  deleteLastCheckpoint() {
    if (this.checkpoints.length > 0) {
      this.checkpoints.pop();
      return true;
    }
    return false;
  }

  clearCheckpoints() {
    this.checkpoints = [];
  }

  _restoreCheckpoint(cp) {
    this.p1 = cp.p1.clone();
    this.p2 = cp.p2.clone();
    this.dualMode = cp.dualMode;
    this.mirrorTarget = cp.mirrorTarget;
    this.mirrorFactor = cp.mirrorTarget;
    this.camYCenter = cp.camYCenter;
    this.corridorFloor = cp.corridorFloor;
    this.corridorCeiling = cp.corridorCeiling;
    this.hasCorridor = cp.hasCorridor;
    this.colors = cloneColors(cp.colors);
    this.nextTriggerIdx = cp.nextTriggerIdx;
    this.elapsedSec = cp.elapsedSec;
    this.collectedCoins = new Set(cp.coins);

    const firedSet = new Set(cp.firedTriggers);
    for (const tr of this.level.triggers) {
      tr.trig.fired = firedSet.has(tr.uid);
    }
    const offSet = new Set(cp.toggledOff);
    for (const obj of this.level.objects) {
      obj.toggledOn = !offSet.has(obj.uid);
    }
    for (const [gid, st] of cp.groupStates) {
      const grp = this.level.groups.get(gid);
      if (grp) {
        grp.alpha = st.alpha;
        if (st.offsetX !== 0 || st.offsetY !== 0) {
          this._shiftGroupObjects(grp, st.offsetX - grp.offsetX, st.offsetY - grp.offsetY);
          grp.offsetX = st.offsetX;
          grp.offsetY = st.offsetY;
        }
      }
    }
    this.camX = Math.max(0, this.p1.x - 160);
    this.camY = Math.max(0, this.p1.y - 120);
  }

  setSpeed(player, speedId) {
    const sp = SPEEDS[speedId] || SPEEDS[0];
    player.speedId = sp.id;
    player.xVel = sp.xVel;
    player.speedMult = sp.mult;
  }

  setMini(player, mini) {
    const wasMini = player.mini;
    player.mini = mini;
    if (wasMini !== mini && player.onGround) {
      // Keep bottom grounded cleanly
      const diff = (PHYSICS.PLAYER_SIZE - PHYSICS.PLAYER_SIZE * PHYSICS.MINI_SCALE) / 2;
      player.y += mini ? -diff * player.flipMod : diff * player.flipMod;
    }
  }

  setGamemode(player, mode, portalY = 150) {
    if (player.gamemode === mode && player.id === 1 && this.hasCorridor === (mode !== GAMEMODES.CUBE && mode !== GAMEMODES.ROBOT && mode !== GAMEMODES.SPIDER)) {
      return;
    }
    player.gamemode = mode;
    player.dashMode = 0;
    if (mode === GAMEMODES.SHIP || mode === GAMEMODES.UFO || mode === GAMEMODES.WAVE) {
      const center = portalY < 180 ? 150 : Math.floor(portalY / 30) * 30;
      this.camYCenter = center;
      this.corridorFloor = Math.max(0, center - 150);
      this.corridorCeiling = this.corridorFloor + 300;
      this.hasCorridor = true;
      if (mode === GAMEMODES.SHIP) player.yVel *= 0.5;
    } else if (mode === GAMEMODES.BALL) {
      const center = portalY < 150 ? 120 : Math.floor(portalY / 30) * 30;
      this.camYCenter = center;
      this.corridorFloor = Math.max(0, center - 120);
      this.corridorCeiling = this.corridorFloor + 240;
      this.hasCorridor = true;
    } else {
      this.hasCorridor = false;
      this.corridorFloor = 0;
      this.corridorCeiling = 9999;
      if (mode === GAMEMODES.CUBE || mode === GAMEMODES.ROBOT || mode === GAMEMODES.SPIDER) {
        player.rotation = Math.round(player.rotation / 90) * 90;
      }
    }
    if (mode === GAMEMODES.WAVE) {
      player.waveTrail.push({ x: player.x, y: player.y });
    }
  }

  pushInput(playerIndex = 0) {
    const targets = this.dualMode && playerIndex === 0 ? [this.p1, this.p2] :
      playerIndex === 2 && this.dualMode ? [this.p2] : [this.p1];
    for (const p of targets) {
      if (p.isDead || !p.active) continue;
      p.isHolding = true;
      p.justPressed = true;
      p.queuedHold = true;
      if ((p.gamemode === GAMEMODES.CUBE || p.gamemode === GAMEMODES.ROBOT || p.gamemode === GAMEMODES.SPIDER) && p.onGround) {
        p.jumps++;
      }
    }
  }

  releaseInput(playerIndex = 0) {
    const targets = this.dualMode && playerIndex === 0 ? [this.p1, this.p2] :
      playerIndex === 2 && this.dualMode ? [this.p2] : [this.p1];
    for (const p of targets) {
      p.isHolding = false;
      p.justPressed = false;
      p.queuedHold = false;
      p.dashMode = 0;
      p.robotHoldTimer = 0;
    }
  }

  flipGravity(player, flipped) {
    if (player.gravityFlipped !== flipped) {
      player.gravityFlipped = flipped;
      player.yVel *= 0.5;
      player.onGround = false;
      player.isRising = false;
      this.sfx?.playPortal();
    }
  }

  propellPlayer(player, force) {
    player.isRising = true;
    player.onGround = false;
    player.dashMode = 0;
    let v = player.flipMod * 16 * force * (player.mini ? 0.8 : 1.0);
    if (player.gamemode === GAMEMODES.BALL || player.gamemode === GAMEMODES.SPIDER) {
      v *= 0.6;
    }
    player.yVel = v;
    this.sfx?.playPad();
    this.circleWaves.push({ x: player.x, y: player.y, r: 6, maxR: 42, t: 0, dur: 0.3, color: '#fde047' });
  }

  activateRing(player, obj) {
    if (!(player.touchedRing === obj && player.queuedHold && player.isHolding)) return false;

    obj[player.id === 1 ? 'activatedP1' : 'activatedP2'] = true;
    player.queuedHold = false;
    player.isRising = true;
    player.onGround = false;
    player.dashMode = 0;

    let newYVel = PHYSICS.JUMP_HEIGHT;
    const type = obj.type;

    if (type === OBJ_TYPE.RING_DASH || type === OBJ_TYPE.RING_DASH_GRAV) {
      if (type === OBJ_TYPE.RING_DASH_GRAV) {
        this.flipGravity(player, !player.gravityFlipped);
      }
      player.dashMode = type === OBJ_TYPE.RING_DASH_GRAV ? -1 : 1;
      player.dashAngle = obj.rot || 0;
      player.yVel = 0;
      this.sfx?.playOrb();
      this.circleWaves.push({ x: obj.x, y: obj.y, r: 8, maxR: 52, t: 0, dur: 0.35, color: '#22ff66' });
      return true;
    }

    if (type === OBJ_TYPE.RING_DROP) {
      const dropMap = {
        [GAMEMODES.UFO]: -11.2,
        [GAMEMODES.SHIP]: -14,
        [GAMEMODES.WAVE]: -14,
        [GAMEMODES.SPIDER]: -16.5,
      };
      player.yVel = (dropMap[player.gamemode] ?? -15) * player.flipMod;
      if (player.gamemode === GAMEMODES.BALL) player.isHolding = false;
      this.sfx?.playOrb();
      this.circleWaves.push({ x: obj.x, y: obj.y, r: 8, maxR: 48, t: 0, dur: 0.3, color: '#111827' });
      return true;
    }

    if (type === OBJ_TYPE.RING_RED) {
      newYVel *= player.gamemode === GAMEMODES.BALL || player.gamemode === GAMEMODES.SPIDER ? 1.34 : 1.38;
    } else if (type === OBJ_TYPE.RING_PINK) {
      newYVel *= player.gamemode === GAMEMODES.SHIP ? 0.37 : player.gamemode === GAMEMODES.UFO ? 0.42 : 0.72;
    } else if (type === OBJ_TYPE.RING_GRAV) {
      newYVel *= 0.8;
    } else if (type === OBJ_TYPE.RING_GREEN) {
      if (player.gamemode === GAMEMODES.SHIP) newYVel *= 0.7;
      this.flipGravity(player, !player.gravityFlipped);
    }

    newYVel *= player.flipMod * (player.mini ? 0.8 : 1.0);
    if (player.gamemode === GAMEMODES.BALL || player.gamemode === GAMEMODES.SPIDER) {
      player.isHolding = false;
      newYVel *= 0.7;
    }
    player.yVel = newYVel;

    if (type === OBJ_TYPE.RING_GRAV) {
      this.flipGravity(player, !player.gravityFlipped);
    }

    const orbColors = {
      [OBJ_TYPE.RING_YELLOW]: '#fde047',
      [OBJ_TYPE.RING_PINK]: '#f472b6',
      [OBJ_TYPE.RING_RED]: '#ef4444',
      [OBJ_TYPE.RING_GRAV]: '#38bdf8',
      [OBJ_TYPE.RING_GREEN]: '#4ade80',
    };
    this.sfx?.playOrb();
    this.circleWaves.push({
      x: obj.x, y: obj.y, r: 8, maxR: 48, t: 0, dur: 0.32,
      color: orbColors[type] || '#fde047',
    });
    return true;
  }

  step(dtSeconds) {
    const dtClamped = Math.min(0.05, dtSeconds) * this.timeScale;
    if (dtClamped <= 0) return;

    if (this.completed) {
      this.completeTimer += dtClamped;
      this._updateEffects(dtClamped);
      return;
    }

    if (this.p1.isDead) {
      this.deadTimer += dtClamped;
      this._updateEffects(dtClamped);
      return;
    }

    this.elapsedSec += dtClamped;
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dtClamped);

    // Practice auto checkpoint every 3.5 seconds when safely grounded or steady
    if (this.practiceMode && this.autoCheckpoint && !this.p1.isDead) {
      this.autoCheckpointTimer += dtClamped;
      if (this.autoCheckpointTimer >= 3.5 && (this.p1.onGround || this.p1.gamemode === GAMEMODES.SHIP || this.p1.gamemode === GAMEMODES.WAVE || this.p1.gamemode === GAMEMODES.UFO)) {
        this.autoCheckpointTimer = 0;
        this.saveCheckpoint();
      }
    }

    // Update triggers & animated group/color actions
    this._updateTriggersByX(this.p1.x);
    this._updateActions(dtClamped);
    this._updateEffects(dtClamped);

    // Mirror smooth interpolation
    this.mirrorFactor += (this.mirrorTarget - this.mirrorFactor) * Math.min(1, dtClamped * 6);

    // 4-substep simulation identical to PlayLayer::update
    const frameStep = Math.min(2.0, dtClamped * 60.0);
    const subStep = frameStep / PHYSICS.SUBSTEPS;

    for (let s = 0; s < PHYSICS.SUBSTEPS; s++) {
      this._stepPlayer(this.p1, subStep, dtClamped / PHYSICS.SUBSTEPS);
      this._checkCollisions(this.p1);
      if (this.p1.isDead) break;

      if (this.dualMode && this.p2.active) {
        this._stepPlayer(this.p2, subStep, dtClamped / PHYSICS.SUBSTEPS);
        this._checkCollisions(this.p2);
        if (this.p2.isDead) {
          this.killPlayer(this.p1);
          break;
        }
      }
    }

    // Trail recording
    this._recordTrail(this.p1);
    if (this.dualMode && this.p2.active) this._recordTrail(this.p2);

    // Level completion check
    if (!this.p1.isDead && this.p1.x >= this.level.maxX) {
      this.completed = true;
      this.sfx?.stopMusic();
      this.sfx?.playWin();
      for (let i = 0; i < 36; i++) {
        const ang = (Math.PI * 2 * i) / 36;
        const spd = 120 + Math.random() * 240;
        this.particles.push({
          x: this.p1.x,
          y: this.p1.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: 5 + Math.random() * 6,
          life: 0,
          maxLife: 1.1 + Math.random() * 0.5,
          color: i % 2 === 0 ? '#fde047' : '#38bdf8',
        });
      }
    }
  }

  _recordTrail(player) {
    if (player.isDead) return;
    if (player.gamemode === GAMEMODES.WAVE) {
      const last = player.waveTrail[player.waveTrail.length - 1];
      if (!last || Math.hypot(player.x - last.x, player.y - last.y) > 4) {
        player.waveTrail.push({ x: player.x, y: player.y });
        if (player.waveTrail.length > 90) player.waveTrail.shift();
      }
    } else {
      player.trail.push({ x: player.x, y: player.y, rot: player.rotation, mini: player.mini });
      if (player.trail.length > 26) player.trail.shift();
    }
  }

  _stepPlayer(player, subStep, subSec) {
    player.prevX = player.x;
    player.prevY = player.y;

    const dtSlow = subStep * PHYSICS.DT_SCALE;
    const dx = subStep * player.xVel * player.speedMult;

    if (player.dashMode !== 0) {
      const rad = (-player.dashAngle * Math.PI) / 180;
      const spd = Math.hypot(dx, 0);
      player.x += Math.cos(rad) * spd;
      player.y += Math.sin(rad) * spd;
      player.yVel = 0;
      player.rotation += 14 * subStep * player.flipMod;
      player.touchedRing = null;
      player.touchedPad = null;
      return;
    }

    this._updateJump(player, dtSlow, dx, subSec);

    player.x += dx;
    if (player.gamemode === GAMEMODES.WAVE) {
      const slopeMult = player.mini ? 2.0 : 1.0;
      const dir = player.isHolding ? 1 : -1;
      player.y += dir * player.flipMod * dx * slopeMult;
      player.rotation = Math.atan2(-dir * player.flipMod * slopeMult, 1) * (180 / Math.PI);
    } else {
      player.y += dtSlow * player.yVel;
    }

    this._updateRotation(player, subStep);
    player.touchedRing = null;
    player.touchedPad = null;
  }

  _updateJump(player, dt, dx, subSec) {
    const flipMod = player.flipMod;
    const mode = player.gamemode;

    if (mode === GAMEMODES.WAVE) {
      return;
    }

    if (mode === GAMEMODES.SHIP || mode === GAMEMODES.UFO) {
      const pSize = player.mini ? 0.85 : 1.0;
      const upper = 8.0 / pSize;
      const lower = -6.4 / pSize;
      const falling = player.gravityFlipped ? player.yVel > PHYSICS.GRAVITY : player.yVel < PHYSICS.GRAVITY;

      if (mode === GAMEMODES.SHIP) {
        let accel = 0.8;
        if (player.isHolding) accel = -1.0;
        else if (!falling) accel = 1.2;
        const boost = (player.isHolding && falling) ? 0.5 : 0.4;
        player.yVel -= (PHYSICS.GRAVITY * dt * flipMod * accel * boost) / pSize;
      } else {
        // UFO
        if (player.isHolding && player.justPressed) {
          player.justPressed = false;
          const sizeMult = player.mini ? 8.0 : 7.0;
          const newVel = flipMod * sizeMult * pSize;
          if ((!player.gravityFlipped && player.yVel < newVel) || (player.gravityFlipped && player.yVel > newVel)) {
            player.yVel = newVel;
          }
          this.sfx?.playJump();
        }
        const gMult = !falling ? 1.2 : 0.8;
        player.yVel -= (PHYSICS.GRAVITY * dt * flipMod * gMult * 0.5) / pSize;
      }

      if (!player.gravityFlipped) {
        if (player.yVel < lower) player.yVel = lower;
        if (player.yVel > upper) player.yVel = upper;
      } else {
        if (player.yVel < -upper) player.yVel = -upper;
        if (player.yVel > -lower) player.yVel = -lower;
      }
      return;
    }

    if (mode === GAMEMODES.SPIDER) {
      if (player.isHolding && player.justPressed && player.onGround) {
        player.justPressed = false;
        player.isHolding = false;
        this._spiderTeleport(player);
        return;
      }
      if (!player.onGround) {
        player.yVel -= PHYSICS.GRAVITY * dt * flipMod;
        player.yVel = player.gravityFlipped ? Math.min(player.yVel, 15) : Math.max(player.yVel, -15);
      }
      return;
    }

    // Cube, Ball, Robot
    const pSize = player.mini ? 0.8 : 1.0;
    const gMult = mode === GAMEMODES.BALL ? 0.6 : 1.0;

    if (player.isHolding && player.onGround) {
      if (mode === GAMEMODES.BALL) {
        player.isHolding = false;
        player.onGround = false;
        player.isRising = true;
        this.flipGravity(player, !player.gravityFlipped);
        player.yVel = player.flipMod * PHYSICS.JUMP_HEIGHT * pSize * 0.6;
        return;
      }
      if (mode === GAMEMODES.ROBOT) {
        if (player.justPressed || !this._isInJBlock(player)) {
          player.justPressed = false;
          player.onGround = false;
          player.isRising = true;
          player.robotHoldTimer = 0.24;
          player.yVel = flipMod * PHYSICS.JUMP_HEIGHT * 0.68 * pSize;
          this.sfx?.playJump();
          return;
        }
      }
      // Cube (respects J-block 1813 which blocks hold-jumping)
      if (mode === GAMEMODES.CUBE && (player.justPressed || !this._isInJBlock(player))) {
        player.justPressed = false;
        player.onGround = false;
        player.isRising = true;
        player.yVel = flipMod * PHYSICS.JUMP_HEIGHT * pSize;
        this.sfx?.playJump();
        return;
      }
    }

    // Robot variable jump boost while holding
    if (mode === GAMEMODES.ROBOT && player.isHolding && player.robotHoldTimer > 0) {
      player.robotHoldTimer -= subSec;
      player.yVel += flipMod * 0.55 * dt * pSize;
    } else if (mode === GAMEMODES.ROBOT && !player.isHolding) {
      player.robotHoldTimer = 0;
    }

    player.yVel -= PHYSICS.GRAVITY * dt * flipMod * gMult;
    player.yVel = player.gravityFlipped ? Math.min(player.yVel, 15.0) : Math.max(player.yVel, -15.0);

    const falling = player.gravityFlipped ? player.yVel > PHYSICS.GRAVITY : player.yVel < PHYSICS.GRAVITY;
    if (player.isRising && falling) {
      player.isRising = false;
    }
    if (!player.gravityFlipped && player.yVel < -PHYSICS.GRAVITY * 2) player.onGround = false;
    if (player.gravityFlipped && player.yVel > PHYSICS.GRAVITY * 2) player.onGround = false;
  }

  _spiderTeleport(player) {
    const startY = player.y;
    const newFlipped = !player.gravityFlipped;
    const dir = newFlipped ? 1 : -1; // Teleport UP if flipping to upside-down, DOWN if flipping to normal
    const half = player.size / 2;
    let targetY = newFlipped
      ? (this.hasCorridor ? this.corridorCeiling - half : 1100)
      : (this.hasCorridor ? this.corridorFloor + half : half);

    const sec = sectionForPos(player.x);
    for (let s = Math.max(0, sec - 1); s <= Math.min(this.level.sections.length - 1, sec + 1); s++) {
      for (const obj of this.level.sections[s]) {
        if (!obj.toggledOn || !obj.bounds) continue;
        if (obj.type !== OBJ_TYPE.SOLID && obj.type !== OBJ_TYPE.SLOPE) continue;
        if (player.x + half <= obj.bounds.minX || player.x - half >= obj.bounds.maxX) continue;
        if (dir > 0 && obj.bounds.minY >= startY) {
          targetY = Math.min(targetY, obj.bounds.minY - half);
        } else if (dir < 0 && obj.bounds.maxY <= startY) {
          targetY = Math.max(targetY, obj.bounds.maxY + half);
        }
      }
    }

    player.gravityFlipped = newFlipped;
    player.y = targetY;
    player.yVel = 0;
    player.onGround = true;
    this.sfx?.playPortal();
    this.circleWaves.push({ x: player.x, y: startY, r: 4, maxR: 32, t: 0, dur: 0.25, color: '#a855f7' });
    this.circleWaves.push({ x: player.x, y: targetY, r: 4, maxR: 36, t: 0, dur: 0.25, color: '#a855f7' });
    this.particles.push({
      isBeam: true, x: player.x, y1: startY, y2: targetY, life: 0, maxLife: 0.16, color: '#c084fc',
    });
  }

  _updateRotation(player, subStep) {
    if (player.gamemode === GAMEMODES.SHIP) {
      const targetAngle = Math.atan2(-player.yVel * 0.9, player.xVel * player.speedMult) * (180 / Math.PI) * 0.75;
      player.rotation = lerp(player.rotation, targetAngle, Math.min(1, 0.22 * subStep));
    } else if (player.gamemode === GAMEMODES.BALL) {
      player.rotation += 7.2 * subStep * player.flipMod;
    } else if (player.gamemode === GAMEMODES.UFO || player.gamemode === GAMEMODES.ROBOT || player.gamemode === GAMEMODES.SPIDER) {
      player.rotation = lerp(player.rotation, 0, Math.min(1, 0.3 * subStep));
    } else if (player.gamemode === GAMEMODES.CUBE) {
      if (player.onGround) {
        const snap = Math.round(player.rotation / 90) * 90;
        player.rotation = lerp(player.rotation, snap, Math.min(1, 0.45 * subStep));
      } else {
        player.rotation += 7.3 * subStep * player.flipMod * (player.mini ? 1.25 : 1.0);
      }
    }
  }

  _isInJBlock(player) {
    const [px1, py1, px2, py2] = player.getOuterBounds();
    const sec = sectionForPos(player.x);
    for (let s = Math.max(0, sec - 1); s <= Math.min(this.level.sections.length - 1, sec + 1); s++) {
      for (const obj of this.level.sections[s]) {
        if (obj.id === 1813 && obj.toggledOn && obj.bounds) {
          if (rectsIntersect(px1, py1, px2, py2, obj.bounds.minX, obj.bounds.minY, obj.bounds.maxX, obj.bounds.maxY)) {
            return true;
          }
        }
      }
    }
    return false;
  }

  _checkCollisions(player) {
    const half = player.size / 2;

    // Ground & Ceiling boundary checks
    if (!this.hasCorridor) {
      if (!player.gravityFlipped) {
        if (player.y - half <= 0) {
          player.y = half;
          this._land(player, false);
        }
        const skyLimit = Math.max(1290, this.level.maxX > 0 ? 2200 : 1290);
        if (player.y > skyLimit) {
          this.killPlayer(player);
          return;
        }
      } else {
        if (player.y - half <= 0) {
          this.killPlayer(player);
          return;
        }
        if (player.y > 2200) {
          this.killPlayer(player);
          return;
        }
      }
    } else {
      if (player.y - half <= this.corridorFloor) {
        player.y = this.corridorFloor + half;
        if (!player.gravityFlipped) this._land(player, false);
        else player.yVel = Math.max(0, player.yVel);
      }
      if (player.y + half >= this.corridorCeiling) {
        player.y = this.corridorCeiling - half;
        if (player.gravityFlipped) this._land(player, true);
        else player.yVel = Math.min(0, player.yVel);
      }
    }

    const [px1, py1, px2, py2] = player.getOuterBounds();
    const [ix1, iy1, ix2, iy2] = player.getInnerBounds();

    let hasDBlock = false;
    let hasHBlock = false;
    const hazards = [];
    const solids = [];
    const slopes = [];

    const curSec = sectionForPos(player.x);
    const minSec = Math.max(0, curSec - 2);
    const maxSec = Math.min(this.level.sections.length - 1, curSec + 2);
    const seen = new Set();

    for (let s = minSec; s <= maxSec; s++) {
      const bucket = this.level.sections[s];
      for (let i = 0; i < bucket.length; i++) {
        const obj = bucket[i];
        if (!obj.toggledOn || seen.has(obj.uid)) continue;
        seen.add(obj.uid);

        if (obj.id === 1755 && obj.bounds && rectsIntersect(px1, py1, px2, py2, obj.bounds.minX, obj.bounds.minY, obj.bounds.maxX, obj.bounds.maxY)) {
          hasDBlock = true;
        }
        if (obj.id === 1859 && obj.bounds && rectsIntersect(px1, py1, px2, py2, obj.bounds.minX, obj.bounds.minY, obj.bounds.maxX, obj.bounds.maxY)) {
          hasHBlock = true;
        }
        if (obj.id === 1829 && player.dashMode !== 0 && obj.bounds && rectsIntersect(px1, py1, px2, py2, obj.bounds.minX, obj.bounds.minY, obj.bounds.maxX, obj.bounds.maxY)) {
          player.dashMode = 0;
        }

        if (!obj.bounds) continue;

        if (obj.type === OBJ_TYPE.HAZARD) {
          hazards.push(obj);
          continue;
        }
        if (obj.type === OBJ_TYPE.SOLID) {
          if (rectsIntersect(px1, py1, px2, py2, obj.bounds.minX, obj.bounds.minY, obj.bounds.maxX, obj.bounds.maxY)) {
            solids.push(obj);
          }
          continue;
        }
        if (obj.type === OBJ_TYPE.SLOPE && obj.slope) {
          if (rectsIntersect(px1, py1, px2, py2, obj.bounds.minX, obj.bounds.minY, obj.bounds.maxX, obj.bounds.maxY)) {
            slopes.push(obj);
          }
          continue;
        }

        // Interactive portals, pads, rings, coins, speed
        if (!rectsIntersect(px1, py1, px2, py2, obj.bounds.minX, obj.bounds.minY, obj.bounds.maxX, obj.bounds.maxY)) {
          continue;
        }

        const actKey = player.id === 1 ? 'activatedP1' : 'activatedP2';
        const isOrb = obj.type === OBJ_TYPE.RING_YELLOW || obj.type === OBJ_TYPE.RING_PINK ||
          obj.type === OBJ_TYPE.RING_GRAV || obj.type === OBJ_TYPE.RING_GREEN ||
          obj.type === OBJ_TYPE.RING_DROP || obj.type === OBJ_TYPE.RING_RED ||
          obj.type === OBJ_TYPE.RING_DASH || obj.type === OBJ_TYPE.RING_DASH_GRAV;

        if (isOrb) {
          if (!obj[actKey]) {
            player.touchedRing = obj;
            this.activateRing(player, obj);
          }
          continue;
        }

        if (obj[actKey]) continue;

        switch (obj.type) {
          case OBJ_TYPE.SECRET_COIN:
          case OBJ_TYPE.USER_COIN:
          case OBJ_TYPE.COLLECTIBLE:
            obj[actKey] = true;
            this.collectedCoins.add(obj.uid);
            this.sfx?.playCoin();
            this.circleWaves.push({ x: obj.x, y: obj.y, r: 6, maxR: 50, t: 0, dur: 0.4, color: '#fbbf24' });
            break;

          case OBJ_TYPE.PORTAL_GRAV_INV:
            obj[actKey] = true;
            this.flipGravity(player, true);
            break;
          case OBJ_TYPE.PORTAL_GRAV_NORM:
            obj[actKey] = true;
            this.flipGravity(player, false);
            break;
          case OBJ_TYPE.PORTAL_CUBE:
            obj[actKey] = true;
            this.setGamemode(player, GAMEMODES.CUBE, obj.y);
            this.sfx?.playPortal();
            break;
          case OBJ_TYPE.PORTAL_SHIP:
            obj[actKey] = true;
            this.setGamemode(player, GAMEMODES.SHIP, obj.y);
            this.sfx?.playPortal();
            break;
          case OBJ_TYPE.PORTAL_BALL:
            obj[actKey] = true;
            this.setGamemode(player, GAMEMODES.BALL, obj.y);
            this.sfx?.playPortal();
            break;
          case OBJ_TYPE.PORTAL_UFO:
            obj[actKey] = true;
            this.setGamemode(player, GAMEMODES.UFO, obj.y);
            this.sfx?.playPortal();
            break;
          case OBJ_TYPE.PORTAL_WAVE:
            obj[actKey] = true;
            this.setGamemode(player, GAMEMODES.WAVE, obj.y);
            this.sfx?.playPortal();
            break;
          case OBJ_TYPE.PORTAL_ROBOT:
            obj[actKey] = true;
            this.setGamemode(player, GAMEMODES.ROBOT, obj.y);
            this.sfx?.playPortal();
            break;
          case OBJ_TYPE.PORTAL_SPIDER:
            obj[actKey] = true;
            this.setGamemode(player, GAMEMODES.SPIDER, obj.y);
            this.sfx?.playPortal();
            break;

          case OBJ_TYPE.PORTAL_SIZE_MINI:
            obj[actKey] = true;
            this.setMini(player, true);
            this.sfx?.playPortal();
            break;
          case OBJ_TYPE.PORTAL_SIZE_NORM:
            obj[actKey] = true;
            this.setMini(player, false);
            this.sfx?.playPortal();
            break;

          case OBJ_TYPE.PORTAL_MIRROR_INV:
            obj[actKey] = true;
            this.mirrorTarget = 1;
            this.sfx?.playPortal();
            break;
          case OBJ_TYPE.PORTAL_MIRROR_NORM:
            obj[actKey] = true;
            this.mirrorTarget = 0;
            this.sfx?.playPortal();
            break;

          case OBJ_TYPE.PORTAL_DUAL:
            obj[actKey] = true;
            if (!this.dualMode) {
              this.dualMode = true;
              this.p2.active = true;
              this.p2.x = player.x;
              this.p2.y = Math.max(this.corridorFloor + half, Math.min(this.corridorCeiling - half, this.corridorCeiling - (player.y - this.corridorFloor)));
              this.p2.yVel = -player.yVel;
              this.p2.gravityFlipped = !player.gravityFlipped;
              this.p2.gamemode = player.gamemode;
              this.p2.mini = player.mini;
              this.p2.xVel = player.xVel;
              this.p2.speedMult = player.speedMult;
              this.sfx?.playPortal();
            }
            break;
          case OBJ_TYPE.PORTAL_SOLO:
            obj[actKey] = true;
            this.dualMode = false;
            this.p2.active = false;
            this.sfx?.playPortal();
            break;

          case OBJ_TYPE.PORTAL_TELEPORT:
            if (obj.id === 747 && !obj[actKey]) {
              obj[actKey] = true;
              player.y += obj.teleportYOffset || 0;
              this.sfx?.playPortal();
              this.circleWaves.push({ x: player.x, y: player.y, r: 6, maxR: 48, t: 0, dur: 0.3, color: '#38bdf8' });
            }
            break;

          case OBJ_TYPE.SPEED_PORTAL:
            obj[actKey] = true;
            if (obj.id === 201) this.setSpeed(player, 1);
            else if (obj.id === 200) this.setSpeed(player, 0);
            else if (obj.id === 202) this.setSpeed(player, 2);
            else if (obj.id === 203) this.setSpeed(player, 3);
            else if (obj.id === 1334) this.setSpeed(player, 4);
            this.sfx?.playPortal();
            break;

          case OBJ_TYPE.PAD_YELLOW:
            obj[actKey] = true;
            this.propellPlayer(player, PHYSICS.PAD_FORCES.YELLOW);
            break;
          case OBJ_TYPE.PAD_PINK:
            obj[actKey] = true;
            this.propellPlayer(player, PHYSICS.PAD_FORCES.PINK);
            break;
          case OBJ_TYPE.PAD_RED:
            obj[actKey] = true;
            this.propellPlayer(player, PHYSICS.PAD_FORCES.RED);
            break;
          case OBJ_TYPE.PAD_GRAV:
            obj[actKey] = true;
            this.propellPlayer(player, PHYSICS.PAD_FORCES.GRAVITY);
            this.flipGravity(player, !player.gravityFlipped);
            break;
        }
      }
    }

    // Resolve Slopes
    for (const sObj of slopes) {
      const sl = sObj.slope;
      const sampleX = Math.max(sl.leftEnd[0], Math.min(sl.rightEnd[0], player.x));
      const t = (sampleX - sl.leftEnd[0]) / Math.max(1e-4, sl.rightEnd[0] - sl.leftEnd[0]);
      const diagY = sl.leftEnd[1] + t * (sl.rightEnd[1] - sl.leftEnd[1]);

      if (sl.isFloor) {
        if (player.y - half <= diagY + 4 && player.prevY - half >= diagY - 16) {
          player.y = diagY + half;
          if (!player.gravityFlipped) {
            if (player.gamemode !== GAMEMODES.WAVE) {
              player.yVel = Math.max(0, player.yVel);
              this._land(player, false);
            }
          }
        } else if (player.prevX + half <= sl.minX + 4 && !sl.rising && player.y - half < sl.maxY - 6) {
          this.killPlayer(player);
          return;
        }
      } else {
        if (player.y + half >= diagY - 4 && player.prevY + half <= diagY + 16) {
          if (player.gamemode === GAMEMODES.SHIP || player.gamemode === GAMEMODES.UFO ||
              player.gamemode === GAMEMODES.BALL || player.gamemode === GAMEMODES.WAVE ||
              player.gravityFlipped || hasHBlock) {
            player.y = diagY - half;
            if (player.gravityFlipped && player.gamemode !== GAMEMODES.WAVE) {
              player.yVel = Math.min(0, player.yVel);
              this._land(player, true);
            } else if (player.gamemode !== GAMEMODES.WAVE) {
              player.yVel = Math.min(0, player.yVel);
            }
          } else {
            this.killPlayer(player);
            return;
          }
        }
      }
    }

    // Resolve Solid Blocks
    for (const bObj of solids) {
      const b = bObj.bounds;
      const [curX1, curY1, curX2, curY2] = player.getOuterBounds();
      if (!rectsIntersect(curX1, curY1, curX2, curY2, b.minX, b.minY, b.maxX, b.maxY)) continue;

      if (player.gamemode === GAMEMODES.WAVE) {
        if (hasDBlock && Math.abs(player.y - b.maxY) <= half + 5) {
          player.y = b.maxY + half;
          continue;
        }
        if (hasDBlock && Math.abs(player.y - b.minY) <= half + 5) {
          player.y = b.minY - half;
          continue;
        }
        this.killPlayer(player);
        return;
      }

      const prevBottom = player.prevY - half;
      const prevTop = player.prevY + half;
      const center = (b.minY + b.maxY) / 2;

      // Top landing
      if (!player.gravityFlipped || player.gamemode === GAMEMODES.SHIP || player.gamemode === GAMEMODES.UFO || player.gamemode === GAMEMODES.BALL) {
        if (prevBottom >= b.maxY - 12 && player.yVel <= 1.2 && player.y >= center) {
          player.y = b.maxY + half;
          this._land(player, player.gravityFlipped && (player.gamemode === GAMEMODES.SHIP || player.gamemode === GAMEMODES.BALL));
          continue;
        }
      }

      // Bottom / Ceiling landing
      if (player.gravityFlipped || player.gamemode === GAMEMODES.SHIP || player.gamemode === GAMEMODES.UFO || player.gamemode === GAMEMODES.BALL || hasHBlock) {
        if (prevTop <= b.minY + 12 && player.yVel >= -1.2 && player.y <= center) {
          player.y = b.minY - half;
          this._land(player, !player.gravityFlipped && (player.gamemode === GAMEMODES.SHIP || player.gamemode === GAMEMODES.BALL));
          continue;
        }
      }

      // Inner core wall crash check (matches PlayLayer / PlayerObject inner rect check)
      const [ci1, cy1, ci2, cy2] = player.getInnerBounds();
      if (rectsIntersect(ci1, cy1, ci2, cy2, b.minX, b.minY, b.maxX, b.maxY)) {
        this.killPlayer(player);
        return;
      }
      // Also crash if player center entered solid side head-on
      if (player.prevX + half <= b.minX + 6 && player.y < b.maxY - 6 && player.y > b.minY + 6) {
        this.killPlayer(player);
        return;
      }
    }

    // Resolve Hazards
    const [fx1, fy1, fx2, fy2] = player.getOuterBounds();
    for (const hObj of hazards) {
      if (hObj.radius > 0) {
        if (rectIntersectsCircle(fx1, fy1, fx2, fy2, hObj.x, hObj.y, hObj.radius)) {
          this.killPlayer(player);
          return;
        }
      } else if (rectsIntersect(fx1, fy1, fx2, fy2, hObj.bounds.minX, hObj.bounds.minY, hObj.bounds.maxX, hObj.bounds.maxY)) {
        this.killPlayer(player);
        return;
      }
    }
  }

  _land(player, reverse) {
    player.yVel = 0;
    if (!player.onGround && !reverse) {
      for (let i = 0; i < 4; i++) {
        this.particles.push({
          x: player.x - 4 + Math.random() * 8,
          y: player.y - (player.size / 2) * player.flipMod,
          vx: -40 - Math.random() * 60,
          vy: (20 + Math.random() * 50) * player.flipMod,
          size: 3 + Math.random() * 2,
          life: 0,
          maxLife: 0.25,
          color: '#ffffff',
        });
      }
    }
    player.onGround = true;
    player.isRising = false;
    player.lastGroundY = player.y;
  }

  killPlayer(player) {
    if (player.noclip || player.isDead) return;
    player.isDead = true;
    this.deadTimer = 0;
    this.sfx?.playDeath();
    this.shakeTimer = 0.28;
    this.shakeStrength = 7;

    for (let i = 0; i < 24; i++) {
      const ang = (Math.PI * 2 * i) / 24 + Math.random() * 0.2;
      const spd = 90 + Math.random() * 210;
      this.particles.push({
        x: player.x,
        y: player.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 4 + Math.random() * 6,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.3,
        color: i % 2 === 0 ? 'primary' : 'secondary',
      });
    }
    this.circleWaves.push({ x: player.x, y: player.y, r: 8, maxR: 75, t: 0, dur: 0.4, color: '#ffffff' });
  }

  _updateTriggersByX(px) {
    const triggers = this.level.triggers;
    while (this.nextTriggerIdx < triggers.length && triggers[this.nextTriggerIdx].x <= px) {
      const trigObj = triggers[this.nextTriggerIdx++];
      if (!trigObj.trig.spawnTriggered && !trigObj.trig.fired) {
        this._activateTrigger(trigObj);
      }
    }
  }

  _activateTrigger(obj) {
    const tr = obj.trig;
    if (tr.fired && !tr.multiTriggered) return;
    tr.fired = true;

    const id = obj.id;
    // Color Triggers: 29 (BG), 30 (Ground), 899 (Color), 900 (Ground2), 915 (Line), 105 (Obj)
    if (id === 29 || id === 30 || id === 899 || id === 900 || id === 915 || id === 105) {
      const chId = tr.targetColorId || 1;
      if (!this.colors[chId]) {
        this.colors[chId] = { r: 255, g: 255, b: 255, opacity: 1, blending: false, copyId: -1 };
      }
      const ch = this.colors[chId];
      let targetR = tr.r, targetG = tr.g, targetB = tr.b;
      if (tr.copiedColorId > -1 && this.colors[tr.copiedColorId]) {
        const src = this.colors[tr.copiedColorId];
        targetR = src.r; targetG = src.g; targetB = src.b;
      }
      if (tr.duration <= 0.01) {
        ch.r = targetR; ch.g = targetG; ch.b = targetB;
        ch.opacity = tr.opacity;
        ch.blending = tr.blending;
      } else {
        this.colorActions.push({
          chId,
          elapsed: 0,
          dur: tr.duration,
          fromR: ch.r, fromG: ch.g, fromB: ch.b, fromA: ch.opacity,
          toR: targetR, toG: targetG, toB: targetB, toA: tr.opacity,
        });
        ch.blending = tr.blending;
      }
      return;
    }

    // Pulse Trigger: 1006
    if (id === 1006) {
      const total = tr.fadeIn + tr.hold + tr.fadeOut;
      if (total <= 0) return;
      this.pulseActions.push({
        targetId: tr.targetGroupId,
        pulseType: tr.pulseType, // 0 = color channel, 1 = group
        r: tr.r, g: tr.g, b: tr.b,
        fadeIn: tr.fadeIn,
        hold: tr.hold,
        fadeOut: tr.fadeOut,
        elapsed: 0,
      });
      return;
    }

    // Move Trigger: 901
    if (id === 901 && tr.targetGroupId) {
      const grp = this.level.groups.get(tr.targetGroupId);
      if (!grp) return;
      if (tr.duration <= 0.01) {
        this._shiftGroupObjects(grp, tr.offsetX, tr.offsetY);
        grp.offsetX += tr.offsetX;
        grp.offsetY += tr.offsetY;
      } else {
        this.moveActions.push({
          groupId: tr.targetGroupId,
          offsetX: tr.offsetX,
          offsetY: tr.offsetY,
          appliedX: 0,
          appliedY: 0,
          duration: tr.duration,
          elapsed: 0,
          easing: tr.easing,
          easeRate: tr.easeRate,
        });
      }
      return;
    }

    // Alpha Trigger: 1007
    if (id === 1007 && tr.targetGroupId) {
      const grp = this.level.groups.get(tr.targetGroupId);
      if (!grp) return;
      if (tr.duration <= 0.01) {
        grp.alpha = tr.opacity;
      } else {
        this.alphaActions.push({
          groupId: tr.targetGroupId,
          from: grp.alpha,
          to: tr.opacity,
          duration: tr.duration,
          elapsed: 0,
        });
      }
      return;
    }

    // Toggle Trigger: 1049
    if (id === 1049 && tr.targetGroupId) {
      const grp = this.level.groups.get(tr.targetGroupId);
      if (grp) {
        for (const o of grp.objects) o.toggledOn = tr.activateGroup;
      }
      return;
    }

    // Spawn Trigger: 1268
    if (id === 1268 && tr.targetGroupId) {
      if (tr.spawnDelay <= 0.01) {
        this._fireSpawnGroup(tr.targetGroupId);
      } else {
        this.spawnQueue.push({ groupId: tr.targetGroupId, remaining: tr.spawnDelay });
      }
      return;
    }

    // Shake Trigger: 1520
    if (id === 1520) {
      this.shakeTimer = Math.max(this.shakeTimer, tr.duration || 0.4);
      this.shakeStrength = Math.max(this.shakeStrength, tr.shakeStrength || 4);
      return;
    }

    // Enter effects: 22..28
    if (id >= 22 && id <= 28) {
      this.enterEffectId = id - 21;
    }
  }

  _fireSpawnGroup(groupId) {
    const grp = this.level.groups.get(groupId);
    if (!grp) return;
    for (const o of grp.objects) {
      if (o.isTrigger && o.trig.spawnTriggered) {
        this._activateTrigger(o);
      }
    }
  }

  _shiftGroupObjects(grp, dx, dy) {
    if (dx === 0 && dy === 0) return;
    for (const o of grp.objects) {
      o.x += dx;
      o.y += dy;
      if (o.bounds) {
        o.bounds.minX += dx;
        o.bounds.maxX += dx;
        o.bounds.minY += dy;
        o.bounds.maxY += dy;
      }
      if (o.slope) {
        o.slope.minX += dx;
        o.slope.maxX += dx;
        o.slope.minY += dy;
        o.slope.maxY += dy;
        o.slope.leftEnd[0] += dx;
        o.slope.leftEnd[1] += dy;
        o.slope.rightEnd[0] += dx;
        o.slope.rightEnd[1] += dy;
        for (const v of o.slope.verts) {
          v[0] += dx;
          v[1] += dy;
        }
      }
    }
  }

  _updateActions(dt) {
    for (let i = this.colorActions.length - 1; i >= 0; i--) {
      const a = this.colorActions[i];
      a.elapsed += dt;
      const t = Math.min(1, a.elapsed / a.dur);
      const ch = this.colors[a.chId];
      if (ch) {
        ch.r = Math.round(lerp(a.fromR, a.toR, t));
        ch.g = Math.round(lerp(a.fromG, a.toG, t));
        ch.b = Math.round(lerp(a.fromB, a.toB, t));
        ch.opacity = lerp(a.fromA, a.toA, t);
      }
      if (t >= 1) this.colorActions.splice(i, 1);
    }

    for (let i = this.pulseActions.length - 1; i >= 0; i--) {
      const p = this.pulseActions[i];
      p.elapsed += dt;
      let weight = 0;
      if (p.elapsed < p.fadeIn) {
        weight = p.fadeIn > 0 ? p.elapsed / p.fadeIn : 1;
      } else if (p.elapsed < p.fadeIn + p.hold) {
        weight = 1;
      } else {
        const outElapsed = p.elapsed - p.fadeIn - p.hold;
        weight = p.fadeOut > 0 ? Math.max(0, 1 - outElapsed / p.fadeOut) : 0;
      }
      if (p.pulseType === 0) {
        if (!this.colors[p.targetId]) {
          this.colors[p.targetId] = { r: 255, g: 255, b: 255, opacity: 1, blending: false, copyId: -1 };
        }
        this.colors[p.targetId].pulse = weight > 0 ? { r: p.r, g: p.g, b: p.b, w: weight } : null;
      } else {
        const grp = this.level.groups.get(p.targetId);
        if (grp) grp.colorOverride = weight > 0 ? { r: p.r, g: p.g, b: p.b, w: weight } : null;
      }
      if (p.elapsed >= p.fadeIn + p.hold + p.fadeOut) {
        this.pulseActions.splice(i, 1);
      }
    }

    for (let i = this.moveActions.length - 1; i >= 0; i--) {
      const m = this.moveActions[i];
      m.elapsed += dt;
      const t = Math.min(1, m.elapsed / m.duration);
      const e = easeValue(t, m.easing, m.easeRate);
      const targetX = m.offsetX * e;
      const targetY = m.offsetY * e;
      const dx = targetX - m.appliedX;
      const dy = targetY - m.appliedY;
      m.appliedX = targetX;
      m.appliedY = targetY;
      const grp = this.level.groups.get(m.groupId);
      if (grp) {
        this._shiftGroupObjects(grp, dx, dy);
        grp.offsetX += dx;
        grp.offsetY += dy;
      }
      if (t >= 1) this.moveActions.splice(i, 1);
    }

    for (let i = this.alphaActions.length - 1; i >= 0; i--) {
      const a = this.alphaActions[i];
      a.elapsed += dt;
      const t = Math.min(1, a.elapsed / a.duration);
      const grp = this.level.groups.get(a.groupId);
      if (grp) grp.alpha = lerp(a.from, a.to, t);
      if (t >= 1) this.alphaActions.splice(i, 1);
    }

    for (let i = this.spawnQueue.length - 1; i >= 0; i--) {
      this.spawnQueue[i].remaining -= dt;
      if (this.spawnQueue[i].remaining <= 0) {
        this._fireSpawnGroup(this.spawnQueue[i].groupId);
        this.spawnQueue.splice(i, 1);
      }
    }
  }

  _updateEffects(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life += dt;
      if (!pt.isBeam) {
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy -= 420 * dt;
      }
      if (pt.life >= pt.maxLife) this.particles.splice(i, 1);
    }
    for (let i = this.circleWaves.length - 1; i >= 0; i--) {
      const w = this.circleWaves[i];
      w.t += dt;
      const k = Math.min(1, w.t / w.dur);
      w.r = lerp(6, w.maxR, 1 - Math.pow(1 - k, 2));
      if (k >= 1) this.circleWaves.splice(i, 1);
    }
  }

  getProgressPercent() {
    return Math.max(0, Math.min(100, (this.p1.x / this.level.maxX) * 100));
  }
}
