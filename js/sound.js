// 16-bit Pixel Climbing SFX + Gentle Forest Trek BGM + Relaxing Suối Đá Stream Ambience

class MountainSoundManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.bgmTimer = null;
    this.bgmMode = 'none'; // 'none' | 'trek' | 'outro'
    this.bgmStep = 0;
    this.streamNode = null;
    this.streamGain = null;
  }

  _ensureCtx() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    this._ensureCtx();
  }

  setMuted(m) {
    this.muted = m;
    if (m) {
      this.stopAllMusic();
    }
  }

  play(ev) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    switch (ev) {
      case 'step':
        this._tone(ctx, 320, 420, 0.05, 'square', 0.04, now);
        break;
      case 'jump':
        this._tone(ctx, 260, 520, 0.11, 'square', 0.06, now);
        break;
      case 'spring':
        this._tone(ctx, 300, 780, 0.18, 'triangle', 0.11, now);
        this._tone(ctx, 520, 960, 0.14, 'sine', 0.08, now + 0.05);
        break;
      case 'rope':
        this._tone(ctx, 420, 680, 0.16, 'triangle', 0.09, now);
        this._noiseBurst(ctx, 0.12, 1600, 0.06, now);
        break;
      case 'pickup':
        this._tone(ctx, 523, 784, 0.12, 'triangle', 0.09, now);
        break;
      case 'crumble':
        this._noiseBurst(ctx, 0.22, 420, 0.11, now);
        this._tone(ctx, 180, 90, 0.2, 'sawtooth', 0.06, now);
        break;
      case 'bump':
        this._tone(ctx, 190, 110, 0.14, 'square', 0.08, now);
        break;
      case 'wind':
        this._noiseBurst(ctx, 0.65, 950, 0.055, now);
        break;
      case 'checkpoint': {
        const notes = [523.25, 659.25, 783.99];
        notes.forEach((f, i) => this._tone(ctx, f, f, 0.22, 'triangle', 0.09, now + i * 0.07));
        break;
      }
      case 'collect': {
        const notes = [659.25, 880, 1174.66];
        notes.forEach((f, i) => this._tone(ctx, f, f, 0.22, 'sine', 0.10, now + i * 0.06));
        break;
      }
      case 'cheer': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((f, i) => this._tone(ctx, f, f * 1.01, 0.26, 'triangle', 0.09, now + i * 0.055));
        break;
      }
      case 'victory': {
        const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5];
        const ts = [0, 0.12, 0.24, 0.36, 0.54, 0.68];
        notes.forEach((f, i) => this._tone(ctx, f, f, 0.42, 'triangle', 0.11, now + ts[i]));
        break;
      }
      default:
        break;
    }
  }

  startTrekMusic() {
    if (this.muted) return;
    if (this.bgmMode === 'trek') return;
    this.stopAllMusic();
    this.bgmMode = 'trek';
    this.bgmStep = 0;

    // Uplifting 16-bit adventure melody (Pentatonic G major / C major hiking vibe)
    const mel = [
      392.0, 440.0, 493.88, 587.33, 659.25, 587.33, 493.88, 440.0,
      392.0, 523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 0,
    ];
    const bass = [
      196.0, 0, 293.66, 0, 220.0, 0, 293.66, 0,
      261.63, 0, 196.0, 0, 293.66, 0, 196.0, 0,
    ];

    this.bgmTimer = setInterval(() => {
      if (this.muted) return;
      const ctx = this._ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const i = this.bgmStep % mel.length;
      if (mel[i] > 0) this._tone(ctx, mel[i], mel[i], 0.20, 'triangle', 0.032, now);
      if (bass[i] > 0) this._tone(ctx, bass[i], bass[i], 0.24, 'sine', 0.03, now);
      this.bgmStep++;
    }, 280);
  }

  startOutroSuoiDaMusic() {
    if (this.muted) return;
    if (this.bgmMode === 'outro') return;
    this.stopAllMusic();
    this.bgmMode = 'outro';
    this.bgmStep = 0;

    // 1. Continuous gentle Suối Đá flowing rocky stream ambience!
    const ctx = this._ensureCtx();
    if (ctx) {
      const len = ctx.sampleRate * 3;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < len; i++) {
        // Soft pink-ish filtered water noise
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.06 * white) / 1.06;
        lastOut = data[i];
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 680;
      filter.Q.value = 0.7;

      const gain = ctx.createGain();
      gain.gain.value = 0.09;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      this.streamNode = src;
      this.streamGain = gain;
    }

    // 2. Slow, heartwarming piano/music-box lullaby at Suối Đá
    const notes = [
      523.25, 659.25, 783.99, 987.77,
      698.46, 880.0,  783.99, 659.25,
      587.33, 659.25, 783.99, 659.25,
      523.25, 0,      392.0,  0,
    ];
    this.bgmTimer = setInterval(() => {
      if (this.muted) return;
      const c = this._ensureCtx();
      if (!c) return;
      const now = c.currentTime;
      const f = notes[this.bgmStep % notes.length];
      if (f > 0) {
        this._tone(c, f, f, 0.85, 'sine', 0.045, now);
        this._tone(c, f * 0.5, f * 0.5, 0.9, 'triangle', 0.02, now);
      }
      this.bgmStep++;
    }, 520);
  }

  stopAllMusic() {
    this.bgmMode = 'none';
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.streamNode) {
      try { this.streamNode.stop(); } catch {}
      this.streamNode = null;
      this.streamGain = null;
    }
  }

  _tone(ctx, f1, f2, dur, type, vol, start) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, start);
    if (f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(40, f2), start + dur);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.03);
  }

  _noiseBurst(ctx, dur, freq, vol, start) {
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(ctx.destination);
    src.start(start);
  }
}

export const sound = new MountainSoundManager();
