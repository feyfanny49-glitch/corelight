// Job: the scripted hand that plays the four staged frames — a queue of timed operations (mine these cells, set
// these blocks, flip, socket, pin the body, aim the camera) applied against the same world API the player uses.
// It is how a screenshot can show a real crater, a real tower and a real score instead of a painted HUD.

export class Autopilot {
  constructor(script = []) {
    this.script = script;
    this.cursor = 0;
  }

  /** Apply every operation whose time has come, in order. */
  run(now, game) {
    while (this.cursor < this.script.length) {
      const op = this.script[this.cursor];
      if (op.at > now + 1e-6) break;
      this.cursor += 1;
      this.apply(op, game);
    }
  }

  /** One operation. Everything writes through world/player/hud, so every counter it moves is real. */
  apply(op, game) {
    const world = game.world;
    switch (op.op) {
      case 'mine':
        for (const cell of op.cells) world.mine(cell[0], cell[1], cell[2]);
        break;
      case 'place':
        for (const cell of op.cells) world.place(cell[0], cell[1], cell[2], cell[3] ?? op.type);
        break;
      case 'flip':
        world.flip();
        break;
      case 'socket': {
        const count = op.count ?? 1;
        for (let i = 0; i < count; i++) {
          const socket = world.nextSocket();
          if (!socket) break;
          world.socketCore(socket.index);
        }
        break;
      }
      case 'pin':
        game.player.pinned = op.pos ? { x: op.pos[0], y: op.pos[1], z: op.pos[2] } : null;
        break;
      case 'move':
        game.player.moveTo(op.pos[0], op.pos[1], op.pos[2]);
        break;
      case 'look':
        game.player.yaw = op.yaw;
        game.player.pitch = op.pitch ?? 0;
        break;
      case 'selected':
        game.hud.select(op.type ?? 0);
        break;
      case 'toast':
        game.hud.toast(op.text);
        break;
      case 'record':
        game.board.record(op.trial ?? game.trial.id, game.score.score);
        break;
      default:
        break;
    }
    game.consumeEvents(true);
  }
}
