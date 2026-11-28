// audio.js — the sound bank: oscillators and filtered noise built at run time, with no files and no network.
// CORELIGHT gives every action its own short cue: break, place, core taken, gravity flip, socket fill, the
// beacon's win and the fall. The context is created only after a real gesture, so a staged screenshot never
// opens an audio device, and the game keeps working with sound off (M).
// v4 pass: the same bank. The MINED/PLACED counters are silent on purpose — the break and place cues already
// fire on the two actions they count, so the ear and the number agree without a third sound.

export class Sound {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.noiseBuffer = null;
  }

  /** Browsers only allow audio after a click or key press; this waits for that gesture. */
  unlock() {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
    if (!this.ctx) {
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

  tone(freq, dur, { type = 'sine', gain = 0.12, slide = 0, delay = 0 } = {}) {
    const ctx = this.unlock();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide !== 0) osc.frequency.exponentialRampToValueAtTime(Math.max(28, freq + slide), t + dur);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.02, dur * 0.3));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  noise(dur, { gain = 0.08, cutoff = 1500, delay = 0 } = {}) {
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
    this.noise(0.075, { gain: 0.09, cutoff: 1900 });
    this.tone(190, 0.08, { type: 'square', gain: 0.045, slide: -105 });
  }

  place() {
    this.tone(88, 0.12, { gain: 0.15, slide: -30 });
    this.noise(0.05, { gain: 0.05, cutoff: 620 });
  }

  core() {
    this.tone(690, 0.12, { gain: 0.1 });
    this.tone(1030, 0.2, { gain: 0.09, delay: 0.08 });
  }

  flip() {
    this.tone(120, 0.42, { type: 'sawtooth', gain: 0.07, slide: 210 });
    this.noise(0.32, { gain: 0.05, cutoff: 480, delay: 0.04 });
    this.tone(52, 0.34, { type: 'triangle', gain: 0.1 });
  }

  socket() {
    this.tone(820, 0.14, { gain: 0.1 });
    this.tone(1230, 0.2, { gain: 0.08, delay: 0.06 });
    this.tone(1640, 0.28, { gain: 0.06, delay: 0.13 });
  }

  denied() {
    this.tone(140, 0.11, { type: 'square', gain: 0.05, slide: -40 });
  }

  win() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.34, { gain: 0.11, delay: i * 0.1 }));
    this.tone(1568, 0.7, { gain: 0.07, delay: 0.44 });
    this.noise(0.5, { gain: 0.03, cutoff: 3200, delay: 0.42 });
  }

  fail() {
    [330, 262, 196, 146].forEach((f, i) => this.tone(f, 0.26, { type: 'triangle', gain: 0.1, delay: i * 0.1 }));
    this.tone(74, 0.8, { gain: 0.09, delay: 0.3 });
  }
}
