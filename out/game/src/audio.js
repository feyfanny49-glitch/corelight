// Job: every sound in the game, synthesized on the spot with WebAudio — no file, no request, no music. Pick strikes,
// block thuds, the rising whoosh of a flip, a socket chime, tether snaps, the boom of a warden coming apart, the
// draft sting and the two end fanfares. The context is only created on a real player gesture, and stays silent in
// staged screenshots.

export class Audio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
    this.noiseBuffer = null;
  }

  /** Only a real player gesture may create the context; staged frames stay silent and warning-free. */
  unlock() {
    this.ensure();
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.3;
      this.master.connect(this.ctx.destination);
      const len = Math.floor(this.ctx.sampleRate * 0.5);
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buffer;
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.value = on ? 0.3 : 0;
  }

  toggle() {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  tone(freq, dur, opts = {}) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime + (opts.delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, opts.gain ?? 0.18), t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  noise(dur, opts = {}) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || !this.noiseBuffer) return;
    const t = ctx.currentTime + (opts.delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = opts.type || 'bandpass';
    filter.frequency.setValueAtTime(opts.freq || 800, t);
    if (opts.to) filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.to), t + dur);
    filter.Q.value = opts.q || 1.2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, opts.gain ?? 0.2), t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  play(name) {
    if (!this.enabled) return;
    switch (name) {
      case 'mine':
        this.noise(0.1, { freq: 1500, to: 500, gain: 0.18, q: 2 });
        this.tone(190, 0.07, { type: 'square', gain: 0.07 });
        break;
      case 'place':
        this.tone(140, 0.11, { type: 'triangle', gain: 0.16, to: 90 });
        this.noise(0.08, { freq: 500, gain: 0.1 });
        break;
      case 'flip':
        this.tone(120, 0.55, { type: 'sawtooth', gain: 0.12, to: 520 });
        this.noise(0.5, { freq: 300, to: 2400, gain: 0.16, q: 0.7 });
        break;
      case 'socket':
        this.tone(660, 0.18, { type: 'sine', gain: 0.18 });
        this.tone(990, 0.24, { type: 'sine', gain: 0.13, delay: 0.07 });
        this.tone(1320, 0.3, { type: 'sine', gain: 0.08, delay: 0.14 });
        break;
      case 'core':
        this.tone(880, 0.2, { type: 'triangle', gain: 0.16, to: 1180 });
        break;
      case 'hit':
        this.noise(0.22, { freq: 260, gain: 0.3, q: 0.8 });
        this.tone(90, 0.25, { type: 'square', gain: 0.16, to: 50 });
        break;
      case 'tether':
        this.tone(1400, 0.14, { type: 'square', gain: 0.12, to: 260 });
        this.noise(0.18, { freq: 2600, gain: 0.1 });
        break;
      case 'warden-down':
        this.tone(180, 0.9, { type: 'sawtooth', gain: 0.2, to: 42 });
        this.noise(1.0, { freq: 800, to: 90, gain: 0.24, q: 0.5 });
        this.tone(520, 0.4, { type: 'square', gain: 0.08, to: 140, delay: 0.1 });
        break;
      case 'warden-hit':
        this.noise(0.14, { freq: 1200, gain: 0.16, q: 2 });
        this.tone(330, 0.12, { type: 'square', gain: 0.1, to: 180 });
        break;
      case 'shard':
        this.tone(1450, 0.09, { type: 'sine', gain: 0.1 });
        break;
      case 'feat':
        this.tone(740, 0.12, { type: 'triangle', gain: 0.14 });
        this.tone(1110, 0.2, { type: 'triangle', gain: 0.12, delay: 0.1 });
        break;
      case 'draft':
        this.tone(330, 0.3, { type: 'triangle', gain: 0.14 });
        this.tone(495, 0.3, { type: 'triangle', gain: 0.12, delay: 0.1 });
        this.tone(660, 0.4, { type: 'triangle', gain: 0.1, delay: 0.2 });
        break;
      case 'pick':
        this.tone(880, 0.12, { type: 'triangle', gain: 0.18, to: 1320 });
        break;
      case 'click':
        this.tone(520, 0.06, { type: 'square', gain: 0.08 });
        break;
      case 'jump':
        this.tone(300, 0.12, { type: 'sine', gain: 0.08, to: 480 });
        break;
      case 'land':
        this.noise(0.1, { freq: 300, gain: 0.12 });
        break;
      case 'charge':
        this.tone(180, 0.95, { type: 'sawtooth', gain: 0.13, to: 900 });
        break;
      case 'lunge':
        this.noise(0.35, { freq: 400, to: 120, gain: 0.22 });
        break;
      case 'win':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.55, { type: 'triangle', gain: 0.16, delay: i * 0.13 }));
        break;
      case 'lose':
        [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.4, { type: 'sine', gain: 0.14, delay: i * 0.16 }));
        break;
      case 'lightning':
        this.noise(0.4, { freq: 1200, to: 100, gain: 0.12, q: 0.4 });
        break;
      default:
        break;
    }
  }
}
