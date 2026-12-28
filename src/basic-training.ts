// Basic training: the first eight minutes of the game, in one unbroken run.
//
// A sergeant walks the camp with the recruit. He shows each move before he
// asks for it, waits at the far end and beckons; the page shows one line of
// his and the keys that do it (src/basic-training-view.ts). No clock runs and
// nothing resets: a mistake gets a word about that mistake, a recruit who is
// stuck gets a plainer hint and then a way past, and the course always ends in
// a live assault on a trench.
//
// This is the director: it moves the sergeant, the section, the pop-up figures
// and the live enemy, and judges the recruit by what the simulation reports.
// The script it runs is src/basic-beats.ts. Nothing here touches the page.
import { idle, type Command } from "./command";
import type { BasicBeat, BasicHudPart, BasicKey } from "./basic-beat";
import { basicBeats } from "./basic-beats";
import { basicRules, sergeantId } from "./basic-rules";
import { botCommand } from "./bot-brain";
import { updateDash } from "./dash";
import type { Vec } from "./engine/vec";
import { equipLoadout } from "./loadouts";
import { blocked, dist, groundHeight } from "./map";
import type { Event, Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { strawDummyHp } from "./straw-dummy";
import { tankRules } from "./tanks";
import { basicMarks } from "./training-map";
import { soldierHealth } from "./weapon-stats";

/** One stretch of a scripted soldier's path. */
export interface Leg extends Vec {
  run?: boolean;
  slide?: boolean;
  climb?: boolean;
  crawl?: boolean;
}
interface March {
  legs: Leg[];
  since: number;
  // Where he looks once he has arrived; the recruit when absent.
  face?: number;
  // Strike whatever hangs in front of him on arrival (the sacks).
  thrust?: boolean;
  crouch?: boolean;
}

export interface BasicReport {
  ticks: number;
  shots: number;
  hits: number;
  madHits: number;
  /** Bombs thrown until one landed among the figures, and how close it fell in metres. */
  bombs: number;
  bombMiss?: number;
  chargeTicks?: number;
  assaultTicks?: number;
  deaths: number;
  skipped: number;
}
export type BasicSound = "step" | "act" | "raise" | "fell" | "whistle" | "alarm" | "call" | "tock";
export interface BasicView {
  act: number;
  step: number;
  steps: number;
  line: string;
  label: string;
  keys: readonly BasicKey[];
  hint?: string;
  coach?: { text: string; good: boolean };
  progress?: number;
  count?: string;
  skippable: boolean;
  passed: boolean;
  /** Ticks since this act opened, for its title. */
  actAge: number;
}

export class BasicTraining {
  readonly beats: readonly BasicBeat[] = basicBeats;
  index = 0;
  done = false;
  report: BasicReport = { ticks: 0, shots: 0, hits: 0, madHits: 0, bombs: 0, deaths: 0, skipped: 0 };
  /** Parts of the battle HUD the recruit has been shown so far. */
  readonly hud = new Set<BasicHudPart>();
  /** The sergeant's last beckon, for the renderer (src/coop/salute.ts). */
  beckonAt = -1000;
  /** Noises for the page to make, drained each tick. */
  sounds: BasicSound[] = [];
  /** Set for the page to let go of a held stance after a step was skipped. */
  released = false;
  // A step's own notes, cleared as it opens.
  count = 0;
  flag = 0;
  marked: number[] = [];
  live = false;
  private queued: { at: number; run: () => void }[] = [];
  private since = 0;
  private actSince = 0;
  private passedAt?: number;
  private said?: { text: string; good: boolean; until: number };
  private marches = new Map<number, March>();
  private standing = new Map<number, { at: Vec; yaw: number }>();
  private checkpoint: Vec & { yaw: number } = { ...basicMarks.start, yaw: 0 };
  private wantSkip = false;

  get beat() {
    return this.beats[this.index];
  }
  age(g: Game) {
    return g.tick - this.since;
  }

  begin(g: Game) {
    const p = g.players[0];
    p.faction = "british";
    equipLoadout(p, "rifleman", "service");
    p.grenades = p.smokes = p.rifleGrenades = 0;
    for (const q of g.players.slice(1)) {
      q.hp = 0;
      q.respawnAt = Infinity;
      q.command = idle();
      delete q.unarmed;
      delete q.strawDummy;
      delete q.figureTarget;
    }
    // Nothing on the flag, the guns or the flame kits until the course calls for them.
    Object.assign(g.sectors[0], { x: 40, z: -65, owner: null, control: 0, contested: false });
    this.lockGuns(g);
    for (const kit of g.flames.kits) {
      kit.at = null;
      kit.readyAt = Infinity;
    }
    this.put(g, p, basicMarks.start, 0.42);
    this.station(g, sergeantId, { x: basicMarks.muster.x + 0.4, z: basicMarks.muster.z });
    this.since = this.actSince = g.tick;
    g.tanks.fillAt.blue = Infinity;
    g.commandOverride = (game, soldier) => this.command(game, soldier);
    this.beat.enter?.(this, g);
  }

  lockGuns(g: Game) {
    g.artillery.readyAt.blue = g.artillery.readyAt.red = Number.MAX_SAFE_INTEGER;
  }

  // --- Placing people --------------------------------------------------------
  put(g: Game, p: Soldier, at: Vec, yaw = 0) {
    let safe = { x: at.x, z: at.z };
    search: for (const dx of [0, -0.8, 0.8, -1.6, 1.6])
      for (const dz of [0, 0.8, -0.8, 1.6, -1.6])
        if (!blocked(at.x + dx, at.z + dz, 0.4, g.map)) {
          safe = { x: at.x + dx, z: at.z + dz };
          break search;
        }
    Object.assign(p, {
      ...safe,
      y: groundHeight(safe.x, safe.z, g.map),
      yaw,
      pitch: 0,
      vx: 0,
      vz: 0,
      path: [],
      target: -1,
      hop: null,
      mantle: null,
      fall: null,
      melee: null,
      crouched: false,
      prone: false,
      reloadAt: 0,
      throwAction: null,
      throwUntil: 0,
      command: { ...idle(), yaw },
    });
    p.dash = undefined;
  }
  /** Stands one of the recruit's own side somewhere, alive and out of harm's way. */
  station(g: Game, id: number, at: Vec, face?: number) {
    const q = g.players[id];
    q.hp = soldierHealth;
    q.faction = "british";
    q.downed = null;
    equipLoadout(q, "rifleman", "service");
    this.put(g, q, at, face ?? Math.atan2(g.players[0].x - at.x, at.z - g.players[0].z));
    q.protectedUntil = Infinity;
    this.marches.set(id, { legs: [], since: g.tick, face });
  }
  march(g: Game, id: number, legs: Leg[], after: Partial<Pick<March, "face" | "thrust" | "crouch">> = {}) {
    this.marches.set(id, { legs: [...legs], since: g.tick, ...after });
  }
  arrived(id = sergeantId) {
    return !this.marches.get(id)?.legs.length;
  }
  dismiss(g: Game, id: number) {
    g.players[id].hp = 0;
    g.players[id].respawnAt = Infinity;
    this.marches.delete(id);
  }

  /** Red soldiers are figures, sacks and enemies in turn: this one's roster place. */
  red(g: Game, n: number) {
    return g.players[g.teamSize + n];
  }
  raise(g: Game, n: number, at: Vec) {
    const q = this.red(g, n);
    delete q.strawDummy;
    q.hp = strawDummyHp;
    q.protectedUntil = 0;
    const p = g.players[0],
      yaw = Math.atan2(p.x - at.x, at.z - p.z);
    this.put(g, q, at, yaw);
    q.figureTarget = { up: true, at: g.tick };
    this.standing.set(q.id, { at: { x: q.x, z: q.z }, yaw });
    this.sounds.push("raise");
  }
  drop(g: Game, n: number, hit = true) {
    const q = this.red(g, n);
    if (!q.figureTarget?.up) return;
    q.hp = 0;
    q.respawnAt = Infinity;
    q.figureTarget = { up: false, at: g.tick };
    this.standing.delete(q.id);
    if (hit) this.sounds.push("fell");
  }
  figureUp(g: Game, n: number) {
    return !!this.red(g, n).figureTarget?.up;
  }
  figuresUp(g: Game) {
    return g.players.filter((q) => q.figureTarget?.up).length;
  }
  hangSack(g: Game, n: number, at: Vec) {
    const q = this.red(g, n);
    delete q.figureTarget;
    q.strawDummy = true;
    q.hp = strawDummyHp;
    this.put(g, q, at, Math.PI);
    q.protectedUntil = 0;
    q.recentDamage = [];
    this.standing.set(q.id, { at: { x: q.x, z: q.z }, yaw: Math.PI });
  }
  clearReds(g: Game) {
    this.standing.clear();
    for (const q of g.players)
      if (q.team === "red") {
        q.hp = 0;
        q.respawnAt = Infinity;
        delete q.figureTarget;
        delete q.strawDummy;
      }
  }
  /** A live enemy, a recruit himself, who fights back. */
  enlist(g: Game, n: number, at: Vec) {
    const q = this.red(g, n);
    delete q.figureTarget;
    delete q.strawDummy;
    q.hp = soldierHealth;
    q.deaths = 0;
    q.faction = "german";
    equipLoadout(q, "rifleman", "service");
    this.put(g, q, at, Math.PI);
    q.protectedUntil = 0;
  }

  // --- Talking ---------------------------------------------------------------
  coach(g: Game, text: string, good = false) {
    this.said = { text, good, until: g.tick + basicRules.coachTicks };
  }
  beckon(g: Game) {
    if (g.tick - this.beckonAt < basicRules.beckonEvery) return;
    this.beckonAt = g.tick;
    if (this.age(g) < basicRules.beckonEvery * 2 || this.age(g) > basicRules.hintAfter) this.sounds.push("call");
  }
  /** Something the script has coming, this many ticks from now, whatever step it is by then. */
  later(g: Game, ticks: number, run: () => void) {
    this.queued.push({ at: g.tick + ticks, run });
  }
  setCheckpoint(at: Vec, yaw: number) {
    this.checkpoint = { x: at.x, z: at.z, yaw };
  }

  // --- Commands --------------------------------------------------------------
  command(g: Game, q: Soldier): Command {
    const still = this.standing.get(q.id);
    if (still) return { ...idle(), yaw: still.yaw };
    if (this.live) {
      const march = this.marches.get(q.id);
      if (march?.legs.length) return this.marching(g, q, march);
      return botCommand(g, q);
    }
    const march = this.marches.get(q.id);
    return march ? this.marching(g, q, march) : { ...idle(), yaw: q.yaw };
  }
  private marching(g: Game, q: Soldier, march: March): Command {
    const turn = (to: number, rate = 0.16) => {
      const d = Math.atan2(Math.sin(to - q.yaw), Math.cos(to - q.yaw));
      return q.yaw + Math.max(-rate, Math.min(rate, d));
    };
    const leg = march.legs[0];
    if (leg && !q.mantle && !q.dash && dist(q, leg) < (leg.run ? 0.9 : 0.55)) {
      march.legs.shift();
      march.since = g.tick;
      return this.marching(g, q, march);
    }
    if (!leg) {
      const p = g.players[0];
      const c = { ...idle(), yaw: turn(march.face ?? Math.atan2(p.x - q.x, q.z - p.z)), crouch: march.crouch };
      if (march.thrust && !q.melee && g.tick % 40 === q.id * 3) c.melee = true;
      return c;
    }
    // Wedged on something for a while: he is simply there.
    if (g.tick - march.since > (leg.crawl ? 24 : 9) * 30 + dist(q, leg) * 8) {
      this.put(g, q, leg, q.yaw);
      march.since = g.tick;
    }
    const d = dist(q, leg) || 1,
      c: Command = { ...idle(), x: (leg.x - q.x) / d, z: (leg.z - q.z) / d, sprint: !!leg.run };
    c.yaw = turn(Math.atan2(c.x, -c.z), 0.3);
    if (leg.slide) {
      const { beam } = basicMarks,
        gap = q.z - beam.z;
      c.sprint = true;
      if ((gap < 2.6 && gap > -0.9) || q.dash) c.crouch = true;
      const dash = updateDash(g, q, c);
      if (dash) g.emit({ type: "dash", actor: q.id, kind: dash, at: { x: q.x, y: q.y, z: q.z } });
    } else if (q.dash) updateDash(g, q, c);
    if (leg.climb) c.mantle = true;
    if (leg.crawl) c.prone = true;
    return c;
  }

  // --- The run ---------------------------------------------------------------
  /** Enter: past a step the recruit has been stuck on. */
  skip(g: Game) {
    if (this.skippable(g)) this.wantSkip = true;
  }
  skippable(g: Game) {
    return !this.done && !!this.beat.skip && this.passedAt === undefined && this.age(g) > basicRules.skipAfter;
  }

  /** Straight to a step, everything before it as good as done: reviews and tests. */
  jump(g: Game, id: string) {
    if (!this.beats.some((b) => b.id === id)) throw Error("Unknown step");
    while (this.beat.id !== id && !this.done) {
      this.beat.skip?.(this, g);
      this.next(g);
    }
  }

  observe(g: Game, input: Command, events: readonly Event[] = g.events) {
    if (this.done) return;
    const p = g.players[0],
      beat = this.beat;
    this.report.ticks++;
    const due = this.queued.filter((q) => q.at <= g.tick);
    if (due.length) {
      this.queued = this.queued.filter((q) => q.at > g.tick);
      for (const q of due) q.run();
    }
    for (const e of events) {
      if (e.type === "respawn" && e.actor === 0) {
        this.report.deaths++;
        equipLoadout(p, "rifleman", "service");
        p.grenades = p.smokes = p.rifleGrenades = 0;
        this.put(g, p, this.checkpoint, this.checkpoint.yaw);
        p.protectedUntil = g.tick + 60;
        this.beat.enter?.(this, g);
      }
      if (e.type === "fire" && e.actor === 0 && !this.beat.unscored) this.report.shots++;
    }
    if (this.passedAt === undefined) {
      let passed = p.hp > 0 && beat.tick(this, g, input, events);
      if (!passed && this.wantSkip && p.hp > 0) {
        beat.skip!(this, g);
        this.report.skipped++;
        this.released = passed = true;
      }
      this.wantSkip = false;
      if (passed) {
        this.passedAt = g.tick;
        this.sounds.push("step");
      }
    } else if (g.tick - this.passedAt >= (beat.rest ?? basicRules.passTicks) && p.hp > 0) this.next(g);
    this.keep(g);
    if (p.hp <= 0) p.respawnAt = Math.min(p.respawnAt, g.tick + 45);
  }
  private next(g: Game) {
    const act = this.beat.act;
    this.passedAt = undefined;
    if (this.index === this.beats.length - 1) {
      this.done = true;
      return;
    }
    this.index++;
    this.since = g.tick;
    this.count = this.flag = 0;
    this.marked = [];
    if (this.beat.act !== act) {
      this.actSince = g.tick;
      this.said = undefined;
      this.sounds.push("act");
    }
    for (const part of this.beat.hud ?? []) this.hud.add(part);
    this.beat.enter?.(this, g);
  }
  // Figures and sacks stay where they stand, and the recruit's own side comes to no harm.
  private keep(g: Game) {
    const p = g.players[0];
    for (const [id, { at }] of this.standing) {
      const q = g.players[id];
      Object.assign(q, { x: at.x, z: at.z, vx: 0, vz: 0, hp: strawDummyHp, staggerUntil: 0, lastHit: null });
      q.downed = undefined;
    }
    for (const id of this.marches.keys()) {
      const q = g.players[id];
      if (id === sergeantId || !this.live) if (q.hp > 0 && !q.downed) q.hp = soldierHealth;
    }
    if (!this.live && p.hp > 0) p.hp = Math.max(p.hp, 35);
    // The tank is his alone: no bot takes the empty seat, and nothing wrecks it.
    g.tanks.fillAt.blue = Infinity;
    for (const t of g.tanks.list) Object.assign(t, { hp: tankRules.hp }).cannon.ammo = tankRules.cannonAmmo;
    // The rifle never runs dry on the ranges.
    if (p.reserve < 20) p.reserve = 60;
  }

  view(g: Game): BasicView {
    const beat = this.beat,
      mates = this.beats.filter((b) => b.act === beat.act),
      age = this.age(g),
      passed = this.passedAt !== undefined;
    const keys = typeof beat.keys === "function" ? beat.keys(this, g) : beat.keys;
    return {
      act: beat.act,
      step: mates.indexOf(beat),
      steps: mates.length,
      line: typeof beat.line === "function" ? beat.line(this, g) : beat.line,
      label: typeof beat.label === "function" ? beat.label(this, g) : beat.label,
      keys,
      hint: !passed && age > basicRules.hintAfter ? beat.hint : undefined,
      coach: this.said && g.tick < this.said.until ? { text: this.said.text, good: this.said.good } : undefined,
      progress: passed ? 1 : beat.progress?.(this, g),
      count: beat.count?.(this, g),
      skippable: this.skippable(g),
      passed,
      actAge: g.tick - this.actSince,
    };
  }
  marker(g: Game) {
    return this.passedAt === undefined ? this.beat.marker?.(this, g) : undefined;
  }
  /** The recruit may raise his field glasses only once the course hands them to him. */
  get glasses() {
    return this.beat.act === 4 && !!this.beat.glasses;
  }
}
