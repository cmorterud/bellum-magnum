// The first battles of someone new, until he has taken a flag: one line under
// the crosshair with the one thing to do next, and the rest of the HUD held
// back to what he needs for it. Everything here reads the battle and changes
// none of it. The view is src/app/first-battle-view.ts.
import { angleDelta } from "./awareness";
import { carriedFlag, flagPosition } from "./ctf";
import { flagContains } from "./domination";
import { targetable } from "./downed";
import { dist } from "./engine/vec";
import { cloudExposure } from "./gas";
import { objectiveOpen } from "./objective-open";
import { wayTo, type Way } from "./stairways";
import type { Event, Sector, Soldier } from "./sim-types";
import type { Game } from "./simulation";

export const firstBattleRules = {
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
  /** To aim at him or fire, he must have been in sight this short a while ago: no shot at a wall he went behind. */
  shotHoldTicks: 20,
  /** Gas this near, or he in it: the mask before anything else (metres). */
  gasNear: 6,
  /** Another flag must be this much nearer before the line turns to it. */
  switchMetres: 15,
  /** The help ends with this many flags taken, */
  flags: 2,
  /** but no sooner than this after his first steps: on a small field two flags fall in half a minute. */
  leastTicks: 90 * 30,
  /** Nor does the rest of the HUD come in sooner than this. */
  plainLeastTicks: 40 * 30,
  /** On a phone: turned this far by now, he has found how to look round (radians). */
  turned: 0.4,
  /** And run for so long, how to run (ticks). */
  ran: 60,
  /** Pushing on for `ticks` and no `metres` further, he is up against something; the way out of it stays on screen for `holdTicks`. After `helpTicks` of it he needs more help than that. */
  stuck: { ticks: 45, metres: 0.5, holdTicks: 75, helpTicks: 240 },
  /** His sights this near the enemy's body are on him; once they are, they may stray so far before the line says otherwise (metres). */
  onTarget: { metres: 0.2, strayed: 0.3 },
};

/** What to do next. `keys` names the actions whose keys the line shows. */
export type FirstStep =
  | { do: "move" }
  /** Only on a phone, where nobody has looked round with his thumb before. */
  | { do: "look" }
  /** Only on a phone: he pushes against a wall. The second time, or when he can't get away, he hears of the switch that walks for him. */
  | { do: "turn"; again: boolean }
  /** On a phone one thing at a time: the sights up, then onto him, then fire. */
  | { do: "shoot"; next?: "aim" | "onto" | "fire" }
  | { do: "mask"; inside: boolean }
  | { do: "steal"; id: string; metres: number }
  | { do: "wait"; flag: Sector }
  | { do: "go"; flag: Sector; metres: number; defend: boolean; stair?: Way["stair"] };

export class FirstBattle {
  private on = false;
  /** For the whole battle, also once the line has left the screen: the death card gives advice. */
  learning = false;
  /** The flag his line is about now, for its marker in the world. */
  goal?: { flag: Sector; defend: boolean; stair?: Way["stair"] };
  private last?: { x: number; z: number };
  private metres = 0;
  /** When he had found the keys. */
  private walkedAt = Infinity;
  private hit = false;
  private flags = 0;
  /** He has killed somebody: he can shoot, and has an ear for something more. */
  fought = false;
  private enemySeen = -Infinity;
  /** The enemy the line about shooting is about, and whether he had his sights on him. */
  private foe?: Soldier;
  private onFoe = false;
  /** The line takes him through a shot: nothing else may tell him what to press, or cover it. */
  teachingShot = false;
  private looked = -Infinity;
  private target?: string;
  /** He plays by touch: the line teaches the right thumb too. */
  private touch = false;
  private turned = 0;
  private yaw?: number;
  /** Ticks he has run: on a phone's narrow screen the line leaves out what he knows. */
  private ranFor = 0;
  private thumbsAt?: number;
  private pushed = { x: NaN, z: NaN, since: 0 };
  private stuckAt = -Infinity;
  private stuckTimes = 0;

  begin(on: boolean, touch = false) {
    this.on = this.learning = on;
    this.touch = touch;
    this.turned = this.stuckTimes = this.ranFor = 0;
    this.yaw = this.thumbsAt = undefined;
    this.pushed = { x: NaN, z: NaN, since: 0 };
    this.stuckAt = -Infinity;
    this.last = this.goal = undefined;
    this.walkedAt = Infinity;
    this.hit = this.fought = false;
    this.metres = this.flags = 0;
    this.enemySeen = this.looked = -Infinity;
    this.target = this.foe = undefined;
    this.onFoe = this.teachingShot = false;
  }

  /** The nearest enemy flag nobody holds, where the battle is for flags carried home. */
  private flagToSteal(g: Game) {
    const p = g.localPlayer;
    if (!g.ctf || g.mission || carriedFlag(g, p)) return;
    let best: { id: string; at: { x: number; z: number }; metres: number } | undefined;
    for (const f of g.ctf.flags) {
      const at = f.team !== p.team && (f.state === "home" || f.state === "dropped") ? flagPosition(g, f) : undefined,
        metres = at ? dist(p, at) : Infinity;
      if (at && metres < (best?.metres ?? Infinity)) best = { id: f.id, at, metres };
    }
    return best;
  }

  /** Whether the HUD keeps to what a first battle needs. */
  plain(g: Pick<Game, "tick">) {
    const r = firstBattleRules;
    return this.on && g.tick < r.plainTicks && (this.flags === 0 || g.tick - this.walkedAt < r.plainLeastTicks);
  }

  event(g: Game, e: Event) {
    if (!this.on) return;
    const p = g.localPlayer;
    if (e.type === "damage" && e.source === p.id && e.actor !== p.id) this.hit = true;
    if (e.type === "death" && e.killer === p.id && e.actor !== p.id) this.fought = true;
    // Picking the enemy's flag up is learning it; from there his own prompt sends him home (src/ctf-hud.ts).
    if (e.type === "flag" && e.action === "take" && e.actor === p.id) this.flags++;
    if (e.type === "capture" && e.team === p.team && p.hp > 0) {
      const flag = g.sectors.find((s) => s.id === e.sector);
      if (flag && flagContains(g, p, flag)) this.flags++;
    }
  }

  /** The one thing to do now, or nothing while the battle speaks for itself. */
  step(g: Game): FirstStep | undefined {
    const step = this.mask(g) ?? this.next(g);
    this.teachingShot = step?.do === "shoot" && !!step.next;
    // Where to look and how to get past a wall is about the same flag.
    if (step?.do === "move" || step?.do === "look" || step?.do === "turn") {
      const flag = this.toFlags(g) ? this.flagFor(g, g.localPlayer) : undefined;
      this.goal = flag && { flag, defend: flag.owner === g.localPlayer.team, stair: wayTo(g.map, g.localPlayer, flag).stair };
    } else if (step?.do !== "shoot" && step?.do !== "mask") this.goal = step?.do === "go" ? step : undefined;
    return step;
  }

  /** Gas on him or close by, and no mask on: for the whole battle, since the first may come late. */
  private mask(g: Game): FirstStep | undefined {
    const p = g.localPlayer;
    if (!this.learning || !g.gas.clouds.length || g.phase !== "playing" || p.hp <= 0 || p.downed) return;
    if (p.tank !== undefined || p.mountedGun !== undefined || p.gasMask?.worn) return;
    if (cloudExposure(g, p)) return { do: "mask", inside: true };
    return cloudExposure(g, p, firstBattleRules.gasNear) ? { do: "mask", inside: false } : undefined;
  }

  private next(g: Game): FirstStep | undefined {
    const r = firstBattleRules;
    if (this.flags >= r.flags && g.tick - this.walkedAt >= r.leastTicks) this.on = false;
    const p = g.localPlayer;
    if (!this.on || g.phase !== "playing" || p.hp <= 0 || p.downed || p.tank !== undefined || p.mountedGun !== undefined) return;
    // He may look round before he takes a step.
    if (this.yaw !== undefined) this.turned += Math.abs(angleDelta(this.yaw, p.yaw));
    this.yaw = p.yaw;
    // The way he has walked, not how far he got: a wall in front of him doesn't count against him.
    if (this.walkedAt === Infinity) {
      if (this.last) this.metres += dist(p, this.last);
      this.last = { x: p.x, z: p.z };
      if (this.metres <= r.walked) return { do: "move" };
      this.walkedAt = g.tick;
    }
    const thumb = this.touch ? this.thumbs(g) : undefined;
    if (thumb) return thumb;
    if (!this.hit) {
      if (g.tick - this.looked >= r.lookTicks) {
        this.looked = g.tick;
        const foe = enemyInView(g, p);
        if (foe) {
          this.foe = foe;
          this.enemySeen = g.tick;
        }
      }
      const ago = g.tick - this.enemySeen;
      if (this.foe && ago < r.shootHoldTicks) {
        if (!this.touch) return { do: "shoot" };
        const next = this.shot(g, p, this.foe);
        if (next === "aim" || ago < r.shotHoldTicks) return { do: "shoot", next };
      }
    }
    const steal = this.flagToSteal(g);
    if (steal) return { do: "steal", id: steal.id, metres: Math.max(5, Math.round(steal.metres / 5) * 5) };
    if (!this.toFlags(g)) return;
    const flag = this.flagFor(g, p);
    // On the flag its own prompt says to stay (src/app/hud.ts).
    if (!flag || flagContains(g, p, flag)) return;
    const o = g.offensive;
    if (o?.zeroHour && o.attacker === p.team && g.tick < o.zeroHour.at) return { do: "wait", flag };
    const { metres, stair } = wayTo(g.map, p, flag);
    return { do: "go", flag, metres: Math.max(5, Math.round(metres / 5) * 5), defend: flag.owner === p.team, ...(stair ? { stair } : {}) };
  }

  /** Whether the line leaves out how to run. */
  get knowsRun() {
    return this.touch && this.ranFor >= firstBattleRules.ran;
  }

  /** What is still to do before his shot at this enemy can hit. */
  private shot(g: Game, p: Soldier, foe: Soldier) {
    const { metres, strayed } = firstBattleRules.onTarget;
    this.onFoe = p.command.aim && sightsOff(p, foe) < (this.onFoe ? strayed : metres) && wayClear(g, p, dist(p, foe));
    return !p.command.aim ? "aim" : this.onFoe ? "fire" : "onto";
  }

  /** What a thumb on glass has still to learn: to look round, and to turn away from a wall. */
  private thumbs(g: Game): FirstStep | undefined {
    const r = firstBattleRules,
      p = g.localPlayer,
      { x, z, sprint } = p.command,
      ticks = g.tick - (this.thumbsAt ?? g.tick);
    this.thumbsAt = g.tick;
    if (sprint && Math.hypot(x, z) > 0.5) this.ranFor += ticks;
    if (this.turned < r.turned) return { do: "look" };
    if (Math.hypot(x, z) < 0.5 || !(Math.hypot(p.x - this.pushed.x, p.z - this.pushed.z) < r.stuck.metres))
      this.pushed = { x: p.x, z: p.z, since: g.tick };
    else if (g.tick - this.pushed.since >= r.stuck.ticks) {
      if (g.tick - this.stuckAt > r.stuck.holdTicks) this.stuckTimes++;
      this.stuckAt = g.tick;
    }
    return g.tick - this.stuckAt < r.stuck.holdTicks
      ? { do: "turn", again: this.stuckTimes > 1 || g.tick - this.pushed.since > r.stuck.helpTicks }
      : undefined;
  }

  /** Which way to look as he comes back: to the flag he is to go to, or the stair that leads to it. He fell looking anywhere, and may come back facing a wall. */
  lookBack(g: Game): number | undefined {
    if (!this.learning) return;
    const steal = this.flagToSteal(g);
    if (steal) return Math.atan2(steal.at.x - g.localPlayer.x, g.localPlayer.z - steal.at.z);
    if (!this.toFlags(g)) return;
    const p = g.localPlayer,
      flag = this.flagFor(g, p);
    if (!flag) return;
    const at = wayTo(g.map, p, flag).stair ?? flag;
    return Math.atan2(at.x - p.x, p.z - at.z);
  }

  private toFlags = (g: Game) => g.scoring !== "eliminations" && !g.ctf && !g.mission;

  // The nearest open flag to take, or to hold where his side has them all; and
  // the same one until it is done with, so the line doesn't waver between two.
  private flagFor(g: Game, p: Soldier) {
    const open = g.sectors.filter((s) => objectiveOpen(g, s)),
      theirs = open.filter((s) => s.owner !== p.team),
      choice = theirs.length ? theirs : open;
    // By the walk there: the flag right over his head may be the farthest of all.
    const walk = (s: Sector) => wayTo(g.map, p, s).metres;
    const near = choice.reduce<Sector | undefined>((best, s) => (!best || walk(s) < walk(best) ? s : best), undefined),
      kept = choice.find((s) => s.id === this.target);
    const flag = near && kept && walk(kept) - walk(near) < firstBattleRules.switchMetres ? kept : near;
    this.target = flag?.id;
    return flag;
  }
}

const tall = (q: Soldier) => (q.prone ? 0.4 : q.crouched ? 1.1 : 1.6);
const yawTo = (p: Soldier, q: Soldier) => angleDelta(p.yaw, Math.atan2(q.x - p.x, p.z - q.z));

/** The enemy in view who is nearest to the middle of it. */
function enemyInView(g: Game, p: Soldier) {
  const eye = { x: p.x, y: p.y + tall(p), z: p.z };
  return g.players
    .filter(
      (q) =>
        q.team !== p.team &&
        targetable(g, q) &&
        dist(p, q) < firstBattleRules.sight &&
        Math.abs(yawTo(p, q)) < firstBattleRules.viewHalfAngle &&
        g.collision.ray(eye, { x: q.x, y: q.y + (q.prone ? 0.3 : q.crouched ? 0.9 : 1.4), z: q.z }) > 0.99,
    )
    .reduce<Soldier | undefined>((best, q) => (!best || Math.abs(yawTo(p, q)) < Math.abs(yawTo(p, best)) ? q : best), undefined);
}

/** Whether a shot flies so far: his chest may show over a wagon that his legs are behind. */
function wayClear(g: Game, p: Soldier, metres: number) {
  const eye = { x: p.x, y: p.y + tall(p), z: p.z },
    at = { x: p.x + Math.sin(p.yaw) * metres, y: eye.y + Math.tan(p.pitch) * metres, z: p.z - Math.cos(p.yaw) * metres };
  return g.collision.ray(eye, at) > 0.97;
}

/** How far beside his body the sights point, where he stands (metres). */
function sightsOff(p: Soldier, q: Soldier) {
  const metres = dist(p, q),
    off = yawTo(p, q);
  if (Math.abs(off) > 1) return Infinity;
  const height = p.y + tall(p) + Math.tan(p.pitch) * metres - q.y;
  return Math.max(Math.abs(Math.sin(off)) * metres, 0.4 - height, height - tall(q));
}
