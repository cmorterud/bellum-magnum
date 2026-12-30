// Watching the battle while you wait to come back. Once your own death has
// played (src/death-sequence.ts) the view goes to a comrade still fighting:
// the one you mean to deploy on, then your squad, then any other player on
// your side, then whoever is nearest where you fell. Left click moves on to
// the next, right click goes back to the last.
//
// Most deaths are over in three seconds and never get here; defenders wait
// up to fifteen, and a side out of reinforcements waits for the whistle.
import { redeployTicks } from "./offensive";
import { deployMate, squadMates } from "./player-squads";
import { outOfReinforcements } from "./reinforcement-hud";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";

export const spectateRules = {
  // The death plays out in full before the view leaves by itself.
  after: redeployTicks,
  // From here a click leaves the body at once: the fall and the look round are done.
  early: 44,
  // With less than this to wait there is no going to look at anyone.
  least: 45,
};

type Watched = Pick<Game, "localPlayer" | "localPlayerId" | "humanPlayerIds" | "players" | "tick" | "reinforcements" | "phase">;

/** Comrades worth watching, the first to look at first. */
export function watchOrder(g: Watched, p: Soldier): Soldier[] {
  const alive = g.players.filter((q) => q.team === p.team && q.id !== p.id && q.hp > 0 && !q.aloft);
  // A tank's crew can't be seen, and a wounded man only lies there.
  const fighting = alive.filter((q) => q.tank === undefined && !q.downed);
  const chosen = deployMate(p.deployAt),
    squad = new Set(squadMates(g, p).map((q) => q.id));
  const rank = (q: Soldier) => (q.id === chosen ? 0 : squad.has(q.id) ? 1 : g.humanPlayerIds.includes(q.id) ? 2 : 3);
  const far = (q: Soldier) => (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
  return (fighting.length ? fighting : alive).sort((a, b) => rank(a) - rank(b) || far(a) - far(b) || a.id - b.id);
}

export class Spectator {
  /** The comrade on screen, or null for your own view. */
  current: number | null = null;
  // Everyone watched this death, oldest first, so "next" doesn't bounce
  // between two men as they move and "back" retraces.
  private seen: number[] = [];
  private life = -1;

  /** Whether a click now moves between comrades. */
  ready(g: Watched) {
    const p = g.localPlayer;
    if (g.phase === "ended" || p.hp > 0 || !p.lastDeath || p.lastDeath.life !== p.deaths) return false;
    if (this.current !== null) return true;
    // Nor does anyone come back once the battle is decided.
    const out = g.phase === "ending" || outOfReinforcements(g as Game, p);
    return g.tick - p.lastDeath.tick >= spectateRules.early && (out || p.respawnAt - g.tick >= spectateRules.least);
  }

  /** The comrade to watch now. step: 1 for the next, -1 for the last, 0 to stay. */
  update(g: Watched, step = 0): number | null {
    const p = g.localPlayer;
    if (p.deaths !== this.life) {
      this.life = p.deaths;
      this.current = null;
      this.seen = [];
    }
    if (!this.ready(g)) return this.stop();
    if (this.current === null && !step && g.tick - p.lastDeath!.tick < spectateRules.after) return null;
    const order = watchOrder(g, p);
    if (!order.length) return this.stop();
    const watchable = (id: number) => order.some((q) => q.id === id);
    if (step < 0) {
      const at = this.seen.indexOf(this.current ?? -1);
      const back = this.seen.slice(0, Math.max(0, at)).filter(watchable).at(-1);
      if (back !== undefined) return (this.current = back);
    }
    // He may go down while you watch: stay with him till he dies, or climbs into a tank.
    const now = this.current === null ? undefined : g.players[this.current];
    if (now && step <= 0 && now.hp > 0 && (now.tank === undefined || watchable(now.id))) return now.id;
    // Forward again after going back.
    const ahead = this.current === null ? undefined : this.seen.slice(this.seen.indexOf(this.current) + 1).find(watchable);
    let next = ahead ?? order.find((q) => !this.seen.includes(q.id))?.id;
    if (next === undefined) {
      // Been round them all: start again, with anyone but this one.
      next = (order.find((q) => q.id !== this.current) ?? order[0]).id;
      this.seen = this.current === null ? [] : [this.current];
    }
    if (!this.seen.includes(next)) this.seen.push(next);
    return (this.current = next);
  }

  private stop() {
    this.current = null;
    return null;
  }
}
