// Job: points. Cores are 500, a chain of sockets pays 1000/2000/4000/8000 on top, an island is 1500, a warden
// teardown 2000, a shard 250, a death -250, and the clock leaves a bonus at the end. The chain resets on death and
// after a window without a socket; the HUD reads `chain` and `total` directly, so every number on screen is this
// module's arithmetic rather than a caption.

import { CHAIN_BONUS, SCORE } from './config.js';

export class Score {
  constructor() {
    this.total = 0;
    this.chain = 0;
    this.bestChain = 0;
    this.lastSocket = 0;
    this.elapsed = 0;
    this.deathPenalty = 0;
    this.log = [];
  }

  get number() {
    return Math.max(0, Math.round(this.total));
  }

  tick(dt, windowSeconds) {
    this.elapsed += dt;
    if (this.chain > 0 && this.elapsed - this.lastSocket > windowSeconds) {
      this.chain = 0;
    }
  }

  add(amount, reason = '') {
    if (!amount) return 0;
    this.total += amount;
    this.log.push({ amount, reason, at: this.elapsed });
    return amount;
  }

  core() {
    this.chain += 1;
    if (this.chain > this.bestChain) this.bestChain = this.chain;
    this.lastSocket = this.elapsed;
    const bonus = CHAIN_BONUS[Math.min(this.chain, CHAIN_BONUS.length - 1)];
    this.add(SCORE.core + bonus, bonus ? 'core + chain x' + this.chain : 'core');
    return { bonus, chain: this.chain, amount: SCORE.core + bonus };
  }

  island() {
    return this.add(SCORE.island, 'island cleared');
  }

  warden() {
    return this.add(SCORE.warden, 'warden down');
  }

  shard() {
    return this.add(SCORE.shard, 'shard');
  }

  death() {
    this.chain = 0;
    this.deathPenalty -= SCORE.death;
    return this.add(SCORE.death, 'death');
  }

  keepChain() {
    this.lastSocket = this.elapsed;
  }

  finalBonus(seconds) {
    const left = Math.max(0, 600 - seconds);
    return Math.round(left * 42);
  }
}
