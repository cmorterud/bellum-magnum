// The killcam: once your own death has played (src/death-sequence.ts), the last two seconds of it again,
// over the shoulder of the man who killed you, slowing as he fires. It fits in what is left of the five
// seconds everyone waits (redeployTicks), so nobody comes back later for it.
//
// Every page keeps the last three seconds of what it was itself shown of each soldier (`Reel`), alone as
// online, so nothing more is sent for it and it can show nothing the page was not told at the time. Only the
// soldiers are played again: shells, smoke and broken walls are as they are now. Presentation only.
//
// This file holds the record and the clock; src/render/killcam.ts draws it and src/app/killcam-view.ts runs it.
import { angleDelta } from "./ai/senses";
import type { DeathReport } from "./combat-history";
import { drawnFields } from "./coop/soldier-snapshot";
import type { V3 } from "./engine/vec";
import { sceneNow } from "./phase-scenes";
import type { Event, Soldier } from "./sim-types";
import type { Game } from "./simulation";

// Ticks, 30 a second. "Shown" ticks are those of the past as it is played again; the rest are the screen's own.
export const killcamRules = {
  // Starts this long after the death: the view from the ground has gone dark by then.
  after: 50,
  // How long it lasts, and the least worth showing.
  length: 100,
  least: 54,
  // It slows from just before the blow lands until just after (shown ticks).
  slow: { rate: 0.35, before: 5, after: 3 },
  // It runs on this long after the blow lands, while he falls.
  tail: 31,
  // In from the dark, and back to it.
  fadeIn: 7,
  fadeOut: 5,
  // Ticks kept, and how long after the blow the record still runs.
  kept: 98,
  recordOn: 25,
  // Whoever threw a grenade from further off than this stays unknown.
  throwReach: 60,
};

// What changes all the time goes into one array of numbers. Of everything else a soldier's record only
// gets a new copy when something in it has changed.
const moving = ["x", "y", "z", "vx", "vz", "yaw", "pitch", "recoilPitch", "recoilYaw"] as const satisfies readonly (keyof Soldier)[];
const poses = ["aim", "fire", "sprint", "firstPerson", "observing"] as const;
const width = moving.length + 1;
const left = new Set<string>([...moving, "id", "team", "teamIndex", "kills", "assists", "captures"]);
const steady = drawnFields.filter((key) => !left.has(key));
type Steady = { [key: string]: unknown };

/** The same to look at: alike, or two objects with the same things in them. */
function alike(a: unknown, b: unknown) {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const one = a as Steady,
    two = b as Steady;
  for (const key in one) if (!Object.is(one[key], two[key])) return false;
  for (const key in two) if (!(key in one)) return false;
  return true;
}

/** What is played again besides the soldiers. */
export type Told = Extract<Event, { type: "fire" | "grenadeExplosion" }>;
/** Between which two kept ticks a moment lies. */
interface Place {
  from: number;
  to: number;
  part: number;
}

/** The last seconds of every soldier, as this page was shown them. */
export class Reel {
  private men = 0;
  private next = 0;
  private count = 0;
  private taken = 0;
  private readonly ticks = new Float64Array(killcamRules.kept);
  private numbers = new Float32Array(0);
  private rest: (Steady | undefined)[] = [];
  private latest: (Steady | undefined)[] = [];
  told: Told[] = [];

  clear() {
    this.count = this.next = 0;
    this.told.length = 0;
    this.rest.fill(undefined);
    this.latest.fill(undefined);
  }
  get first() {
    return this.count ? this.ticks[this.slot(0)] : Infinity;
  }
  get last() {
    return this.count ? this.ticks[this.slot(this.count - 1)] : -Infinity;
  }
  private slot(i: number) {
    return (this.next - this.count + i + killcamRules.kept) % killcamRules.kept;
  }

  record(g: Pick<Game, "players" | "tick" | "localPlayerId">) {
    const { players, localPlayerId } = g,
      turn = this.taken++ & 1;
    if (players.length !== this.men) {
      this.men = players.length;
      this.numbers = new Float32Array(killcamRules.kept * this.men * width);
      this.rest = Array.from({ length: killcamRules.kept * this.men }, () => undefined);
      this.latest = Array.from({ length: this.men }, () => undefined);
      this.clear();
    }
    const slot = this.next;
    this.ticks[slot] = g.tick;
    this.next = (slot + 1) % killcamRules.kept;
    this.count = Math.min(killcamRules.kept, this.count + 1);
    for (let i = 0; i < this.men; i++) {
      const p = players[i],
        at = (slot * this.men + i) * width;
      for (let k = 0; k < moving.length; k++) this.numbers[at + k] = p[moving[k]];
      let flags = 0;
      for (let k = 0; k < poses.length; k++) if (p.command[poses[k]]) flags |= 1 << k;
      this.numbers[at + moving.length] = flags;
      // Stances and wounds are looked over every other time, half the men each, but his own always.
      const last = (i & 1) === turn && i !== localPlayerId ? this.latest[i] : undefined;
      this.rest[slot * this.men + i] = last ?? this.steadyOf(p, i);
    }
    const old = this.first;
    if (this.told.length && this.told[0].tick < old) this.told = this.told.filter((e) => e.tick >= old);
  }
  private steadyOf(p: Soldier, i: number) {
    const was = this.latest[i];
    if (was) {
      let same = true;
      for (let k = 0; same && k < steady.length; k++) same = alike(was[steady[k]], p[steady[k]]);
      if (same) return was;
    }
    const now: Steady = {};
    for (const key of steady) now[key] = p[key];
    return (this.latest[i] = now);
  }

  /** A copy that stays as it is while this one runs on. */
  copy(): Reel {
    const to = new Reel();
    to.men = this.men;
    to.next = this.next;
    to.count = this.count;
    to.ticks.set(this.ticks);
    to.numbers = this.numbers.slice();
    to.rest = this.rest.slice();
    to.told = this.told.slice();
    return to;
  }

  /** Where a tick is found, or the nearest kept. */
  place(tick: number): Place {
    let i = 0;
    while (i < this.count - 1 && this.ticks[this.slot(i)] < tick) i++;
    const to = this.slot(i),
      from = this.slot(Math.max(0, i - 1)),
      gap = this.ticks[to] - this.ticks[from];
    return { from, to, part: gap > 0 ? Math.max(0, Math.min(1, (tick - this.ticks[from]) / gap)) : 1 };
  }
  /** A soldier's other fields then. Like the picture of a battle, it is the later tick that is being moved towards. */
  steadyAt(id: number, at: Place): Partial<Soldier> | undefined {
    return this.rest[at.to * this.men + id] as Partial<Soldier> | undefined;
  }
  /** Makes `man` what he was then. `worn` is the record he has on, so that it is only put on him when it changes. */
  pose(man: Soldier, id: number, at: Place, worn: Map<number, unknown>) {
    const a = (at.from * this.men + id) * width,
      b = (at.to * this.men + id) * width,
      n = this.numbers;
    const steady = this.steadyAt(id, at);
    if (worn.get(id) !== steady) {
      worn.set(id, steady);
      Object.assign(man, steady);
    }
    // Further than anyone goes in a tick or two: he was put there.
    const part = Math.hypot(n[b] - n[a], n[b + 2] - n[a + 2]) > 3 ? 1 : at.part,
      mixed = (k: number) => n[a + k] + (n[b + k] - n[a + k]) * part;
    for (let k = 0; k < moving.length; k++) man[moving[k]] = mixed(k);
    man.yaw = n[a + 5] + angleDelta(n[a + 5], n[b + 5]) * part;
    const flags = n[b + moving.length];
    for (let k = 0; k < poses.length; k++) man.command[poses[k]] = !!(flags & (1 << k));
  }
}

/** The shown tick `age` ticks in, and how fast it runs there. */
export function killcamClock(age: number, length: number, blow: number) {
  const { slow, tail } = killcamRules,
    lands = length - tail,
    slows = lands - slow.before / slow.rate,
    over = lands + slow.after / slow.rate;
  if (age < slows) return { tick: blow - slow.before - (slows - age), rate: 1 };
  if (age < over) return { tick: blow + (age - lands) * slow.rate, rate: slow.rate };
  return { tick: blow + slow.after + (age - over), rate: 1 };
}
/** How long it can last when the record begins at `first` and he comes back in `wait` ticks. */
export function killcamLength(first: number, blow: number, wait: number) {
  const { slow, tail, length } = killcamRules;
  return Math.min(length, wait, blow - slow.before - first + slow.before / slow.rate + tail);
}

const aboard = ["tank", "sidecar", "slide", "horse", "behind", "chute", "aloft", "away", "figureTarget", "strawDummy"] as const;
/** On his own feet, or at a gun on the ground: vehicles and horses aren't played again. */
const afoot = (p: Partial<Soldier>) => aboard.every((key) => (p[key] ?? undefined) === undefined);

/** Whether the man who killed him may be shown doing it. */
export function showsKiller(report: DeathReport, victim: Soldier, killer: Soldier | undefined) {
  if (!killer || killer.id === victim.id || killer.team === victim.team) return false;
  // Whoever called the guns is never given away, nor are a tank's crew seen at it.
  if (!["bullet", "melee", "grenade", "flame", "burn"].includes(report.kind)) return false;
  return report.kind !== "grenade" || Math.hypot(killer.x - victim.x, killer.z - victim.z) <= killcamRules.throwReach;
}

/** What is on the screen while it runs. */
export interface KillcamShow {
  /** Which death it is of (Soldier.deaths). */
  life: number;
  killer: number;
  victim: number;
  /** The tick the blow landed: he died of it then, or went down. */
  blow: number;
  /** Ticks since it began, and how many it lasts. */
  age: number;
  length: number;
  /** The moment shown, and how fast time goes by there. */
  tick: number;
  rate: number;
  /** The soldiers as they were; everybody else is drawn as he is now. */
  men: ReadonlyMap<number, Soldier>;
  /** The shot that hit him. */
  shot?: { from: V3; tick: number; seed: number };
  /** What happens on this picture. */
  told: readonly Told[];
  /** How dark it is, 0..1. */
  veil: number;
}
type Watched = Pick<Game, "players" | "tick" | "localPlayer" | "localPlayerId" | "phase" | "mission" | "offensive">;
interface Running extends KillcamShow {
  reel: Reel;
  began: number;
  men: Map<number, Soldier>;
  worn: Map<number, unknown>;
}

export class Killcam {
  private readonly reel = new Reel();
  /** The moment he went down, kept while he bleeds: he may die of it half a minute later. */
  private down?: { at: number; source: number; reel?: Reel };
  private running?: Running;
  /** The death it has been shown for, or can't be. */
  private done = -1;
  /** He died of what had put him down. */
  private ofWounds = false;
  private seen = -1;

  get show(): KillcamShow | undefined {
    return this.running;
  }
  reset() {
    this.reel.clear();
    this.down = this.running = undefined;
    this.done = this.seen = -1;
    this.ofWounds = false;
  }
  event(g: Watched, e: Event) {
    if (e.type === "fire" || e.type === "grenadeExplosion") {
      if (this.recording(g)) this.reel.told.push(e);
    } else if (e.type === "death" && e.actor === g.localPlayer.id) this.ofWounds = e.fate === "bled" || e.fate === "gaveUp";
  }
  /** Whether what happens now is still worth keeping. */
  private recording(g: Watched) {
    const p = g.localPlayer;
    return p.hp > 0 || (p.lastDeath?.life === p.deaths && g.tick - p.lastDeath.tick <= killcamRules.recordOn);
  }
  /** Once a picture, before it is drawn. */
  record(g: Watched) {
    // A new battle.
    if (g.tick < this.seen) this.reset();
    // A battle alone and one online come by half ticks; bots move on whole ones.
    if (g.tick - this.seen < 1 || !this.recording(g)) return;
    // Back from the dead: what came before has no part in it.
    if (g.tick - this.seen > killcamRules.recordOn) this.reel.clear();
    this.seen = g.tick;
    this.reel.record(g);
    const { downed } = g.localPlayer;
    if (!downed) {
      if (g.localPlayer.hp > 0) this.down = undefined;
    } else if (this.down?.at !== downed.since) this.down = { at: downed.since, source: downed.wound.source };
    else if (!this.down.reel && g.tick - downed.since >= killcamRules.recordOn - 2) this.down.reel = this.reel.copy();
  }

  /** Away with it, for this death. */
  skip() {
    if (!this.running) return;
    this.done = this.running.life;
    this.running = undefined;
  }

  /** Moves it on to what is on the screen at `tick`; `allowed` false puts it away. */
  update(g: Watched, tick: number, allowed = true): KillcamShow | undefined {
    const p = g.localPlayer;
    // A scene as a line falls has the camera (src/phase-scenes.ts). It puts everybody's return off, so one not yet begun comes after it.
    if (!allowed || p.hp > 0 || g.phase !== "playing" || g.mission || sceneNow(g, tick) || p.lastDeath?.life !== p.deaths) {
      this.running = undefined;
      return undefined;
    }
    if (this.running && this.running.life !== p.deaths) this.running = undefined;
    if (!this.running && this.done !== p.deaths && tick - p.lastDeath.tick >= killcamRules.after) {
      this.done = p.deaths;
      this.running = this.begin(g, p, p.lastDeath, tick);
    }
    const run = this.running;
    if (!run) return undefined;
    const age = Math.max(run.age, tick - run.began);
    if (age >= run.length) {
      this.running = undefined;
      return undefined;
    }
    const was = run.tick,
      { fadeIn, fadeOut } = killcamRules;
    run.age = age;
    Object.assign(run, killcamClock(age, run.length, run.blow));
    run.veil = 0.94 * Math.max(0, 1 - age / fadeIn, 1 - (run.length - age) / fadeOut);
    const at = run.reel.place(run.tick);
    for (const [id, man] of run.men) run.reel.pose(man, id, at, run.worn);
    run.told = run.reel.told.filter((e) => e.tick > was && e.tick <= run.tick && (e.type !== "fire" || run.men.has(e.actor)));
    return run;
  }

  private begin(g: Watched, p: Soldier, report: DeathReport, tick: number): Running | undefined {
    const wounded = this.ofWounds && this.down?.source === report.source ? this.down : undefined,
      reel = wounded ? wounded.reel : this.reel,
      blow = wounded?.at ?? report.tick,
      killer = g.players[report.source];
    if (!reel || !showsKiller(report, p, killer)) return undefined;
    const length = killcamLength(reel.first, blow, p.respawnAt - tick);
    if (!(length >= killcamRules.least)) return undefined;
    const start = reel.place(killcamClock(0, length, blow).tick),
      struck = reel.place(blow - 1),
      end = reel.place(Math.min(reel.last, killcamClock(length, length, blow).tick)),
      // Up and about the whole time, and no other life than the one he has now.
      shown = (q: Soldier) => {
        const a = reel.steadyAt(q.id, start),
          b = reel.steadyAt(q.id, end);
        if (!a || !b || !(a.hp! > 0) || !afoot(a) || !afoot(b)) return false;
        if (q.id === p.id) return true;
        if (q.id === killer.id) return reel.steadyAt(q.id, struck)!.hp! > 0;
        return q.hp > 0 && a.deaths === q.deaths && b.deaths === q.deaths && afoot(q);
      };
    if (!shown(p) || !shown(killer)) return undefined;
    const men = new Map<number, Soldier>();
    for (const q of g.players) if (shown(q)) men.set(q.id, { ...q, command: { ...q.command } });
    const fired =
      report.kind === "bullet"
        ? reel.told.filter((e): e is Extract<Told, { type: "fire" }> => e.type === "fire" && e.actor === killer.id && e.tick <= blow).at(-1)
        : undefined;
    return {
      life: p.deaths,
      killer: killer.id,
      victim: p.id,
      blow,
      began: tick,
      age: 0,
      length,
      tick: killcamClock(0, length, blow).tick,
      rate: 1,
      reel,
      men,
      worn: new Map(),
      ...(fired && { shot: { from: fired.from, tick: fired.tick, seed: fired.projectile } }),
      told: [],
      veil: 1,
    };
  }
}
