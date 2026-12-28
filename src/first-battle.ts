// The first battles of someone new, until he has taken a flag: one line under
// the crosshair with the one thing to do next, and the rest of the HUD held
// back to what he needs for it. Everything here reads the battle and changes
// none of it. The view is src/app/first-battle-view.ts.
import { angleDelta } from "./awareness";
import type { ServiceRecord } from "./career";
import { flagContains } from "./domination";
import { targetable } from "./downed";
import { dist } from "./engine/vec";
import { objectiveOpen } from "./objective-open";
import type { Event, Sector, Soldier } from "./sim-types";
import type { Game } from "./simulation";

export const firstBattleRules = {
  /** He gets the help in this many battles at most, taken a flag or not. */
  battles: 3,
  /** The rest of the HUD comes in after this long, flag or no flag. */
  plainTicks: 5 * 60 * 30,
  /** Walked this far, he has found the keys (metres). */
  walked: 6,
  /** An enemy this near and in view is one to shoot at. */
  sight: 50,
  viewHalfAngle: 0.6,
  lookTicks: 10,
  /** The line about shooting stays this long after the enemy is out of sight. */
  shootHoldTicks: 60,
  /** Another flag must be this much nearer before the line turns to it. */
  switchMetres: 15,
  /** The help ends with this many flags taken. */
  flags: 2,
};

/** Still new: no flag taken yet, and only a battle or two fought. */
export const stillNew = (record: Pick<ServiceRecord, "battles" | "captures">) =>
  record.captures === 0 && record.battles < firstBattleRules.battles;

/** What to do next. `keys` names the actions whose keys the line shows. */
export type FirstStep =
  { do: "move" } | { do: "shoot" } | { do: "wait"; flag: Sector } | { do: "go"; flag: Sector; metres: number; defend: boolean };

export class FirstBattle {
  private on = false;
  /** For the whole battle, also once the line has left the screen: the death card gives advice. */
  learning = false;
  private from?: { x: number; z: number };
  private walked = false;
  private hit = false;
  private flags = 0;
  private enemySeen = -Infinity;
  private looked = -Infinity;
  private target?: string;

  begin(on: boolean) {
    this.on = this.learning = on;
    this.from = undefined;
    this.walked = this.hit = false;
    this.flags = 0;
    this.enemySeen = this.looked = -Infinity;
    this.target = undefined;
  }

  /** Whether the HUD keeps to what a first battle needs. */
  plain(g: Pick<Game, "tick">) {
    return this.on && this.flags === 0 && g.tick < firstBattleRules.plainTicks;
  }

  event(g: Game, e: Event) {
    if (!this.on) return;
    const p = g.localPlayer;
    if (e.type === "damage" && e.source === p.id && e.actor !== p.id) this.hit = true;
    if (e.type === "capture" && e.team === p.team && p.hp > 0) {
      const flag = g.sectors.find((s) => s.id === e.sector);
      if (flag && flagContains(g, p, flag) && ++this.flags >= firstBattleRules.flags) this.on = false;
    }
  }

  /** The one thing to do now, or nothing while the battle speaks for itself. */
  step(g: Game): FirstStep | undefined {
    const p = g.localPlayer;
    if (!this.on || g.phase !== "playing" || p.hp <= 0 || p.downed || p.tank !== undefined || p.mountedGun !== undefined) return;
    this.from ??= { x: p.x, z: p.z };
    this.walked ||= dist(p, this.from) > firstBattleRules.walked;
    if (!this.walked) return { do: "move" };
    if (!this.hit) {
      if (g.tick - this.looked >= firstBattleRules.lookTicks) {
        this.looked = g.tick;
        if (enemyInView(g, p)) this.enemySeen = g.tick;
      }
      if (g.tick - this.enemySeen < firstBattleRules.shootHoldTicks) return { do: "shoot" };
    }
    if (g.scoring === "eliminations" || g.ctf || g.mission) return;
    const flag = this.flagFor(g, p);
    // On the flag its own prompt says to stay (src/app/hud.ts).
    if (!flag || flagContains(g, p, flag)) return;
    const o = g.offensive;
    if (o?.zeroHour && o.attacker === p.team && g.tick < o.zeroHour.at) return { do: "wait", flag };
    return { do: "go", flag, metres: Math.max(5, Math.round(dist(p, flag) / 5) * 5), defend: flag.owner === p.team };
  }

  // The nearest open flag to take, or to hold where his side has them all; and
  // the same one until it is done with, so the line doesn't waver between two.
  private flagFor(g: Game, p: Soldier) {
    const open = g.sectors.filter((s) => objectiveOpen(g, s)),
      theirs = open.filter((s) => s.owner !== p.team),
      choice = theirs.length ? theirs : open;
    const near = choice.reduce<Sector | undefined>((best, s) => (!best || dist(p, s) < dist(p, best) ? s : best), undefined),
      kept = choice.find((s) => s.id === this.target);
    const flag = near && kept && dist(p, kept) - dist(p, near) < firstBattleRules.switchMetres ? kept : near;
    this.target = flag?.id;
    return flag;
  }
}

function enemyInView(g: Game, p: Soldier) {
  const eye = { x: p.x, y: p.y + (p.prone ? 0.4 : p.crouched ? 1.1 : 1.6), z: p.z };
  return g.players.some(
    (q) =>
      q.team !== p.team &&
      targetable(g, q) &&
      dist(p, q) < firstBattleRules.sight &&
      Math.abs(angleDelta(p.yaw, Math.atan2(q.x - p.x, p.z - q.z))) < firstBattleRules.viewHalfAngle &&
      g.collision.ray(eye, { x: q.x, y: q.y + (q.prone ? 0.3 : q.crouched ? 0.9 : 1.4), z: q.z }) > 0.99,
  );
}
