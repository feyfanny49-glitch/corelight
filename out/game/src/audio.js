// audio.js — every sound in CORELIGHT is synthesized here with WebAudio oscillators and a small noise
// buffer: the crack of a mined block, the thud of a placed one, the whoosh of a flip, the chime of a core
// seating itself, and the two end-of-run phrases. No audio files, no requests, and nothing at all until
// the player's first click creates the context (so a headless screenshot run stays silent and clean).

export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.noise = null;
  }

  /** Called from the first real gesture; safe to call again. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.28;
    this.master.connect(this.ctx.destination);
    const length = Math.floor(this.ctx.sampleRate * 0.5);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    this.noise = buffer;
  }

  toggle() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.28;
    return this.muted;
  }

  tone({ type = 'sine', from = 440, to = 440, at = 0, length = 0.2, gain = 0.5, curve = 'exp' }) {
    if (!this.ctx) return;
    const start = this.ctx.currentTime + at;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    if (curve === 'exp') osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + length);
    else osc.frequency.linearRampToValueAtTime(Math.max(20, to), start + length);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.linearRampToValueAtTime(gain, start + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(amp).connect(this.master);
    osc.start(start);
    osc.stop(start + length + 0.02);
  }

  hiss({ at = 0, length = 0.18, gain = 0.4, freq = 1200, q = 1.2 }) {
    if (!this.ctx || !this.noise) return;
    const start = this.ctx.currentTime + at;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, start);
    filter.Q.value = q;
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
    src.connect(filter).connect(amp).connect(this.master);
    src.start(start);
    src.stop(start + length + 0.02);
  }

  play(name) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'break':
        this.hiss({ length: 0.16, gain: 0.45, freq: 700, q: 0.8 });
        this.tone({ type: 'triangle', from: 190, to: 92, length: 0.13, gain: 0.35 });
        break;
      case 'place':
        this.tone({ type: 'square', from: 300, to: 150, length: 0.09, gain: 0.22 });
        this.hiss({ length: 0.06, gain: 0.18, freq: 2000, q: 2 });
        break;
      case 'core':
        this.tone({ type: 'sine', from: 520, to: 1300, length: 0.26, gain: 0.35 });
        this.tone({ type: 'sine', from: 780, to: 1960, at: 0.06, length: 0.22, gain: 0.2 });
        break;
      case 'socket':
        this.tone({ type: 'sine', from: 660, to: 660, length: 0.16, gain: 0.3 });
        this.tone({ type: 'sine', from: 990, to: 990, at: 0.1, length: 0.26, gain: 0.26 });
        this.tone({ type: 'triangle', from: 1320, to: 1320, at: 0.2, length: 0.3, gain: 0.14 });
        break;
      case 'flipUp':
        this.tone({ type: 'sine', from: 90, to: 620, length: 0.42, gain: 0.4, curve: 'lin' });
        this.hiss({ length: 0.42, gain: 0.3, freq: 420, q: 0.6 });
        break;
      case 'flipDown':
        this.tone({ type: 'sine', from: 620, to: 90, length: 0.42, gain: 0.4, curve: 'lin' });
        this.hiss({ length: 0.42, gain: 0.3, freq: 420, q: 0.6 });
        break;
      case 'jump':
        this.tone({ type: 'triangle', from: 260, to: 430, length: 0.1, gain: 0.12 });
        break;
      case 'win':
        [523, 659, 784, 1047].forEach((note, i) => {
          this.tone({ type: 'sine', from: note, to: note, at: i * 0.13, length: 0.5, gain: 0.28 });
          this.tone({ type: 'triangle', from: note * 2, to: note * 2, at: i * 0.13, length: 0.3, gain: 0.1 });
        });
        break;
      case 'lose':
        this.tone({ type: 'sawtooth', from: 420, to: 70, length: 0.9, gain: 0.24, curve: 'lin' });
        this.tone({ type: 'sine', from: 210, to: 48, length: 1.1, gain: 0.2 });
        break;
      default:
        break;
    }
  }
}
