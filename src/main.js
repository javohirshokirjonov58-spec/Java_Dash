/**
 * Java Dash Main Application Controller.
 * Connects OpenGD level data, physics simulation, Canvas 2D renderer,
 * Web Audio synth, Garage/Icon Kit, Level Editor, and responsive PC + Mobile controls.
 */
import { LEVEL_METADATA, GAMEMODES, GAMEMODE_NAMES, COLOR_PALETTE, SPEEDS, ENDING_QUIPS } from './constants.js';
import { decodeLevelString, parseDecompressedLevel } from './levelParser.js';
import { GameSimulation } from './physics.js';
import { GameRenderer, drawPlayerIcon } from './renderer.js';
import { SoundEngine } from './audio.js';
import { LevelEditor, EDITOR_PALETTE } from './editor.js';
import { loadSave, writeSave, recalcStats, STRINGS } from './storage.js';

const $ = (id) => document.getElementById(id);

class JavaDashApp {
  constructor() {
    this.save = loadSave();
    this.sound = new SoundEngine();
    this.sound.setVolumes(this.save.musicVol, this.save.sfxVol);

    this.canvas = $('game-canvas');
    this.renderer = new GameRenderer(this.canvas);
    this.catalog = null;
    this.rawLevels = null;

    this.mode = 'menu'; // 'menu' | 'levels' | 'garage' | 'editor' | 'play'
    this.levelTab = 'official'; // 'official' | 'custom'
    this.selectedIdx = 0;
    this.sim = null;
    this.activeMeta = null;
    this.isEditorTest = false;
    this.paused = false;
    this.lastFrameTime = performance.now();
    this.activePointers = new Map();

    this.garageMode = GAMEMODES.CUBE;
    this.editor = null;
    this.editorCat = 0;

    this._bindEvents();
    this._applyLanguage();
    this._resize();
    window.addEventListener('resize', () => this._resize());
    this._initAssets();
    requestAnimationFrame((t) => this._loop(t));
  }

  t(key) {
    return (STRINGS[this.save.lang] || STRINGS.uz)[key] || key;
  }

  _applyLanguage() {
    const lang = this.save.lang;
    $('btn-lang').textContent = lang.toUpperCase();
    $('sel-lang').value = lang;
    for (const el of document.querySelectorAll('[data-i18n]')) {
      const k = el.getAttribute('data-i18n');
      if (STRINGS[lang]?.[k]) el.textContent = STRINGS[lang][k];
    }
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    $('lbl-controls-tip').textContent = isTouch ? this.t('controlsMobile') : this.t('controlsDesktop');
    $('lbl-subtitle').textContent = this.t('subtitle');
    $('mobile-tap-banner').textContent = this.t('tapToJump');
    $('lbl-loading').textContent = this.t('loading');
    this._refreshProfileBadges();
  }

  _refreshProfileBadges() {
    recalcStats(this.save, LEVEL_METADATA);
    $('lbl-player-name').textContent = this.save.playerName;
    $('lbl-stars').textContent = this.save.stats.stars;
    $('lbl-coins').textContent = this.save.stats.coins;
    $('lbl-levels-stars').textContent = this.save.stats.stars;
  }

  async _initAssets() {
    try {
      const [catRes, lvlRes] = await Promise.all([
        fetch('./assets/data/objectCatalog.json'),
        fetch('./assets/data/mainLevels.json'),
      ]);
      this.catalog = await catRes.json();
      this.rawLevels = await lvlRes.json();
      this.editor = new LevelEditor($('editor-canvas'), this.catalog);
      this._initGarageUI();
      this._initEditorUI();
      $('overlay-loading').classList.add('hidden');
      this._showScreen('menu');
    } catch (err) {
      $('lbl-loading').textContent = 'Error loading assets. Serve over HTTP (npm start / GitHub Pages).';
      console.error(err);
    }
  }

  _resize() {
    this.renderer.resize();
    if (this.editor && this.mode === 'editor') this.editor.resize();
  }

  _showScreen(name) {
    this.mode = name;
    for (const id of ['screen-menu', 'screen-levels', 'screen-garage', 'screen-editor', 'screen-play']) {
      $(id).classList.toggle('hidden', id !== `screen-${name}`);
    }
    if (name === 'levels') this._renderLevelSelect();
    if (name === 'garage') this._renderGarage();
    if (name === 'editor' && this.editor) {
      setTimeout(() => this.editor.resize(), 0);
    }
    if (name !== 'play') {
      $('overlay-pause').classList.add('hidden');
      $('overlay-complete').classList.add('hidden');
    }
  }

  // --- LEVEL LOADING & GAMEPLAY ---
  async startOfficialLevel(meta, practice = false) {
    $('overlay-loading').classList.remove('hidden');
    try {
      const compressed = this.rawLevels[String(meta.id)];
      const rawStr = await decodeLevelString(compressed);
      const parsed = parseDecompressedLevel(rawStr, this.catalog);
      this.isEditorTest = false;
      this._launchSimulation(parsed, meta, practice);
    } finally {
      $('overlay-loading').classList.add('hidden');
    }
  }

  startCustomLevel(customObj, practice = false, fromEditor = false) {
    const parsed = parseDecompressedLevel(customObj.data, this.catalog);
    const meta = {
      id: customObj.id,
      name: customObj.name || 'Custom Level',
      artist: this.save.playerName,
      diff: 'Custom',
      stars: 0,
      bpm: 138,
      color: ['#0ea5e9', '#1e1b4b'],
    };
    this.isEditorTest = fromEditor;
    this._launchSimulation(parsed, meta, practice);
  }

  _launchSimulation(parsed, meta, practice) {
    this.activeMeta = meta;
    this.paused = false;
    this.activePointers.clear();
    this.sim = new GameSimulation(parsed, {
      sfx: this.sound,
      practiceMode: practice,
      autoCheckpoint: this.save.practiceAutoCheckpoint,
    });
    this.save.stats.attempts++;
    writeSave(this.save);

    $('overlay-pause').classList.add('hidden');
    $('overlay-complete').classList.add('hidden');
    $('practice-controls').classList.toggle('hidden', !practice);
    $('hud-practice-badge').style.display = practice ? 'inline-block' : 'none';
    const banner = $('mobile-tap-banner');
    banner.style.opacity = '1';
    setTimeout(() => { banner.style.opacity = '0'; }, 3500);
    this._showScreen('play');
    this.sound.startMusic(meta.id, meta.bpm, false);
  }

  _exitGameplay() {
    this.sound.stopMusic();
    this.activePointers.clear();
    if (this.sim) {
      this._recordProgress();
    }
    this.sim = null;
    if (this.isEditorTest) {
      this.isEditorTest = false;
      this._showScreen('editor');
    } else {
      this._showScreen('levels');
    }
  }

  _recordProgress() {
    if (!this.sim || !this.activeMeta || this.isEditorTest) return;
    const pct = Math.min(100, Math.floor(this.sim.getProgressPercent()));
    const id = this.activeMeta.id;
    if (!this.save.levels[id]) {
      this.save.levels[id] = { normal: 0, practice: 0, coins: [false, false, false], attempts: 0 };
    }
    const rec = this.save.levels[id];
    if (this.sim.practiceMode) {
      rec.practice = Math.max(rec.practice || 0, this.sim.completed ? 100 : pct);
    } else {
      rec.normal = Math.max(rec.normal || 0, this.sim.completed ? 100 : pct);
      if (this.sim.completed && this.sim.collectedCoins.size > 0) {
        const count = Math.min(3, this.sim.collectedCoins.size);
        for (let i = 0; i < count; i++) rec.coins[i] = true;
      }
    }
    this.save.stats.jumps += this.sim.p1.jumps;
    this.sim.p1.jumps = 0;
    recalcStats(this.save, LEVEL_METADATA);
    writeSave(this.save);
    this._refreshProfileBadges();
  }

  // --- LEVEL SELECT CAROUSEL ---
  _renderLevelSelect() {
    $('tab-official').classList.toggle('active', this.levelTab === 'official');
    $('tab-custom').classList.toggle('active', this.levelTab === 'custom');

    const host = $('level-card-host');
    const dots = $('level-dots');

    if (this.levelTab === 'official') {
      this.selectedIdx = Math.max(0, Math.min(LEVEL_METADATA.length - 1, this.selectedIdx));
      const meta = LEVEL_METADATA[this.selectedIdx];
      const prog = this.save.levels[meta.id] || { normal: 0, practice: 0, coins: [false, false, false] };
      const [c1, c2] = meta.color;

      host.innerHTML = `
        <div class="level-banner" id="btn-card-play" style="background:linear-gradient(135deg, ${c1}, ${c2});">
          <div>
            <div style="font-size:0.75rem; font-weight:800; opacity:0.85;">#${this.selectedIdx + 1} / ${LEVEL_METADATA.length}</div>
            <h2 class="level-name">${meta.name}</h2>
            <div class="level-artist">🎵 ${meta.artist} • ${meta.bpm} BPM</div>
          </div>
          <div class="diff-badge">
            <span>${meta.diff}</span>
            <span style="color:#fbbf24;">★ ${meta.stars}</span>
          </div>
        </div>

        <div class="progress-group">
          <div class="progress-label"><span>${this.t('normalMode')}</span><span>${prog.normal || 0}%</span></div>
          <div class="progress-track"><div class="progress-fill" style="width:${prog.normal || 0}%"></div></div>
        </div>

        <div class="progress-group">
          <div class="progress-label"><span>${this.t('practiceMode')}</span><span>${prog.practice || 0}%</span></div>
          <div class="progress-track"><div class="progress-fill practice" style="width:${prog.practice || 0}%"></div></div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-top:4px;">
          <div style="display:flex; gap:6px; font-size:1.25rem;">
            ${[0, 1, 2].map(i => `<span style="opacity:${prog.coins?.[i] ? 1 : 0.28};">🪙</span>`).join('')}
          </div>
          <div style="display:flex; gap:8px;">
            <button id="btn-card-practice" class="gd-btn small purple">💎 ${this.t('practiceMode')}</button>
            <button id="btn-card-normal" class="gd-btn small">▶ ${this.t('play')}</button>
          </div>
        </div>
      `;

      $('btn-card-play').onclick = () => this.startOfficialLevel(meta, false);
      $('btn-card-normal').onclick = () => this.startOfficialLevel(meta, false);
      $('btn-card-practice').onclick = () => this.startOfficialLevel(meta, true);

      dots.innerHTML = LEVEL_METADATA.map((m, i) =>
        `<span class="dot ${i === this.selectedIdx ? 'active' : ''}" data-idx="${i}" title="${m.name}"></span>`
      ).join('');
      for (const d of dots.querySelectorAll('.dot')) {
        d.onclick = () => { this.selectedIdx = +d.dataset.idx; this._renderLevelSelect(); };
      }
    } else {
      const list = this.save.customLevels;
      if (list.length === 0) {
        host.innerHTML = `
          <div style="text-align:center; padding:24px;">
            <p style="opacity:0.85; margin-bottom:14px;">Hali bosqich yaratilmagan / No custom levels yet</p>
            <button id="btn-open-editor-empty" class="gd-btn">🛠 ${this.t('createLevel')}</button>
          </div>
        `;
        $('btn-open-editor-empty').onclick = () => this._showScreen('editor');
        dots.innerHTML = '';
      } else {
        this.selectedIdx = Math.max(0, Math.min(list.length - 1, this.selectedIdx));
        const item = list[this.selectedIdx];
        host.innerHTML = `
          <div class="level-banner" id="btn-custom-play" style="background:linear-gradient(135deg, #0ea5e9, #312e81);">
            <div>
              <h2 class="level-name">${item.name}</h2>
              <div class="level-artist">By ${this.save.playerName}</div>
            </div>
            <div class="diff-badge"><span>Custom</span></div>
          </div>
          <div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;">
            <button id="btn-custom-edit" class="gd-btn small blue">✏ Edit</button>
            <button id="btn-custom-del" class="gd-btn small red">🗑</button>
            <button id="btn-custom-practice" class="gd-btn small purple">💎</button>
            <button id="btn-custom-go" class="gd-btn small">▶ ${this.t('play')}</button>
          </div>
        `;
        $('btn-custom-play').onclick = () => this.startCustomLevel(item, false);
        $('btn-custom-go').onclick = () => this.startCustomLevel(item, false);
        $('btn-custom-practice').onclick = () => this.startCustomLevel(item, true);
        $('btn-custom-edit').onclick = () => {
          this.editor.levelName = item.name;
          $('ed-name').value = item.name;
          this.editor.loadFromLevelString(item.data);
          this._showScreen('editor');
        };
        $('btn-custom-del').onclick = () => {
          this.save.customLevels.splice(this.selectedIdx, 1);
          writeSave(this.save);
          this.selectedIdx = 0;
          this._renderLevelSelect();
        };
        dots.innerHTML = list.map((_, i) => `<span class="dot ${i === this.selectedIdx ? 'active' : ''}" data-idx="${i}"></span>`).join('');
        for (const d of dots.querySelectorAll('.dot')) {
          d.onclick = () => { this.selectedIdx = +d.dataset.idx; this._renderLevelSelect(); };
        }
      }
    }
  }

  // --- GARAGE / ICON KIT ---
  _initGarageUI() {
    const modeTabs = $('garage-mode-tabs');
    modeTabs.innerHTML = GAMEMODE_NAMES.map((name, i) =>
      `<button class="tab-btn ${i === 0 ? 'active' : ''}" data-mode="${i}">${name}</button>`
    ).join('');
    for (const btn of modeTabs.querySelectorAll('.tab-btn')) {
      btn.onclick = () => {
        this.garageMode = +btn.dataset.mode;
        this._renderGarage();
      };
    }

    $('input-player-name').value = this.save.playerName;
    $('input-player-name').oninput = (e) => {
      this.save.playerName = e.target.value.trim() || 'JavaDasher';
      writeSave(this.save);
      this._refreshProfileBadges();
    };

    $('chk-glow').checked = this.save.glowEnabled;
    $('chk-glow').onchange = (e) => {
      this.save.glowEnabled = e.target.checked;
      writeSave(this.save);
      this._renderGarage();
    };

    $('sel-trail').value = String(this.save.trailStyle || 0);
    $('sel-trail').onchange = (e) => {
      this.save.trailStyle = +e.target.value;
      writeSave(this.save);
    };

    $('garage-preview').onclick = () => {
      this.sound.playJump();
    };
  }

  _renderGarage() {
    const mode = this.garageMode;
    for (const btn of $('garage-mode-tabs').querySelectorAll('.tab-btn')) {
      btn.classList.toggle('active', +btn.dataset.mode === mode);
    }

    const counts = [12, 6, 6, 6, 6, 4, 4];
    const grid = $('garage-icon-grid');
    grid.innerHTML = '';
    const selectedIcon = this.save.icons[mode] || 0;

    for (let i = 0; i < counts[mode]; i++) {
      const cell = document.createElement('button');
      cell.className = `icon-cell ${i === selectedIcon ? 'selected' : ''}`;
      const c = document.createElement('canvas');
      c.width = 44; c.height = 44;
      const cx = c.getContext('2d');
      cx.translate(22, 22);
      drawPlayerIcon(cx, mode, i, 26, this.save.primaryColor, this.save.secondaryColor, false);
      cell.appendChild(c);
      cell.onclick = () => {
        this.save.icons[mode] = i;
        writeSave(this.save);
        this.sound.playOrb();
        this._renderGarage();
      };
      grid.appendChild(cell);
    }

    const renderSwatches = (hostId, key) => {
      const host = $(hostId);
      host.innerHTML = '';
      for (const col of COLOR_PALETTE) {
        const sw = document.createElement('button');
        sw.className = `color-swatch ${this.save[key] === col ? 'selected' : ''}`;
        sw.style.background = col;
        sw.onclick = () => {
          this.save[key] = col;
          writeSave(this.save);
          this._renderGarage();
        };
        host.appendChild(sw);
      }
    };
    renderSwatches('primary-color-grid', 'primaryColor');
    renderSwatches('secondary-color-grid', 'secondaryColor');

    // Update big preview
    const prev = $('garage-preview');
    const pctx = prev.getContext('2d');
    pctx.clearRect(0, 0, prev.width, prev.height);
    pctx.save();
    pctx.translate(prev.width / 2, prev.height / 2);
    drawPlayerIcon(pctx, mode, this.save.icons[mode] || 0, 44, this.save.primaryColor, this.save.secondaryColor, this.save.glowEnabled);
    pctx.restore();
  }

  // --- LEVEL EDITOR UI ---
  _initEditorUI() {
    const catTabs = $('ed-cat-tabs');
    catTabs.innerHTML = EDITOR_PALETTE.map((c, i) =>
      `<button class="tab-btn ${i === 0 ? 'active' : ''}" data-cat="${i}">${c.cat}</button>`
    ).join('');
    for (const btn of catTabs.querySelectorAll('.tab-btn')) {
      btn.onclick = () => {
        this.editorCat = +btn.dataset.cat;
        this._renderEditorPalette();
      };
    }
    this._renderEditorPalette();

    const ec = $('editor-canvas');
    const getPos = (e) => {
      const r = ec.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    ec.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      ec.setPointerCapture(e.pointerId);
      this.editor.handlePointerDown(...getPos(e));
    });
    ec.addEventListener('pointermove', (e) => {
      this.editor.handlePointerMove(...getPos(e));
    });
    ec.addEventListener('pointerup', () => this.editor.handlePointerUp());
    ec.addEventListener('pointercancel', () => this.editor.handlePointerUp());

    const setTool = (tool) => {
      this.editor.tool = tool;
      $('btn-ed-place').classList.toggle('active', tool === 'place');
      $('btn-ed-erase').classList.toggle('active', tool === 'erase');
      $('btn-ed-pan').classList.toggle('active', tool === 'pan');
    };
    $('btn-ed-place').onclick = () => setTool('place');
    $('btn-ed-erase').onclick = () => setTool('erase');
    $('btn-ed-pan').onclick = () => setTool('pan');
    $('btn-ed-rot').onclick = () => { this.editor.selectedRot = (this.editor.selectedRot + 90) % 360; };
    $('btn-ed-flip').onclick = () => { this.editor.selectedFlipX = !this.editor.selectedFlipX; };
    $('btn-ed-clear').onclick = () => { this.editor.objects = []; };
    $('btn-ed-test').onclick = () => {
      const data = this.editor.toLevelString();
      this.startCustomLevel({ id: 'editor_test', name: $('ed-name').value || 'Playtest', data }, false, true);
    };
    $('btn-ed-save').onclick = () => {
      const name = ($('ed-name').value || 'Custom Level').trim();
      const data = this.editor.toLevelString();
      const existing = this.save.customLevels.find(c => c.name === name);
      if (existing) existing.data = data;
      else this.save.customLevels.push({ id: `custom_${Date.now()}`, name, data });
      writeSave(this.save);
      this.sound.playCoin();
    };
    $('btn-ed-export').onclick = () => {
      const str = this.editor.toLevelString();
      const input = prompt('Level Code (copy or paste new GD code):', str);
      if (input && input !== str && input.includes(',')) {
        this.editor.loadFromLevelString(input);
      }
    };
    $('btn-ed-back').onclick = () => this._showScreen('menu');
  }

  _renderEditorPalette() {
    for (const btn of $('ed-cat-tabs').querySelectorAll('.tab-btn')) {
      btn.classList.toggle('active', +btn.dataset.cat === this.editorCat);
    }
    const itemsHost = $('ed-items');
    const items = EDITOR_PALETTE[this.editorCat].items;
    itemsHost.innerHTML = items.map(it =>
      `<button class="pal-item ${this.editor.selectedId === it.id ? 'selected' : ''}" data-id="${it.id}">${it.label}</button>`
    ).join('');
    for (const b of itemsHost.querySelectorAll('.pal-item')) {
      b.onclick = () => {
        this.editor.selectedId = +b.dataset.id;
        this.editor.tool = 'place';
        $('btn-ed-place').classList.add('active');
        $('btn-ed-erase').classList.remove('active');
        $('btn-ed-pan').classList.remove('active');
        this._renderEditorPalette();
      };
    }
  }

  // --- EVENTS & INPUTS (PC + MOBILE) ---
  _bindEvents() {
    // Menu
    $('btn-play').onclick = () => { this.sound.ensureContext(); this._showScreen('levels'); };
    $('btn-garage').onclick = () => { this.sound.ensureContext(); this._showScreen('garage'); };
    $('btn-editor').onclick = () => { this.sound.ensureContext(); this._showScreen('editor'); };
    $('btn-quick-play').onclick = () => { this.sound.ensureContext(); this.startOfficialLevel(LEVEL_METADATA[0], false); };
    $('btn-lang').onclick = () => {
      this.save.lang = this.save.lang === 'uz' ? 'en' : 'uz';
      writeSave(this.save);
      this._applyLanguage();
    };
    $('btn-settings').onclick = () => this._openSettings();
    $('btn-close-settings').onclick = () => $('overlay-settings').classList.add('hidden');
    $('btn-stats').onclick = () => this._openStats();
    $('btn-close-stats').onclick = () => $('overlay-stats').classList.add('hidden');
    $('btn-menu-profile').onclick = () => this._openStats();

    // Level select
    $('btn-levels-back').onclick = () => this._showScreen('menu');
    $('tab-official').onclick = () => { this.levelTab = 'official'; this.selectedIdx = 0; this._renderLevelSelect(); };
    $('tab-custom').onclick = () => { this.levelTab = 'custom'; this.selectedIdx = 0; this._renderLevelSelect(); };
    $('btn-prev-level').onclick = () => {
      const len = this.levelTab === 'official' ? LEVEL_METADATA.length : Math.max(1, this.save.customLevels.length);
      this.selectedIdx = (this.selectedIdx - 1 + len) % len;
      this._renderLevelSelect();
    };
    $('btn-next-level').onclick = () => {
      const len = this.levelTab === 'official' ? LEVEL_METADATA.length : Math.max(1, this.save.customLevels.length);
      this.selectedIdx = (this.selectedIdx + 1) % len;
      this._renderLevelSelect();
    };

    // Swipe gesture on level carousel for mobile
    let swipeStartX = null;
    const carousel = $('level-carousel');
    carousel.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      swipeStartX = e.clientX;
    });
    carousel.addEventListener('pointerup', (e) => {
      if (swipeStartX === null) return;
      const dx = e.clientX - swipeStartX;
      swipeStartX = null;
      if (Math.abs(dx) > 45) {
        if (dx < 0) $('btn-next-level').click();
        else $('btn-prev-level').click();
      }
    });

    // Garage
    $('btn-garage-back').onclick = () => this._showScreen('menu');

    // Settings
    $('sel-lang').onchange = (e) => { this.save.lang = e.target.value; writeSave(this.save); this._applyLanguage(); };
    $('rng-music').oninput = (e) => { this.save.musicVol = +e.target.value; this.sound.setVolumes(this.save.musicVol, this.save.sfxVol); writeSave(this.save); };
    $('rng-sfx').oninput = (e) => { this.save.sfxVol = +e.target.value; this.sound.setVolumes(this.save.musicVol, this.save.sfxVol); writeSave(this.save); };
    $('chk-auto-retry').onchange = (e) => { this.save.autoRetry = e.target.checked; writeSave(this.save); };
    $('chk-auto-cp').onchange = (e) => { this.save.practiceAutoCheckpoint = e.target.checked; writeSave(this.save); };
    $('chk-hitboxes').onchange = (e) => { this.save.showHitboxes = e.target.checked; writeSave(this.save); };
    $('chk-ldm').onchange = (e) => { this.save.lowDetail = e.target.checked; writeSave(this.save); };

    // Gameplay HUD
    $('btn-pause').onclick = () => this._togglePause(true);
    $('btn-hud-restart').onclick = () => this.sim?.reset(true);
    $('btn-hud-hitbox').onclick = () => {
      this.save.showHitboxes = !this.save.showHitboxes;
      writeSave(this.save);
    };

    // Practice checkpoint buttons (stop propagation so touch never triggers/cancels jump!)
    const stopTouch = (el, fn) => {
      el.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); fn(); });
    };
    stopTouch($('btn-cp-add'), () => this.sim?.saveCheckpoint());
    stopTouch($('btn-cp-del'), () => this.sim?.deleteLastCheckpoint());

    // Pause overlay
    $('btn-resume').onclick = () => this._togglePause(false);
    $('btn-pause-restart').onclick = () => { this._togglePause(false); this.sim?.reset(true); };
    $('btn-toggle-practice').onclick = () => {
      if (!this.sim) return;
      this.sim.practiceMode = !this.sim.practiceMode;
      if (!this.sim.practiceMode) this.sim.clearCheckpoints();
      $('practice-controls').classList.toggle('hidden', !this.sim.practiceMode);
      $('hud-practice-badge').style.display = this.sim.practiceMode ? 'inline-block' : 'none';
      this._togglePause(false);
      this.sim.reset(true);
    };
    $('btn-pause-exit').onclick = () => this._exitGameplay();
    $('rng-pause-music').oninput = (e) => { this.save.musicVol = +e.target.value; this.sound.setVolumes(this.save.musicVol, this.save.sfxVol); writeSave(this.save); };
    $('rng-pause-sfx').oninput = (e) => { this.save.sfxVol = +e.target.value; this.sound.setVolumes(this.save.musicVol, this.save.sfxVol); writeSave(this.save); };
    $('chk-pause-hitbox').onchange = (e) => { this.save.showHitboxes = e.target.checked; writeSave(this.save); };

    // End complete overlay
    $('btn-end-replay').onclick = () => {
      $('overlay-complete').classList.add('hidden');
      this.sim?.clearCheckpoints();
      this.sim?.reset(true);
      this.sound.startMusic(this.activeMeta.id, this.activeMeta.bpm, false);
    };
    $('btn-end-next').onclick = () => {
      $('overlay-complete').classList.add('hidden');
      const idx = LEVEL_METADATA.findIndex(m => m.id === this.activeMeta?.id);
      if (idx >= 0 && idx + 1 < LEVEL_METADATA.length) {
        this.selectedIdx = idx + 1;
        this.startOfficialLevel(LEVEL_METADATA[this.selectedIdx], false);
      } else {
        this._exitGameplay();
      }
    };
    $('btn-end-menu').onclick = () => this._exitGameplay();

    // Gameplay Pointer / Multi-Touch on Canvas
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'play' || this.paused || !this.sim) return;
      e.preventDefault();
      this.sound.ensureContext();
      this.canvas.setPointerCapture?.(e.pointerId);
      const halfScreen = window.innerWidth / 2;
      const pIdx = this.sim.dualMode && this.sim.level.settings.twoPlayer ? (e.clientX < halfScreen ? 1 : 2) : 0;
      this.activePointers.set(e.pointerId, pIdx);
      this.sim.pushInput(pIdx);
    });

    const releasePtr = (e) => {
      if (!this.activePointers.has(e.pointerId)) return;
      const pIdx = this.activePointers.get(e.pointerId);
      this.activePointers.delete(e.pointerId);
      if (this.sim && !Array.from(this.activePointers.values()).includes(pIdx)) {
        this.sim.releaseInput(pIdx);
      }
    };
    this.canvas.addEventListener('pointerup', releasePtr);
    this.canvas.addEventListener('pointercancel', releasePtr);

    // Keyboard controls for PC & Android Back button
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.code === 'Escape' && this.mode !== 'play') {
        if (!$('overlay-settings').classList.contains('hidden')) {
          $('overlay-settings').classList.add('hidden');
          return;
        }
        if (!$('overlay-stats').classList.contains('hidden')) {
          $('overlay-stats').classList.add('hidden');
          return;
        }
        if (this.mode !== 'menu') {
          this._showScreen('menu');
          return;
        }
        window.AndroidBridge?.exitApp?.();
        return;
      }
      if (this.mode === 'levels') {
        if (e.code === 'ArrowLeft') $('btn-prev-level').click();
        else if (e.code === 'ArrowRight') $('btn-next-level').click();
        else if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          if (this.levelTab === 'official') this.startOfficialLevel(LEVEL_METADATA[this.selectedIdx], false);
        }
        return;
      }

      if (this.mode !== 'play' || !this.sim) return;

      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        this.sound.ensureContext();
        if (!this.paused) this.sim.pushInput(0);
      } else if (e.code === 'Escape' || e.code === 'KeyP') {
        this._togglePause(!this.paused);
      } else if (e.code === 'KeyR') {
        if (!this.paused) this.sim.reset(true);
      } else if (e.code === 'KeyH') {
        this.save.showHitboxes = !this.save.showHitboxes;
        writeSave(this.save);
      } else if (e.code === 'KeyZ' && this.sim.practiceMode) {
        this.sim.saveCheckpoint();
      } else if (e.code === 'KeyX' && this.sim.practiceMode) {
        this.sim.deleteLastCheckpoint();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (this.mode !== 'play' || !this.sim) return;
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        this.sim.releaseInput(0);
      }
    });
  }

  _togglePause(show) {
    if (!this.sim) return;
    this.paused = show;
    $('overlay-pause').classList.toggle('hidden', !show);
    if (show) {
      this.sim.releaseInput(0);
      this.sound.stopMusic();
      $('rng-pause-music').value = this.save.musicVol;
      $('rng-pause-sfx').value = this.save.sfxVol;
      $('chk-pause-hitbox').checked = this.save.showHitboxes;
      $('lbl-toggle-practice').textContent = this.sim.practiceMode
        ? `${this.t('practiceMode')}: ON`
        : `${this.t('practiceMode')}: OFF`;
    } else {
      this.sound.startMusic(this.activeMeta.id, this.activeMeta.bpm, false);
    }
  }

  _openSettings() {
    $('rng-music').value = this.save.musicVol;
    $('rng-sfx').value = this.save.sfxVol;
    $('chk-auto-retry').checked = this.save.autoRetry;
    $('chk-auto-cp').checked = this.save.practiceAutoCheckpoint;
    $('chk-hitboxes').checked = this.save.showHitboxes;
    $('chk-ldm').checked = this.save.lowDetail;
    $('overlay-settings').classList.remove('hidden');
  }

  _openStats() {
    recalcStats(this.save, LEVEL_METADATA);
    const s = this.save.stats;
    $('stats-body').innerHTML = `
      <div class="settings-row"><span>${this.t('playerName')}</span><b>${this.save.playerName}</b></div>
      <div class="settings-row"><span>${this.t('stars')}</span><b>★ ${s.stars}</b></div>
      <div class="settings-row"><span>${this.t('coins')}</span><b>🪙 ${s.coins}</b></div>
      <div class="settings-row"><span>${this.t('completed')}</span><b>${s.completed} / ${LEVEL_METADATA.length}</b></div>
      <div class="settings-row"><span>${this.t('attempt')}</span><b>${s.attempts}</b></div>
      <div class="settings-row"><span>${this.t('jumps')}</span><b>${s.jumps}</b></div>
    `;
    $('overlay-stats').classList.remove('hidden');
  }

  // --- MAIN LOOP ---
  _loop(now) {
    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    if (this.mode === 'play' && this.sim) {
      if (!this.paused) {
        this.sim.step(dt);

        if (this.sim.p1.isDead && this.sim.deadTimer >= (this.save.autoRetry ? 0.65 : 1.0)) {
          this._recordProgress();
          this.sim.reset(true);
        }

        if (this.sim.completed && $('overlay-complete').classList.contains('hidden') && this.sim.completeTimer > 0.7) {
          this._recordProgress();
          this._showCompleteModal();
        }
      }

      this.renderer.render(this.sim, this.save, {
        dt,
        showHitboxes: this.save.showHitboxes,
      });

      const pct = this.sim.getProgressPercent();
      $('hud-bar-fill').style.width = `${pct.toFixed(2)}%`;
      $('hud-pct').textContent = `${pct.toFixed(2)}%`;
      $('hud-attempt').textContent = `${this.t('attempt')} #${this.sim.attempts}`;
      $('hud-mode').textContent = GAMEMODE_NAMES[this.sim.p1.gamemode] || 'Cube';
      $('hud-speed').textContent = SPEEDS[this.sim.p1.speedId]?.label || '1x';
    } else if (this.mode === 'editor' && this.editor) {
      this.editor.render();
    } else {
      this.renderer.renderMenuBackdrop(this.save, dt);
    }

    requestAnimationFrame((t) => this._loop(t));
  }

  _showCompleteModal() {
    const sim = this.sim;
    $('lbl-complete-title').textContent = sim.practiceMode ? this.t('practiceComplete') : this.t('levelComplete');
    $('lbl-complete-quip').textContent = ENDING_QUIPS[Math.floor(Math.random() * ENDING_QUIPS.length)];
    $('end-attempts').textContent = sim.attempts;
    $('end-jumps').textContent = sim.p1.jumps;
    const sec = Math.floor(sim.elapsedSec);
    const mm = String(Math.floor(sec / 60)).padStart(1, '0');
    const ss = String(sec % 60).padStart(2, '0');
    $('end-time').textContent = `${mm}:${ss}`;
    $('end-coins').textContent = `${Math.min(3, sim.collectedCoins.size)} / 3`;
    $('overlay-complete').classList.remove('hidden');
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new JavaDashApp();
});
