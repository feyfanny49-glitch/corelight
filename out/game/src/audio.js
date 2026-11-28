// audio.js — the sound bank: an oscillator and noise synth built at run time, with no files and no network.
// CORELIGHT is a first-person voxel sandbox on floating sky islands.
// The twist: F flips gravity, and every flip drops each block that nothing braces, so the islands rearrange under you.
// The goal: mine the eight sky-cores and set them in the beacon's eight sockets to light it.
// Mining, placing, a collected core, a flip, a filled socket, the win and the fall each get one short cue.
// The context is only created after a gesture, so a staged screenshot never opens an audio device.

export class AudioBank {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.noiseBuffer = null;
  }

  /** Create or resume the context; browsers only allow this after a click or key press. */
  unlock() {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      try {
        this.ctx = new Ctx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  setEnabled(on) {
    this.enabled = on;
    if (on) this.unlock();
  }

  /** One enveloped oscillator, optionally sliding in pitch. */
  tone(freq, dur, { type = 'sine', gain = 0.12, slide = 0, delay = 0 } = {}) {
    const ctx = this.unlock();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.02, dur * 0.3));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  /** A short filtered burst of white noise, for the crack of a mined block. */
  noise(dur, { gain = 0.08, cutoff = 1200, delay = 0 } = {}) {
    const ctx = this.unlock();
    if (!ctx) return;
    if (!this.noiseBuffer) {
      const len = Math.floor(ctx.sampleRate * 0.35);
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let seed = 7;
      for (let i = 0; i < len; i += 1) {
        seed = (seed * 16807) % 2147483647;
        data[i] = (seed / 2147483647) * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(env).connect(ctx.destination);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  mine() {
    this.noise(0.08, { gain: 0.09, cutoff: 1700 });
    this.tone(210, 0.08, { type: 'square', gain: 0.05, slide: -110 });
  }

  place() {
    this.tone(92, 0.12, { gain: 0.16, slide: -34 });
    this.noise(0.05, { gain: 0.05, cutoff: 600 });
  }

  core() {
    this.tone(660, 0.13, { gain: 0.11 });
    this.tone(990, 0.2, { gain: 0.1, delay: 0.09 });
  }

  flip() {
    this.tone(150, 0.46, { type: 'sawtooth', gain: 0.07, slide: 170 });
    this.noise(0.3, { gain: 0.04, cutoff: 500, delay: 0.05 });
  }

  socket() {
    this.tone(880, 0.16, { gain: 0.1 });
    this.tone(1320, 0.22, { gain: 0.08, delay: 0.07 });
    this.tone(1760, 0.3, { gain: 0.06, delay: 0.15 });
  }

  win() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.34, { gain: 0.11, delay: i * 0.11 }));
    this.tone(1568, 0.7, { gain: 0.07, delay: 0.46 });
  }

  fail() {
    [330, 262, 196, 146].forEach((f, i) => this.tone(f, 0.26, { type: 'triangle', gain: 0.1, delay: i * 0.1 }));
  }
}
