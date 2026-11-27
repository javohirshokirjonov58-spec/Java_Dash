/**
 * Core Geometry Dash / OpenGD physics constants, enums, level metadata, and customizations.
 * Constants derived directly from OpenGD Source/PlayerObject.cpp, PlayLayer.cpp, GameObject.h.
 */

export const PHYSICS = {
  PLAYER_SIZE: 30,
  MINI_SCALE: 0.6,
  INNER_HITBOX_RATIO: 0.25, // 7.5 / 30 from PlayLayer.cpp
  GRAVITY: 0.958199,
  JUMP_HEIGHT: 11.180032,
  DT_SCALE: 0.9, // dtSlow = dt * 0.9 in PlayerObject::update
  SUBSTEPS: 4, // PlayLayer::update divides step into 4 substeps
  PAD_FORCES: {
    YELLOW: 1.0,
    PINK: 0.65,
    RED: 1.25,
    GRAVITY: 0.8,
  },
};

export const SPEEDS = [
  { id: 0, label: '1x', xVel: 5.77, mult: 0.9, color: '#38bdf8' },   // Default 1x
  { id: 1, label: '0.5x', xVel: 5.98, mult: 0.7, color: '#fbbf24' }, // Slow
  { id: 2, label: '2x', xVel: 5.87, mult: 1.1, color: '#22c55e' },   // Fast
  { id: 3, label: '3x', xVel: 6.0, mult: 1.3, color: '#e879f9' },    // Very fast
  { id: 4, label: '4x', xVel: 6.0, mult: 1.6, color: '#f43f5e' },    // Extreme
];

export const GAMEMODES = {
  CUBE: 0,
  SHIP: 1,
  BALL: 2,
  UFO: 3,
  WAVE: 4,
  ROBOT: 5,
  SPIDER: 6,
};

export const GAMEMODE_NAMES = ['Cube', 'Ship', 'Ball', 'UFO', 'Wave', 'Robot', 'Spider'];

export const OBJ_TYPE = {
  SOLID: 0,
  HAZARD: 2,
  PORTAL_GRAV_INV: 3,
  PORTAL_GRAV_NORM: 4,
  PORTAL_SHIP: 5,
  PORTAL_CUBE: 6,
  DECO: 7,
  PAD_YELLOW: 8,
  PAD_PINK: 9,
  PAD_GRAV: 10,
  RING_YELLOW: 11,
  RING_PINK: 12,
  RING_GRAV: 13,
  PORTAL_MIRROR_INV: 14,
  PORTAL_MIRROR_NORM: 15,
  PORTAL_BALL: 16,
  PORTAL_SIZE_NORM: 17,
  PORTAL_SIZE_MINI: 18,
  PORTAL_UFO: 19,
  SPEED_PORTAL: 20,
  SECRET_COIN: 22,
  PORTAL_DUAL: 23,
  PORTAL_SOLO: 24,
  SLOPE: 25,
  PORTAL_WAVE: 26,
  PORTAL_ROBOT: 27,
  PORTAL_TELEPORT: 28,
  RING_GREEN: 29,
  COLLECTIBLE: 30,
  USER_COIN: 31,
  RING_DROP: 32,
  PORTAL_SPIDER: 33,
  PAD_RED: 34,
  RING_RED: 35,
  RING_CUSTOM: 36,
  RING_DASH: 37,
  RING_DASH_GRAV: 38,
  SPECIAL: 40,
};

export const LEVEL_METADATA = [
  { id: 1, name: 'Stereo Madness', artist: 'ForeverBound', diff: 'Easy', diffId: 1, stars: 1, bpm: 140, color: ['#287dff', '#0b1e59'] },
  { id: 2, name: 'Back On Track', artist: 'DJVI', diff: 'Easy', diffId: 1, stars: 2, bpm: 142, color: ['#d926c4', '#4b0747'] },
  { id: 3, name: 'Polargeist', artist: 'Step', diff: 'Normal', diffId: 2, stars: 3, bpm: 132, color: ['#22c55e', '#064e3b'] },
  { id: 4, name: 'Dry Out', artist: 'DJVI', diff: 'Normal', diffId: 2, stars: 4, bpm: 136, color: ['#fb7185', '#4c0519'] },
  { id: 5, name: 'Base After Base', artist: 'DJVI', diff: 'Hard', diffId: 3, stars: 5, bpm: 140, color: ['#38bdf8', '#0c4a6e'] },
  { id: 6, name: "Can't Let Go", artist: 'DJVI', diff: 'Hard', diffId: 3, stars: 6, bpm: 142, color: ['#a855f7', '#3b0764'] },
  { id: 7, name: 'Jumper', artist: 'Waterflame', diff: 'Harder', diffId: 4, stars: 7, bpm: 134, color: ['#f59e0b', '#78350f'] },
  { id: 8, name: 'Time Machine', artist: 'Waterflame', diff: 'Harder', diffId: 4, stars: 8, bpm: 143, color: ['#14b8a6', '#134e4a'] },
  { id: 9, name: 'Cycles', artist: 'DJVI', diff: 'Harder', diffId: 4, stars: 9, bpm: 140, color: ['#ef4444', '#7f1d1d'] },
  { id: 10, name: 'xStep', artist: 'DJVI', diff: 'Insane', diffId: 5, stars: 10, bpm: 154, color: ['#10b981', '#064e3b'] },
  { id: 11, name: 'Clutterfunk', artist: 'Waterflame', diff: 'Insane', diffId: 5, stars: 11, bpm: 140, color: ['#ec4899', '#831843'] },
  { id: 12, name: 'Theory of Everything', artist: 'DJ-Nate', diff: 'Insane', diffId: 5, stars: 12, bpm: 138, color: ['#6366f1', '#1e1b4b'] },
  { id: 13, name: 'Electroman Adventures', artist: 'Waterflame', diff: 'Insane', diffId: 5, stars: 10, bpm: 138, color: ['#06b6d4', '#164e63'] },
  { id: 14, name: 'Clubstep', artist: 'DJ-Nate', diff: 'Demon', diffId: 6, stars: 14, bpm: 128, color: ['#dc2626', '#180404'] },
  { id: 15, name: 'Electrodynamix', artist: 'DJ-Nate', diff: 'Insane', diffId: 5, stars: 12, bpm: 136, color: ['#f97316', '#431407'] },
  { id: 16, name: 'Hexagon Force', artist: 'Waterflame', diff: 'Insane', diffId: 5, stars: 12, bpm: 160, color: ['#0ea5e9', '#1e3a8a'] },
  { id: 17, name: 'Blast Processing', artist: 'Waterflame', diff: 'Harder', diffId: 4, stars: 10, bpm: 140, color: ['#3b82f6', '#172554'] },
  { id: 18, name: 'Theory of Everything 2', artist: 'DJ-Nate', diff: 'Demon', diffId: 6, stars: 14, bpm: 135, color: ['#8b5cf6', '#1e1b4b'] },
  { id: 19, name: 'Geometrical Dominator', artist: 'Waterflame', diff: 'Harder', diffId: 4, stars: 10, bpm: 136, color: ['#22c55e', '#14532d'] },
  { id: 20, name: 'Deadlocked', artist: 'F-777', diff: 'Demon', diffId: 6, stars: 15, bpm: 137, color: ['#f43f5e', '#1f0710'] },
  { id: 21, name: 'Fingerdash', artist: 'MDK', diff: 'Insane', diffId: 5, stars: 12, bpm: 130, color: ['#84cc16', '#1a2e05'] },
  { id: 3001, name: 'The Challenge', artist: 'RobTop Vault', diff: 'Hard', diffId: 3, stars: 3, bpm: 145, color: ['#eab308', '#422006'] },
];

export const COLOR_PALETTE = [
  '#7dff00', '#00ff55', '#00ffcc', '#00d9ff', '#0077ff', '#4b4bff',
  '#8b5cf6', '#c026d3', '#ff2d95', '#ff3b3b', '#ff7b00', '#ffd000',
  '#ffffff', '#cbd5e1', '#64748b', '#1e293b', '#000000', '#ff99c8',
  '#a5f3fc', '#bef264', '#fde047', '#fdba74', '#d8b4fe', '#fda4af',
];

export const ENDING_QUIPS = [
  'Awesome!', 'Good Job!', 'Well Done!', 'Impressive!',
  'Amazing!', 'Incredible!', 'Skillful!', 'Brilliant!',
  'You are... The One!', 'Challenge Breaker!', 'Not bad!',
  'Warp Speed!', 'DROP THE BEAT', 'SO FAST',
  'Ship part was cool!', 'Pump. It. Up.', 'Mukammal natija!',
];

export function easeValue(t, easeType = 0, rate = 2) {
  t = Math.max(0, Math.min(1, t));
  switch (easeType) {
    case 1: // EaseInOut
      return t < 0.5 ? 0.5 * Math.pow(t * 2, rate) : 1 - 0.5 * Math.pow((1 - t) * 2, rate);
    case 2: // EaseIn
      return Math.pow(t, rate);
    case 3: // EaseOut
      return 1 - Math.pow(1 - t, rate);
    case 4: // ElasticInOut
      if (t === 0 || t === 1) return t;
      return t < 0.5
        ? -0.5 * Math.pow(2, 20 * t - 10) * Math.sin((20 * t - 11.125) * ((2 * Math.PI) / 4.5))
        : 0.5 * Math.pow(2, -20 * t + 10) * Math.sin((20 * t - 11.125) * ((2 * Math.PI) / 4.5)) + 1;
    case 5: // ElasticIn
      if (t === 0 || t === 1) return t;
      return -Math.pow(2, 10 * t - 10) * Math.sin((t * 10 - 10.75) * ((2 * Math.PI) / 3));
    case 6: // ElasticOut
      if (t === 0 || t === 1) return t;
      return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
    case 10: // ExpoInOut
      if (t === 0 || t === 1) return t;
      return t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2;
    case 11: // ExpoIn
      return t === 0 ? 0 : Math.pow(2, 10 * t - 10);
    case 12: // ExpoOut
      return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
    case 13: // SineInOut
      return -(Math.cos(Math.PI * t) - 1) / 2;
    case 14: // SineIn
      return 1 - Math.cos((t * Math.PI) / 2);
    case 15: // SineOut
      return Math.sin((t * Math.PI) / 2);
    case 16: // BackInOut
    case 17: // BackIn
    case 18: { // BackOut
      const c1 = 1.70158;
      const c3 = c1 + 1;
      if (easeType === 17) return c3 * t * t * t - c1 * t * t;
      if (easeType === 18) return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
      const c2 = c1 * 1.525;
      return t < 0.5
        ? (Math.pow(2 * t, 2) * ((c2 + 1) * 2 * t - c2)) / 2
        : (Math.pow(2 * t - 2, 2) * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2;
    }
    default:
      return t;
  }
}
