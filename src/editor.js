/**
 * Touch & Mouse Friendly Level Editor for Java Dash.
 * Builds standard Geometry Dash level strings compatible with OpenGD / Java Dash parser.
 */
import { parseDecompressedLevel } from './levelParser.js';
import { OBJ_TYPE } from './constants.js';

export const EDITOR_PALETTE = [
  { cat: 'Blocks', items: [
    { id: 1, label: 'Block' },
    { id: 40, label: 'Slab' },
    { id: 143, label: 'Brick' },
    { id: 91, label: 'Neon' },
    { id: 483, label: 'Slope 1:1' },
    { id: 484, label: 'Slope 2:1' },
  ]},
  { cat: 'Hazards', items: [
    { id: 8, label: 'Spike' },
    { id: 39, label: 'Short' },
    { id: 103, label: 'Mini' },
    { id: 9, label: 'Pit' },
    { id: 88, label: 'Saw' },
    { id: 918, label: 'Beast' },
  ]},
  { cat: 'Pads & Orbs', items: [
    { id: 35, label: 'Y-Pad', dy: -13 },
    { id: 140, label: 'P-Pad', dy: -13 },
    { id: 1332, label: 'R-Pad', dy: -13 },
    { id: 67, label: 'B-Pad', dy: -13 },
    { id: 36, label: 'Y-Orb' },
    { id: 141, label: 'P-Orb' },
    { id: 84, label: 'B-Orb' },
    { id: 1022, label: 'G-Orb' },
    { id: 1704, label: 'Dash' },
  ]},
  { cat: 'Portals', items: [
    { id: 12, label: 'Cube' },
    { id: 13, label: 'Ship' },
    { id: 47, label: 'Ball' },
    { id: 111, label: 'UFO' },
    { id: 660, label: 'Wave' },
    { id: 745, label: 'Robot' },
    { id: 1331, label: 'Spider' },
    { id: 10, label: 'Grav-' },
    { id: 11, label: 'Grav+' },
    { id: 101, label: 'Mini' },
    { id: 99, label: 'Big' },
    { id: 286, label: 'Dual' },
    { id: 287, label: 'Solo' },
  ]},
  { cat: 'Speed & Coin', items: [
    { id: 201, label: '0.5x' },
    { id: 200, label: '1x' },
    { id: 202, label: '2x' },
    { id: 203, label: '3x' },
    { id: 1334, label: '4x' },
    { id: 142, label: 'Coin' },
  ]},
];

export class LevelEditor {
  constructor(canvas, objectCatalog) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.catalog = objectCatalog;
    this.objects = [];
    this.camX = -60;
    this.camY = -30;
    this.zoom = 1.15;
    this.tool = 'place'; // 'place' | 'erase' | 'pan'
    this.selectedId = 1;
    this.selectedRot = 0;
    this.selectedFlipX = false;
    this.bgColor = [30, 64, 175];
    this.groundColor = [15, 23, 82];
    this.levelName = 'My Custom Level';

    this.dragging = false;
    this.lastPointer = null;
    this.dpr = 1;
    this.viewW = 800;
    this.viewH = 450;

    this._seedStarter();
  }

  _seedStarter() {
    this.objects = [
      { id: 1, x: 465, y: 15, rot: 0, flipX: false },
      { id: 1, x: 495, y: 15, rot: 0, flipX: false },
      { id: 8, x: 495, y: 45, rot: 0, flipX: false },
      { id: 35, x: 645, y: 2, rot: 0, flipX: false },
      { id: 1, x: 765, y: 75, rot: 0, flipX: false },
      { id: 1, x: 795, y: 75, rot: 0, flipX: false },
      { id: 142, x: 795, y: 115, rot: 0, flipX: false },
      { id: 13, x: 975, y: 105, rot: 0, flipX: false },
      { id: 8, x: 1185, y: 15, rot: 0, flipX: false },
      { id: 8, x: 1215, y: 15, rot: 0, flipX: false },
      { id: 12, x: 1395, y: 105, rot: 0, flipX: false },
    ];
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const r = this.canvas.getBoundingClientRect();
    this.viewW = Math.max(300, r.width);
    this.viewH = Math.max(200, r.height);
    this.canvas.width = Math.round(this.viewW * this.dpr);
    this.canvas.height = Math.round(this.viewH * this.dpr);
  }

  screenToWorld(sx, sy) {
    const floorScreenY = this.viewH * 0.78;
    const wx = (sx / this.zoom) + this.camX;
    const wy = ((floorScreenY - sy) / this.zoom) + this.camY;
    return [wx, wy];
  }

  handlePointerDown(sx, sy) {
    this.dragging = true;
    this.lastPointer = [sx, sy];
    if (this.tool === 'pan') return;
    this._applyAtScreen(sx, sy);
  }

  handlePointerMove(sx, sy) {
    if (!this.dragging || !this.lastPointer) return;
    if (this.tool === 'pan') {
      const dx = (sx - this.lastPointer[0]) / this.zoom;
      const dy = (sy - this.lastPointer[1]) / this.zoom;
      this.camX = Math.max(-120, this.camX - dx);
      this.camY = Math.max(-90, this.camY + dy);
      this.lastPointer = [sx, sy];
    } else if (this.tool === 'erase') {
      this._applyAtScreen(sx, sy);
    }
  }

  handlePointerUp() {
    this.dragging = false;
    this.lastPointer = null;
  }

  _applyAtScreen(sx, sy) {
    const [wx, wy] = this.screenToWorld(sx, sy);
    const gx = Math.floor(wx / 30) * 30 + 15;
    const gy = Math.floor(wy / 30) * 30 + 15;
    if (gx < 180 || gy < 0) return;

    if (this.tool === 'erase') {
      this.objects = this.objects.filter(o => Math.hypot(o.x - wx, o.y - wy) > 18);
      return;
    }

    // Place snapped object (adjust pads to floor height)
    const palItem = EDITOR_PALETTE.flatMap(c => c.items).find(it => it.id === this.selectedId);
    const finalY = gy + (palItem?.dy || 0);
    // Avoid exact duplicate at same cell & id
    const exists = this.objects.find(o => Math.abs(o.x - gx) < 4 && Math.abs(o.y - finalY) < 4 && o.id === this.selectedId);
    if (!exists) {
      this.objects.push({
        id: this.selectedId,
        x: gx,
        y: finalY,
        rot: this.selectedRot,
        flipX: this.selectedFlipX,
      });
    }
  }

  toLevelString() {
    const [br, bg, bb] = this.bgColor;
    const [gr, gg, gb] = this.groundColor;
    const hdr = `kS29,1_${br}_2_${bg}_3_${bb}_4_0_5_0,kS30,1_${gr}_2_${gg}_3_${gb}_4_0_5_0,kA2,0,kA3,0,kA4,0`;
    const parts = [hdr];
    for (const o of this.objects) {
      let s = `1,${o.id},2,${o.x},3,${o.y}`;
      if (o.rot) s += `,6,${o.rot}`;
      if (o.flipX) s += `,4,1`;
      parts.push(s);
    }
    return parts.join(';');
  }

  loadFromLevelString(str) {
    const parsed = parseDecompressedLevel(str, this.catalog);
    this.objects = parsed.objects.filter(o => !o.isTrigger).map(o => ({
      id: o.id,
      x: o.startX,
      y: o.startY,
      rot: o.rot || 0,
      flipX: !!o.flipX,
    }));
    const bg = parsed.initialColors[1000];
    const g = parsed.initialColors[1001];
    if (bg) this.bgColor = [bg.r, bg.g, bg.b];
    if (g) this.groundColor = [g.r, g.g, g.b];
  }

  toParsedLevel() {
    return parseDecompressedLevel(this.toLevelString(), this.catalog);
  }

  render() {
    const ctx = this.ctx;
    const W = this.viewW;
    const H = this.viewH;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    const [br, bg, bb] = this.bgColor;
    ctx.fillStyle = `rgb(${Math.round(br * 0.55)},${Math.round(bg * 0.55)},${Math.round(bb * 0.55)})`;
    ctx.fillRect(0, 0, W, H);

    const floorScreenY = H * 0.78;
    ctx.save();
    ctx.translate(0, floorScreenY);
    ctx.scale(this.zoom, -this.zoom);
    ctx.translate(-this.camX, -this.camY);

    // Grid lines
    const minGX = Math.floor(this.camX / 30) * 30;
    const maxGX = this.camX + W / this.zoom + 30;
    const minGY = Math.max(0, Math.floor(this.camY / 30) * 30);
    const maxGY = this.camY + H / this.zoom + 30;

    ctx.strokeStyle = 'rgba(255,255,255,0.11)';
    ctx.lineWidth = 1 / this.zoom;
    ctx.beginPath();
    for (let x = minGX; x <= maxGX; x += 30) {
      ctx.moveTo(x, minGY);
      ctx.lineTo(x, maxGY);
    }
    for (let y = minGY; y <= maxGY; y += 30) {
      ctx.moveTo(minGX, y);
      ctx.lineTo(maxGX, y);
    }
    ctx.stroke();

    // Start safety zone marker
    ctx.fillStyle = 'rgba(34, 255, 136, 0.12)';
    ctx.fillRect(0, 0, 180, 420);
    ctx.strokeStyle = '#22ff88';
    ctx.lineWidth = 2 / this.zoom;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, 420);
    ctx.stroke();

    // Floor line
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5 / this.zoom;
    ctx.beginPath();
    ctx.moveTo(minGX - 300, 0);
    ctx.lineTo(maxGX + 300, 0);
    ctx.stroke();

    // Draw placed objects
    for (const o of this.objects) {
      const def = this.catalog[o.id] || { t: OBJ_TYPE.SOLID };
      ctx.save();
      ctx.translate(o.x, o.y);
      if (o.rot) ctx.rotate((-o.rot * Math.PI) / 180);
      if (o.flipX) ctx.scale(-1, 1);

      if (def.t === OBJ_TYPE.HAZARD) {
        ctx.fillStyle = '#090d1a';
        ctx.strokeStyle = '#ff4d6d';
        ctx.lineWidth = 2;
        if (def.r) {
          ctx.beginPath();
          ctx.arc(0, 0, def.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(-14, -14);
          ctx.lineTo(0, 14);
          ctx.lineTo(14, -14);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      } else if (def.t === OBJ_TYPE.SLOPE) {
        const w = o.id === 484 ? 60 : 30;
        ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-w / 2, -15);
        ctx.lineTo(w / 2, -15);
        ctx.lineTo(w / 2, 15);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (def.t === OBJ_TYPE.PAD_YELLOW || def.t === OBJ_TYPE.PAD_PINK || def.t === OBJ_TYPE.PAD_RED || def.t === OBJ_TYPE.PAD_GRAV) {
        ctx.fillStyle = def.t === OBJ_TYPE.PAD_PINK ? '#f472b6' : def.t === OBJ_TYPE.PAD_RED ? '#ef4444' : def.t === OBJ_TYPE.PAD_GRAV ? '#38bdf8' : '#fde047';
        ctx.beginPath();
        ctx.arc(0, -2, 12, 0, Math.PI);
        ctx.fill();
      } else if (def.t === OBJ_TYPE.RING_YELLOW || def.t === OBJ_TYPE.RING_PINK || def.t === OBJ_TYPE.RING_GRAV || def.t === OBJ_TYPE.RING_GREEN || def.t === OBJ_TYPE.RING_DASH) {
        ctx.strokeStyle = def.t === OBJ_TYPE.RING_PINK ? '#f472b6' : def.t === OBJ_TYPE.RING_GRAV ? '#38bdf8' : def.t === OBJ_TYPE.RING_GREEN || def.t === OBJ_TYPE.RING_DASH ? '#4ade80' : '#fde047';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.stroke();
      } else if (def.t === OBJ_TYPE.SECRET_COIN) {
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();
      } else if (def.t === OBJ_TYPE.SPEED_PORTAL) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-8, -12); ctx.lineTo(8, 0); ctx.lineTo(-8, 12);
        ctx.stroke();
      } else if (def.t >= 3 && def.t <= 33) {
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, 0, 12, 36, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const h = o.id === 40 ? 14 : 30;
        ctx.fillStyle = 'rgba(15,23,42,0.85)';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.fillRect(-15, -h / 2, 30, h);
        ctx.strokeRect(-15, -h / 2, 30, h);
      }
      ctx.restore();
    }

    ctx.restore();
    ctx.restore();
  }
}
