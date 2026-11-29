// Job: the run's wallet. Every real action that pays calls one method here (a block broken, a block set, a core
// socketed with its chain rank, an island finished, a warden dropped, a death) and the HUD reads `total`. At the
// end the clock pays back whatever was left of the ten-minute budget, and the win card prints the receipt.

import { SCORE, chainBonus } from './config.js';

export class ScoreBoard {
  constructor() {
    this.reset();
  }

  reset() {
    this.total = 0;
    this.actions = { mine: 0, place: 0, core: 0, island: 0, warden: 0, death: 0 };
    this.best = 0;
    this.receipt = [];
  }

  /** One block really broken. */
  mine() {
    this.actions.mine += 1;
    this.total += SCORE.mine;
    return SCORE.mine;
  }

  /** One block really set. */
  place() {
    this.actions.place += 1;
    this.total += SCORE.place;
    return SCORE.place;
  }

  /** A core clicked into a socket at chain rank `chain`; x2, x3 and x4+ pay a chain bonus. */
  socket(chain) {
    this.actions.core += 1;
    const bonus = chainBonus(chain);
    this.total += SCORE.core + bonus;
    if (bonus > 0) this.receipt.push(`CHAIN x${chain} +${bonus}`);
    return SCORE.core + bonus;
  }

  /** Every core of an island is out of the rock and in the beacon. */
  island(name) {
    this.actions.island += 1;
    this.total += SCORE.island;
    this.receipt.push(`${name} CLEARED +${SCORE.island}`);
    return SCORE.island;
  }

  /** A warden dropped by a flip. */
  warden() {
    this.actions.warden += 1;
    this.total += SCORE.warden;
    return SCORE.warden;
  }

  /** A fall into the void. */
  death() {
    this.actions.death += 1;
    this.total += SCORE.death;
    return SCORE.death;
  }

  /** Whatever is left of the budget, paid once, when the beacon fires. */
  finish(seconds) {
    const left = Math.max(0, SCORE.timeBudget - Math.max(0, seconds));
    const bonus = Math.round(left * SCORE.timePerSecond);
    this.total += bonus;
    this.receipt.push(`TIME BONUS +${bonus}`);
    return bonus;
  }

  /** The number the HUD and the cards print, never below zero. */
  get score() {
    return Math.max(0, Math.round(this.total));
  }
}
