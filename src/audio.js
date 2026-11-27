/**
 * Procedural Web Audio API Music & SFX Synthesizer for Java Dash.
 * Generates upbeat rhythmic electronic music synced to level BPM and authentic arcade SFX
 * without relying on external copyrighted MP3 files.
 */

const LEVEL_SCALES = [
  [0, 3, 5, 7, 10],       // Minor pentatonic (Stereo Madness / Clubstep)
  [0, 2, 4, 7, 9],        // Major pentatonic (Back On Track / Polargeist)
  [0, 2, 3, 7, 8, 10],    // Aeolian / Electro (Dry Out / xStep)
  [0, 3, 5, 6, 7, 10],    // Blues / Dubstep (Blast Processing / Deadlocked)
  [0, 2, 4, 6, 7, 9, 11], // Lydian (Geometrical Dominator / Fingerdash)
];

const ROOT_NOTES = [45, 48, 50, 52, 53, 55, 57, 43]; // MIDI roots (A2..G2)

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterMusic = null;
    this.masterSfx = null;
    this.musicVol = 0.65;
    this.sfxVol = 0.8;
    this.musicPlaying = false;
    this.bpm = 140;
    this.levelId = 1;
    this.stepIndex = 0;
    this.nextStepTime = 0;
    this.timerId = null;
    this.noiseBuffer = null;
  }

  ensureContext() {
    if (typeof window === 'undefined') return false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterMusic = this.ctx.createGain();
      this.masterSfx = this.ctx.createGain();
      this.masterMusic.gain.value = this.musicVol * 0.45;
      this.masterSfx.gain.value = this.sfxVol * 0.6;
      this.masterMusic.connect(this.ctx.destination);
      this.masterSfx.connect(this.ctx.destination);
      this._createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  _createNoiseBuffer() {
    if (!this.ctx) return;
    const sr = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, sr * 0.5, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;
  }

  setVolumes(musicVol, sfxVol) {
    this.musicVol = musicVol;
    this.sfxVol = sfxVol;
    if (this.masterMusic && this.ctx) {
      this.masterMusic.gain.setTargetAtTime(musicVol * 0.45, this.ctx.currentTime, 0.03);
    }
    if (this.masterSfx && this.ctx) {
      this.masterSfx.gain.setTargetAtTime(sfxVol * 0.6, this.ctx.currentTime, 0.03);
    }
  }

  startMusic(levelId = 1, bpm = 140, isMenu = false) {
    if (!this.ensureContext()) return;
    this.stopMusic();
    this.levelId = levelId;
    this.bpm = isMenu ? 124 : (bpm || 140);
    this.isMenu = isMenu;
    this.stepIndex = 0;
    this.musicPlaying = true;
    this.nextStepTime = this.ctx.currentTime + 0.05;
    this.timerId = setInterval(() => this._scheduleLoop(), 25);
  }

  stopMusic() {
    this.musicPlaying = false;
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  _scheduleLoop() {
    if (!this.musicPlaying || !this.ctx || this.musicVol <= 0.01) return;
    const stepDur = 60 / this.bpm / 4; // 16th note
    while (this.nextStepTime < this.ctx.currentTime + 0.12) {
      this._playStep(this.stepIndex, this.nextStepTime, stepDur);
      this.nextStepTime += stepDur;
      this.stepIndex = (this.stepIndex + 1) % 64;
    }
  }

  _playStep(step, t, dur) {
    const seed = Math.abs(this.levelId) % 97;
    const scale = LEVEL_SCALES[(seed + (this.isMenu ? 1 : 0)) % LEVEL_SCALES.length];
    const root = ROOT_NOTES[seed % ROOT_NOTES.length];
    const bar = Math.floor(step / 16);
    const beatStep = step % 16;

    // Chord progression per bar
    const progOffsets = this.isMenu ? [0, 5, 7, 5] : [0, -2, 3, 5];
    const barRoot = root + progOffsets[bar % 4];

    // Kick drum on 4-on-the-floor or electro beat
    if (beatStep % 4 === 0 || (!this.isMenu && seed % 2 === 1 && beatStep === 10)) {
      this._kick(t);
    }
    // Snare / clap on 4 and 12
    if (!this.isMenu && (beatStep === 4 || beatStep === 12)) {
      this._snare(t);
    }
    // Hi-hat on off-beats
    if (beatStep % 2 === 1) {
      this._hat(t, beatStep % 4 === 2 ? 0.12 : 0.06);
    }

    // Driving offbeat bassline
    if (beatStep % 2 === 0 || (!this.isMenu && beatStep % 4 === 3)) {
      const octave = beatStep % 4 === 2 ? 12 : 0;
      this._tone(midiToFreq(barRoot - 12 + octave), t, dur * 1.4, 'sawtooth', 0.16, 650);
    }

    // Lead / Arpeggio melody
    const arpPattern = [0, 2, 4, 2, 1, 3, 4, 2, 0, 4, 2, 1, 3, 2, 4, 3];
    if (!this.isMenu && (step % 2 === 0 || (seed + step) % 5 === 0)) {
      const deg = arpPattern[(step + seed) % arpPattern.length] % scale.length;
      const note = barRoot + 12 + scale[deg];
      const wave = seed % 3 === 0 ? 'square' : 'triangle';
      this._tone(midiToFreq(note), t, dur * 1.6, wave, 0.11, 2400);
    } else if (this.isMenu && step % 4 === 0) {
      const deg = arpPattern[(step / 4) % arpPattern.length] % scale.length;
      this._tone(midiToFreq(barRoot + 12 + scale[deg]), t, dur * 3.2, 'triangle', 0.09, 1500);
    }
  }

  _tone(freq, t, dur, type, vol, cutoff = 1800) {
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterMusic);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _kick(t) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(36, t + 0.12);
    gain.gain.setValueAtTime(0.42, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain);
    gain.connect(this.masterMusic);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  _snare(t) {
    if (!this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(900, t);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterMusic);
    src.start(t);
    src.stop(t + 0.12);
  }

  _hat(t, vol = 0.07) {
    if (!this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(6500, t);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterMusic);
    src.start(t);
    src.stop(t + 0.05);
  }

  // --- SFX ---
  playJump() {
    if (!this.ensureContext() || this.sfxVol <= 0.01) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(480, t + 0.07);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(g);
    g.connect(this.masterSfx);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  playOrb() {
    if (!this.ensureContext() || this.sfxVol <= 0.01) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, t);
    osc.frequency.exponentialRampToValueAtTime(880, t + 0.09);
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(g);
    g.connect(this.masterSfx);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  playPad() {
    if (!this.ensureContext() || this.sfxVol <= 0.01) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(280, t);
    osc.frequency.exponentialRampToValueAtTime(920, t + 0.14);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    g.connect(this.masterSfx);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  playPortal() {
    if (!this.ensureContext() || this.sfxVol <= 0.01) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(330, t);
    osc.frequency.exponentialRampToValueAtTime(660, t + 0.12);
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(g);
    g.connect(this.masterSfx);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  playCoin() {
    if (!this.ensureContext() || this.sfxVol <= 0.01) return;
    const t = this.ctx.currentTime;
    [987.77, 1318.51].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + idx * 0.07);
      g.gain.setValueAtTime(0.28, t + idx * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.07 + 0.25);
      osc.connect(g);
      g.connect(this.masterSfx);
      osc.start(t + idx * 0.07);
      osc.stop(t + idx * 0.07 + 0.26);
    });
  }

  playDeath() {
    if (!this.ensureContext() || this.sfxVol <= 0.01) return;
    const t = this.ctx.currentTime;
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(1400, t);
      f.frequency.exponentialRampToValueAtTime(160, t + 0.28);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.45, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      src.connect(f);
      f.connect(g);
      g.connect(this.masterSfx);
      src.start(t);
      src.stop(t + 0.32);
    }
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.25);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.27);
    osc.connect(g);
    g.connect(this.masterSfx);
    osc.start(t);
    osc.stop(t + 0.28);
  }

  playWin() {
    if (!this.ensureContext() || this.sfxVol <= 0.01) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + idx * 0.09);
      g.gain.setValueAtTime(0.28, t + idx * 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.09 + 0.45);
      osc.connect(g);
      g.connect(this.masterSfx);
      osc.start(t + idx * 0.09);
      osc.stop(t + idx * 0.09 + 0.46);
    });
  }
}
