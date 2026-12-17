import { chargeStance, meleeReady, meleeRules, type MeleeAttack, type MeleeKind } from "../melee";
import type { Game } from "../simulation";
import type { Soldier } from "../sim-types";
import type { Command } from "../command";

/**
 * The co-op player's own thrust, butt-stroke or charge, shown when V is
 * pressed instead of when the server's snapshot of it is drawn (a round trip
 * plus the playout delay later). Presentation only: the lunge's path, what it
 * strikes and the damage stay the server's (src/melee.ts).
 *
 * The page starts the attack at the screen's tick. When the server's copy
 * arrives it is drawn on the page's clock (same windup, strike and end, its
 * struck/landed/whiff state), so the pose never restarts. An attack the
 * server never confirms is dropped after `expireTicks`.
 */
export const meleePredictionRules = { expireTicks: 20 };

type Shown = { attack: MeleeAttack; sequence: number; confirmed: boolean };

export class MeleePrediction {
  private held = false;
  private shown?: Shown;
  private fresh?: MeleeAttack;

  /** An attack started by the last input, once: the page plays its sound. */
  take() {
    const a = this.fresh;
    this.fresh = undefined;
    return a;
  }

  reset() {
    this.held = false;
    this.shown = undefined;
    this.fresh = undefined;
  }

  /**
   * One input as it is sent. p: the shown copy of the player's soldier;
   * serverTick: the tick the server will take this input on; viewTick: the
   * tick on screen. Returns the attack started, if this input starts one.
   */
  input(p: Soldier, command: Command, sequence: number, serverTick: number, viewTick: number): MeleeAttack | undefined {
    const pressed = !!command.melee && !this.held;
    this.held = !!command.melee;
    if (p.hp <= 0) {
      this.reset();
      return;
    }
    if (!pressed || this.active(viewTick) || p.mountedGun !== undefined || p.tank !== undefined || p.downed) return;
    if (!meleeReady({ tick: serverTick } as Game, p)) return;
    const kind: MeleeKind = p.weapon !== "serviceRifle" ? "butt" : chargeStance(p, command) ? "charge" : "bayonet";
    const rule = meleeRules[kind];
    const attack: MeleeAttack = {
      kind,
      startTick: viewTick,
      strikeTick: viewTick + rule.windup,
      endTick: kind === "charge" ? Number.MAX_SAFE_INTEGER : viewTick + rule.duration,
      yaw: command.yaw,
      struck: false,
    };
    this.shown = { attack, sequence, confirmed: false };
    this.fresh = attack;
    return attack;
  }

  private active(viewTick: number) {
    const a = this.shown?.attack;
    return !!a && viewTick < Math.min(a.endTick, a.startTick + (this.shown!.confirmed ? Infinity : meleePredictionRules.expireTicks));
  }

  /** Whether the server's start of this soldier's attack was already shown (and heard) here. */
  claims(kind: MeleeKind) {
    return !!this.shown && this.shown.attack.kind === kind;
  }

  /**
   * The attack to draw. server: the shown snapshot's attack (null before it
   * arrives or once it is over); ackedSequence: the newest input the server
   * has taken.
   */
  drawn(server: MeleeAttack | null, ackedSequence: number, viewTick: number): MeleeAttack | null {
    const shown = this.shown;
    if (!shown) return server;
    if (server) {
      if (server.kind !== shown.attack.kind) {
        this.shown = undefined;
        return server;
      }
      shown.confirmed = true;
      // The server's attack on the page's clock.
      const shift = shown.attack.startTick - server.startTick;
      const moved = (t: number) => (t >= Number.MAX_SAFE_INTEGER ? t : t + shift);
      return { ...server, startTick: moved(server.startTick), strikeTick: moved(server.strikeTick), endTick: moved(server.endTick) };
    }
    // Taken by the server and over, or never taken: stop showing it.
    // (A snapshot that has taken the input carries its attack, so an acked
    // input with none was refused.)
    if (shown.confirmed || ackedSequence >= shown.sequence || viewTick >= shown.attack.startTick + meleePredictionRules.expireTicks) {
      this.shown = undefined;
      return null;
    }
    return shown.attack;
  }
}
