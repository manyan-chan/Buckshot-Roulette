// Procedural Web Audio API Synthesizer for Buckshot Roulette

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuffer = null;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.noiseBuffer = this._createNoiseBuffer(1.5);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  isMuted() {
    return this.muted;
  }

  _ready() {
    if (this.muted) return false;
    if (!this.ctx) this.init();
    return Boolean(this.ctx);
  }

  _createNoiseBuffer(durationSec) {
    const length = Math.floor(this.ctx.sampleRate * durationSec);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  _playNoise({ duration = 0.1, filterType = 'bandpass', freq = 1000, q = 1, gainPeak = 0.3, delay = 0 }) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.setValueAtTime(q, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    src.start(now);
    src.stop(now + duration + 0.02);
  }

  _playTone({ type = 'sine', startFreq = 440, endFreq = 220, duration = 0.12, gainPeak = 0.2, delay = 0 }) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playShotgunPump() {
    if (!this._ready()) return;
    this._playNoise({ duration: 0.075, filterType: 'bandpass', freq: 950, q: 2.2, gainPeak: 0.25, delay: 0 });
    this._playTone({ type: 'triangle', startFreq: 190, endFreq: 95, duration: 0.07, gainPeak: 0.22, delay: 0.01 });
    this._playNoise({ duration: 0.085, filterType: 'bandpass', freq: 1450, q: 2.5, gainPeak: 0.28, delay: 0.13 });
    this._playTone({ type: 'triangle', startFreq: 240, endFreq: 115, duration: 0.07, gainPeak: 0.24, delay: 0.14 });
  }

  playLiveBlast() {
    if (!this._ready()) return;
    // Heavy sub-bass punch + wide crack + room tail
    this._playTone({ type: 'sine', startFreq: 150, endFreq: 28, duration: 0.42, gainPeak: 0.65, delay: 0 });
    this._playTone({ type: 'sawtooth', startFreq: 95, endFreq: 26, duration: 0.28, gainPeak: 0.35, delay: 0 });
    this._playNoise({ duration: 0.55, filterType: 'lowpass', freq: 2400, q: 0.7, gainPeak: 0.68, delay: 0 });
    this._playNoise({ duration: 0.14, filterType: 'highpass', freq: 1800, q: 0.8, gainPeak: 0.42, delay: 0 });
  }

  playBlankClick() {
    if (!this._ready()) return;
    // Dry metallic firing pin snap
    this._playNoise({ duration: 0.032, filterType: 'highpass', freq: 2400, q: 1.5, gainPeak: 0.32, delay: 0 });
    this._playTone({ type: 'square', startFreq: 1850, endFreq: 680, duration: 0.028, gainPeak: 0.16, delay: 0 });
  }

  playShellClink(delay = 0) {
    if (!this._ready()) return;
    this._playTone({ type: 'sine', startFreq: 1620, endFreq: 1380, duration: 0.06, gainPeak: 0.11, delay });
    this._playTone({ type: 'triangle', startFreq: 2440, endFreq: 2100, duration: 0.045, gainPeak: 0.07, delay: delay + 0.025 });
  }

  playItemPickup(delay = 0) {
    if (!this._ready()) return;
    this._playNoise({ duration: 0.05, filterType: 'lowpass', freq: 700, q: 1.2, gainPeak: 0.18, delay });
    this._playTone({ type: 'triangle', startFreq: 310, endFreq: 420, duration: 0.055, gainPeak: 0.1, delay });
  }

  playItemUse(itemId) {
    if (!this._ready()) return;
    switch (itemId) {
      case 'magnifying_glass':
        this._playTone({ type: 'sine', startFreq: 520, endFreq: 780, duration: 0.16, gainPeak: 0.15 });
        this._playTone({ type: 'sine', startFreq: 1040, endFreq: 1180, duration: 0.12, gainPeak: 0.08, delay: 0.05 });
        break;
      case 'cigarettes':
        this._playNoise({ duration: 0.22, filterType: 'bandpass', freq: 2200, q: 1.6, gainPeak: 0.16 });
        this._playTone({ type: 'sine', startFreq: 280, endFreq: 390, duration: 0.22, gainPeak: 0.12, delay: 0.12 });
        break;
      case 'beer':
        this._playNoise({ duration: 0.08, filterType: 'highpass', freq: 3200, q: 2.0, gainPeak: 0.24 });
        this.playShotgunPump();
        break;
      case 'handsaw':
        this._playTone({ type: 'sawtooth', startFreq: 175, endFreq: 135, duration: 0.11, gainPeak: 0.2 });
        this._playNoise({ duration: 0.14, filterType: 'bandpass', freq: 2100, q: 3.0, gainPeak: 0.22, delay: 0.04 });
        this._playTone({ type: 'sawtooth', startFreq: 195, endFreq: 140, duration: 0.12, gainPeak: 0.2, delay: 0.14 });
        break;
      case 'handcuffs':
        this._playTone({ type: 'square', startFreq: 1200, endFreq: 950, duration: 0.035, gainPeak: 0.16 });
        this._playTone({ type: 'square', startFreq: 1450, endFreq: 1100, duration: 0.035, gainPeak: 0.16, delay: 0.07 });
        this._playTone({ type: 'square', startFreq: 1650, endFreq: 1250, duration: 0.045, gainPeak: 0.16, delay: 0.14 });
        break;
      default:
        this.playItemPickup();
    }
  }

  playHeartbeat() {
    if (!this._ready()) return;
    this._playTone({ type: 'sine', startFreq: 68, endFreq: 36, duration: 0.16, gainPeak: 0.32, delay: 0 });
    this._playTone({ type: 'sine', startFreq: 60, endFreq: 34, duration: 0.18, gainPeak: 0.25, delay: 0.2 });
  }

  playDefibBuzz() {
    if (!this._ready()) return;
    this._playTone({ type: 'sawtooth', startFreq: 120, endFreq: 58, duration: 0.34, gainPeak: 0.28, delay: 0 });
    this._playNoise({ duration: 0.26, filterType: 'bandpass', freq: 1600, q: 1.4, gainPeak: 0.22, delay: 0.02 });
  }
}

export const soundEngine = new SoundEngine();
