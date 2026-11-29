// Job: every sound in the game, synthesized on the spot with WebAudio — no files, no fetch. Mining cracks, placing
// thuds, the flip sweeps the whole sky, a core socket rings, a warden hit is a low crunch and a warden falling is a
// long tumble, winning is a rising triad and losing a falling one, and a feat is a small bell. M mutes all of it.

export class Sound {
  constructor() {
    this.enabled = true;
    this.ctx = null;
    this.master = null;
  }

  /** Browsers only allow audio after a gesture, so the context is created on the first click or key. */
  ensure() {
    if (!this.enabled) return false;
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return false;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.32;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx.state !== 'closed';
    } catch {
      return false;
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled && this.ctx) {
      try {
        this.ctx.suspend();
      } catch {
        /* a refused suspend only means one more sound */
      }
    } else {
      this.ensure();
    }
    return this.enabled;
  }

  /** One oscillator sweep with an exponential decay, the shape every sound here is built from. */
  tone({ from, to = from, dur = 0.16, type = 'square', gain = 0.22, delay = 0, curve = 2 }) {
    if (!this.ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, from), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * curve * 0.5);
    osc.connect(amp);
    amp.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur * curve * 0.5 + 0.03);
  }

  /** A short filtered noise burst, for stone rather than pitch. */
  noise({ dur = 0.12, gain = 0.18, freq = 900, delay = 0 }) {
    if (!this.ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const frames = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, Math.max(8, frames), this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 0.9;
    const amp = this.ctx.createGain();
    amp.gain.value = gain;
    source.connect(filter);
    filter.connect(amp);
    amp.connect(this.master);
    source.start(t0);
  }

  mine(type) {
    this.noise({ dur: 0.1, gain: 0.13, freq: 700 + (type % 5) * 120 });
    this.tone({ from: 190, to: 120, dur: 0.08, type: 'triangle', gain: 0.08 });
  }

  place() {
    this.tone({ from: 130, to: 92, dur: 0.11, type: 'square', gain: 0.12 });
    this.noise({ dur: 0.06, gain: 0.08, freq: 420 });
  }

  flip() {
    this.tone({ from: 120, to: 620, dur: 0.42, type: 'sawtooth', gain: 0.07, curve: 3 });
    this.tone({ from: 620, to: 150, dur: 0.5, type: 'sine', gain: 0.1, delay: 0.16, curve: 3 });
  }

  socket(chain) {
    const base = 520 + Math.min(6, chain) * 70;
    this.tone({ from: base, to: base * 1.5, dur: 0.18, type: 'triangle', gain: 0.18 });
    this.tone({ from: base * 2, to: base * 3, dur: 0.22, type: 'sine', gain: 0.1, delay: 0.04 });
  }

  wardenHit() {
    this.noise({ dur: 0.22, gain: 0.22, freq: 240 });
    this.tone({ from: 90, to: 48, dur: 0.3, type: 'sawtooth', gain: 0.16 });
  }

  wardenDown() {
    this.tone({ from: 220, to: 40, dur: 0.7, type: 'sawtooth', gain: 0.14, curve: 3 });
    this.noise({ dur: 0.5, gain: 0.16, freq: 320 });
    this.tone({ from: 440, to: 880, dur: 0.24, type: 'triangle', gain: 0.12, delay: 0.4 });
  }

  feat() {
    [660, 880, 1320].forEach((freq, i) => this.tone({ from: freq, to: freq, dur: 0.1, type: 'sine', gain: 0.12, delay: i * 0.06 }));
  }

  win() {
    [392, 523, 659, 784].forEach((freq, i) => this.tone({ from: freq, to: freq * 1.01, dur: 0.5, type: 'triangle', gain: 0.15, delay: i * 0.11, curve: 3 }));
  }

  lose() {
    [330, 262, 196].forEach((freq, i) => this.tone({ from: freq, to: freq * 0.92, dur: 0.55, type: 'sine', gain: 0.16, delay: i * 0.13, curve: 3 }));
  }

  jump() {
    this.tone({ from: 300, to: 420, dur: 0.09, type: 'sine', gain: 0.07 });
  }

  click() {
    this.tone({ from: 540, to: 700, dur: 0.06, type: 'square', gain: 0.08 });
  }
}
