/**
 * Persistent Save Data & Localization Manager (inspired by OpenGD GameManager).
 */

const SAVE_KEY = 'java_dash_save_v1';

const DEFAULT_SAVE = {
  playerName: 'JavaDasher',
  lang: 'uz', // 'uz' | 'en'
  musicVol: 0.65,
  sfxVol: 0.8,
  autoRetry: true,
  showHitboxes: false,
  lowDetail: false,
  practiceAutoCheckpoint: true,
  primaryColor: '#7dff00',
  secondaryColor: '#00d9ff',
  glowEnabled: true,
  icons: {
    0: 0, // Cube (0..11)
    1: 0, // Ship (0..5)
    2: 0, // Ball (0..5)
    3: 0, // UFO (0..5)
    4: 0, // Wave (0..5)
    5: 0, // Robot (0..3)
    6: 0, // Spider (0..3)
  },
  trailStyle: 0, // 0: Glow Ribbon, 1: Dashed Neon, 2: Rainbow Spark, 3: Pixel Trail
  deathEffect: 0, // 0: Shatter, 1: Firework, 2: Shockwave
  levels: {}, // { [id]: { normal: 0..100, practice: 0..100, coins: [bool,bool,bool], attempts: n } }
  customLevels: [], // Saved custom user levels
  stats: {
    stars: 0,
    coins: 0,
    jumps: 0,
    attempts: 0,
    completed: 0,
  },
};

export const STRINGS = {
  uz: {
    subtitle: "OpenGD fizikasi asosida yaratilgan ritmik arkada",
    play: "O'YNASH",
    levelsTitle: "BOSQICHLAR",
    garage: "IKONKALAR",
    editor: "MUHARRIR",
    stats: "STATISTIKA",
    settings: "SOZLAMALAR",
    quickPlay: "Tez Boshlash",
    back: "ORQAGA",
    normalMode: "Oddiy Rejim",
    practiceMode: "Mashq Rejimi",
    attempt: "Urinish",
    jumps: "Sakrash",
    time: "Vaqt",
    stars: "Yulduzlar",
    coins: "Tangalar",
    completed: "Bajarilgan",
    levelComplete: "BOSQICH TUGADI!",
    practiceComplete: "MASHQ TUGADI!",
    paused: "PAUZA",
    resume: "DAVOM ETISH",
    restart: "QAYTA BOSHLASH",
    exitMenu: "MENYUGA CHIQISH",
    hitboxes: "Hitbox ko'rsatish",
    autoRetry: "Avto-qayta urinish",
    lowDetail: "Yengil grafika (LDM)",
    autoCheckpoint: "Avto-checkpoint (Mashq)",
    musicVol: "Musiqa ovozi",
    sfxVol: "Effekt ovozi",
    language: "Til / Language",
    playerName: "O'yinchi ismi",
    primaryColor: "Asosiy rang",
    secondaryColor: "Ikkilamchi rang",
    glow: "Neon porlash",
    trail: "Iz effekti",
    deathFx: "Portlash effekti",
    controlsDesktop: "Kompyuter: Space / W / ↑ / Sichqoncha | P: Pauza | R: Qayta | Z/X: Checkpoint",
    controlsMobile: "Telefon: Ekranga bosing yoki ushlab turing | O'ngda: Mashq tugmalari",
    tapToJump: "SAKRASH / UCHISH UCHUN BOSING",
    dualHint: "IKKI O'YINCHI: Chap = Yuqori | O'ng = Pastki",
    newBest: "YANGI REKORD!",
    createLevel: "YANGI BOSQICH",
    testPlay: "SINAB KO'RISH",
    saveLevel: "SAQLASH",
    clearLevel: "TOZALASH",
    exportStr: "KOD OLISH",
    importStr: "KOD QO'YISH",
    customLevels: "O'zimning Bosqichlarim",
    officialLevels: "Rasmiy Bosqichlar",
    loading: "Bosqich yuklanmoqda...",
    checkpointAdded: "Checkpoint qo'yildi!",
  },
  en: {
    subtitle: 'Rhythm Platformer Powered by OpenGD Physics',
    play: 'PLAY',
    levelsTitle: 'LEVELS',
    garage: 'ICON KIT',
    editor: 'EDITOR',
    stats: 'STATS',
    settings: 'SETTINGS',
    quickPlay: 'Quick Play',
    back: 'BACK',
    normalMode: 'Normal Mode',
    practiceMode: 'Practice Mode',
    attempt: 'Attempt',
    jumps: 'Jumps',
    time: 'Time',
    stars: 'Stars',
    coins: 'Coins',
    completed: 'Completed',
    levelComplete: 'LEVEL COMPLETE!',
    practiceComplete: 'PRACTICE COMPLETE!',
    paused: 'PAUSED',
    resume: 'RESUME',
    restart: 'RESTART',
    exitMenu: 'EXIT TO MENU',
    hitboxes: 'Show Hitboxes',
    autoRetry: 'Auto-Retry',
    lowDetail: 'Low Detail Mode (LDM)',
    autoCheckpoint: 'Auto-Checkpoint (Practice)',
    musicVol: 'Music Volume',
    sfxVol: 'SFX Volume',
    language: 'Language / Til',
    playerName: 'Player Name',
    primaryColor: 'Primary Color',
    secondaryColor: 'Secondary Color',
    glow: 'Neon Glow',
    trail: 'Motion Trail',
    deathFx: 'Death Effect',
    controlsDesktop: 'PC: Space / W / ↑ / Click | P: Pause | R: Restart | Z/X: Checkpoint',
    controlsMobile: 'Mobile: Tap or Hold anywhere | Side buttons: Practice checkpoints',
    tapToJump: 'TAP OR HOLD TO JUMP / FLY',
    dualHint: 'DUAL: Tap or split touch',
    newBest: 'NEW BEST!',
    createLevel: 'NEW LEVEL',
    testPlay: 'PLAYTEST',
    saveLevel: 'SAVE',
    clearLevel: 'CLEAR',
    exportStr: 'EXPORT',
    importStr: 'IMPORT',
    customLevels: 'Custom Levels',
    officialLevels: 'Official Levels',
    loading: 'Loading level...',
    checkpointAdded: 'Checkpoint set!',
  },
};

export function loadSave() {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(SAVE_KEY) : null;
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_SAVE),
      ...parsed,
      icons: { ...DEFAULT_SAVE.icons, ...(parsed.icons || {}) },
      stats: { ...DEFAULT_SAVE.stats, ...(parsed.stats || {}) },
      levels: parsed.levels || {},
      customLevels: Array.isArray(parsed.customLevels) ? parsed.customLevels : [],
    };
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function writeSave(save) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function recalcStats(save, levelMetaList) {
  let stars = 0;
  let coins = 0;
  let completed = 0;
  for (const meta of levelMetaList) {
    const prog = save.levels[meta.id];
    if (!prog) continue;
    if (prog.normal >= 100) {
      stars += meta.stars;
      completed++;
    }
    if (Array.isArray(prog.coins)) {
      coins += prog.coins.filter(Boolean).length;
    }
  }
  save.stats.stars = stars;
  save.stats.coins = coins;
  save.stats.completed = completed;
}
