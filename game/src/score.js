// Job: the points. A socket is 500 plus the chain bonus for that link (1000 / 2000 / 4000 / 8000), an island is 1500,
// a warden teardown 2000, a shard 250, a death costs 250, and whatever time is left at the finish pays a bonus. The
// chain dies on a death or when the window closes; the HUD and both end cards read this object, so no score on
// screen is a caption's invention.

import { CHAIN_BONUS, SCORE } from './config.js';

export class Score {
  constructor() {
    this.total = 0;
    this.chain = 0;
    this.bestChain = 0;
    this.lastSocket = 0;
    this.elapsed = 0;
    this.log = [];
  }

  get number() {
    return Math.max(0, Math.round(this.total));
  }

  /** Advance the run clock and let the chain expire on its own window. */
  tick(dt, windowSeconds) {
    this.elapsed += dt;
    if (this.chain > 0 && this.elapsed - this.lastSocket > windowSeconds) this.chain = 0;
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
    const amount = SCORE.core + bonus;
    this.add(amount, bonus ? 'core, chain x' + this.chain : 'core');
    return { bonus, chain: this.chain, amount };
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
    return this.add(SCORE.death, 'death');
  }

  keepChain() {
    this.lastSocket = this.elapsed;
  }

  finalBonus(seconds) {
    return Math.round(Math.max(0, 600 - seconds) * 42);
  }
}
