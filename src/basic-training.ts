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
//
// Up to four recruits train together online (src/coop/drill.ts runs this in
// the room). Each has his own notes, coaching and report (src/basic-recruit.ts)
// and does the step himself, and the course goes on when all of them have.
import { idle, type Command } from "./command";
import type { BasicBeat, BasicHudPart, BasicKey } from "./basic-beat";
import { type BasicReport, newNotes, type Notes, Recruit } from "./basic-recruit";
import { basicBeats } from "./basic-beats";
import { basicRules, type BasicSound, sergeantId } from "./basic-rules";
import { botCommand } from "./bot-brain";
import { updateDash } from "./dash";
import type { Vec } from "./engine/vec";
import { equipLoadout } from "./loadouts";
import { blocked, dist, groundHeight } from "./map";
import type { Event, Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { strawDummyHp } from "./straw-dummy";
import { leave, tankRules } from "./tanks";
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
  /** This recruit is through; these others are still at it. */
  waitingFor?: number[];
  /** Ticks since this act opened, for its title. */
  actAge: number;
}

export class BasicTraining {
  readonly beats: readonly BasicBeat[] = basicBeats;
  index = 0;
  done = false;
  recruits: Recruit[] = [new Recruit(0)];
  /** The recruit now being taught or judged: count, flag, marked, report and coach() are his. */
  who = this.recruits[0];
  /** Parts of the battle HUD the recruit has been shown so far. */
  readonly hud = new Set<BasicHudPart>();
  /** The sergeant's last beckon, for the renderer (src/coop/salute.ts). */
  beckonAt = -1000;
  /** Noises for the pages to make, drained each tick; to: for that recruit's alone. */
  sounds: { cue: BasicSound; to?: number }[] = [];
  /** The step's notes on the field and on all of them together, cleared as it opens. */
  field: Notes = newNotes();
  live = false;
  private queued: { at: number; run: () => void }[] = [];
  private since = 0;
  private actSince = 0;
  private passedAt?: number;
  private marches = new Map<number, March>();
  private standing = new Map<number, { at: Vec; yaw: number }>();
  private checkpoint: Vec & { yaw: number } = { ...basicMarks.start, yaw: 0 };

  private get notes() {
    return this.beat.together ? this.field : this.who.notes;
  }
  get count() {
    return this.notes.count;
  }
  set count(v) {
    this.notes.count = v;
  }
  get flag() {
    return this.notes.flag;
  }
  set flag(v) {
    this.notes.flag = v;
  }
  get marked() {
    return this.notes.marked;
  }
  set marked(v) {
    this.notes.marked = v;
  }
  get report(): BasicReport {
    return this.who.report;
  }
  /** Set for the page to let go of a held stance and look where he now looks. */
  get released() {
    return this.who.released;
  }
  set released(v) {
    this.who.released = v;
  }
  me(g: Game) {
    return g.players[this.who.id];
  }
  /** Runs a part of the course as it concerns one recruit. */
  private as<T>(r: Recruit, run: () => T): T {
    const was = this.who;
    this.who = r;
    try {
      return run();
    } finally {
      this.who = was;
    }
  }
  private each(run: (r: Recruit) => void) {
    for (const r of this.recruits) this.as(r, () => run(r));
  }

  get beat() {
    return this.beats[this.index];
  }
  age(g: Game) {
    return g.tick - this.since;
  }

  begin(g: Game) {
    this.recruits = [...g.humanPlayerIds].sort((a, b) => a - b).map((id) => new Recruit(id));
    this.who = this.recruits[0] ?? new Recruit(0);
    for (const q of g.players) {
      if (g.humanPlayerIds.includes(q.id)) continue;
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
    this.checkpoint = { ...basicMarks.start, yaw: 0.42 };
    this.each(() => this.issue(g));
    this.station(g, sergeantId, { x: basicMarks.muster.x + 0.4, z: basicMarks.muster.z });
    this.since = this.actSince = g.tick;
    g.tanks.fillAt.blue = Infinity;
    g.commandOverride = (game, soldier) => this.command(game, soldier);
    this.each(() => this.beat.enter?.(this, g));
  }
  /** Him with a rifle, no bombs, and at the last place the course has reached. */
  private issue(g: Game) {
    const p = this.me(g);
    p.faction = "british";
    equipLoadout(p, "rifleman", "service");
    p.grenades = p.smokes = p.rifleGrenades = 0;
    this.stand(g, this.checkpoint, this.checkpoint.yaw);
  }
  /** Online, players come and go: a newcomer joins the step the others are on, and nobody waits for one who has left. */
  private muster(g: Game) {
    const ids = g.humanPlayerIds;
    if (ids.length === this.recruits.length && this.recruits.every((r) => ids.includes(r.id))) return;
    for (const r of this.recruits)
      if (!ids.includes(r.id)) {
        const q = g.players[r.id];
        leave(g, q);
        this.dismiss(g, r.id);
        // Off the field, not lying on it.
        Object.assign(q, { away: true, y: -500, vx: 0, vz: 0 });
      }
    this.recruits = this.recruits.filter((r) => ids.includes(r.id));
    for (const id of [...ids].sort((a, b) => a - b)) {
      if (this.recruits.some((r) => r.id === id)) continue;
      const r = new Recruit(id),
        p = g.players[id];
      this.recruits = [...this.recruits, r].sort((a, b) => a.id - b.id);
      Object.assign(p, { away: undefined, hp: soldierHealth, downed: null, tending: null, protectedUntil: g.tick + 60 });
      this.as(r, () => {
        this.issue(g);
        this.beat.enter?.(this, g);
      });
      r.released = true;
    }
    if (!this.recruits.includes(this.who)) this.who = this.recruits[0] ?? this.who;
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
  /** The recruit's own place in a row of friends facing this way, the first of them on the spot itself. */
  beside(at: Vec, yaw: number): Vec {
    const aside = [0, 1.3, -1.3, 2.6][this.recruits.indexOf(this.who)] ?? 0;
    return { x: at.x + Math.cos(yaw) * aside, z: at.z + Math.sin(yaw) * aside };
  }
  stand(g: Game, at: Vec, yaw: number) {
    this.put(g, this.me(g), this.beside(at, yaw), yaw);
  }
  /** Whom the sergeant and his men look at: the recruit nearest to them. */
  private nearest(g: Game, at: Vec) {
    const all = this.recruits.map((r) => g.players[r.id]);
    return all.reduce((a, b) => (b.hp > 0 && dist(b, at) < dist(a, at) ? b : a), all[0] ?? g.players[0]);
  }
  /** Stands one of the recruit's own side somewhere, alive and out of harm's way. */
  station(g: Game, id: number, at: Vec, face?: number) {
    const q = g.players[id];
    q.hp = soldierHealth;
    q.faction = "british";
    q.downed = null;
    equipLoadout(q, "rifleman", "service");
    const near = this.nearest(g, at);
    this.put(g, q, at, face ?? Math.atan2(near.x - at.x, at.z - near.z));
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
    const p = this.nearest(g, at),
      yaw = Math.atan2(p.x - at.x, at.z - p.z);
    this.put(g, q, at, yaw);
    q.figureTarget = { up: true, at: g.tick };
    this.standing.set(q.id, { at: { x: q.x, z: q.z }, yaw });
    this.sound("raise");
  }
  drop(g: Game, n: number, hit = true) {
    const q = this.red(g, n);
    if (!q.figureTarget?.up) return;
    q.hp = 0;
    q.respawnAt = Infinity;
    q.figureTarget = { up: false, at: g.tick };
    this.standing.delete(q.id);
    if (hit) this.sound("fell");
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
  /** A word to the recruit, or to all of them about a step they do between them. */
  coach(g: Game, text: string, good = false) {
    for (const r of this.beat.together ? this.recruits : [this.who]) r.said = { text, good, until: g.tick + basicRules.coachTicks };
  }
  /** own: only this recruit hears it. */
  sound(cue: BasicSound, own = false) {
    this.sounds.push(own ? { cue, to: this.who.id } : { cue });
  }
  beckon(g: Game) {
    if (g.tick - this.beckonAt < basicRules.beckonEvery) return;
    this.beckonAt = g.tick;
    if (this.age(g) < basicRules.beckonEvery * 2 || this.age(g) > basicRules.hintAfter) this.sound("call");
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
      const p = this.nearest(g, q);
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
  skip(g: Game, id = this.who.id) {
    const r = this.recruits.find((q) => q.id === id);
    if (r && this.skippable(g, r)) r.wantSkip = true;
  }
  skippable(g: Game, r = this.who) {
    return !this.done && !!this.beat.skip && r.passedAt === undefined && this.age(g) > basicRules.skipAfter;
  }
  /** Through with this step while a friend is still at it. */
  waits(id: number) {
    return this.passedAt === undefined && this.recruits.some((r) => r.id === id && r.passedAt !== undefined);
  }

  /** Straight to a step, everything before it as good as done: reviews and tests. */
  jump(g: Game, id: string) {
    if (!this.beats.some((b) => b.id === id)) throw Error("Unknown step");
    while (this.beat.id !== id && !this.done) {
      if (this.beat.together) this.beat.skip?.(this, g);
      else this.each(() => this.beat.skip?.(this, g));
      this.next(g);
    }
  }

  /** After each whole tick. input: the recruit's own command, or each one's by his id. */
  observe(g: Game, input: Command | ((id: number) => Command), events: readonly Event[] = g.events) {
    if (this.done) return;
    this.muster(g);
    const due = this.queued.filter((q) => q.at <= g.tick);
    if (due.length) {
      this.queued = this.queued.filter((q) => q.at > g.tick);
      for (const q of due) q.run();
    }
    this.each((r) => {
      r.report.ticks++;
      for (const e of events) {
        if (e.type === "respawn" && e.actor === r.id) {
          r.report.deaths++;
          this.issue(g);
          this.me(g).protectedUntil = g.tick + 60;
          this.beat.enter?.(this, g);
        }
        if (e.type === "fire" && e.actor === r.id && !this.beat.unscored) r.report.shots++;
      }
    });
    if (this.passedAt === undefined) {
      this.beat.stage?.(this, g, events);
      this.each((r) => this.judge(g, r, typeof input === "function" ? input(r.id) : input, events));
      if (this.recruits.length && this.recruits.every((r) => r.passedAt !== undefined)) this.passedAt = g.tick;
    } else if (
      g.tick - this.passedAt >= (this.beat.rest ?? basicRules.passTicks) &&
      this.recruits.length &&
      this.recruits.every((r) => g.players[r.id].hp > 0)
    )
      this.next(g);
    this.keep(g);
  }
  /** Whether this recruit has now done the step, or asked to be let past it. */
  private judge(g: Game, r: Recruit, input: Command, events: readonly Event[]) {
    const { beat } = this,
      alive = this.me(g).hp > 0;
    if (r.passedAt !== undefined) return;
    let passed = alive && beat.tick(this, g, input, events);
    if (!passed && r.wantSkip && alive) {
      beat.skip!(this, g);
      r.report.skipped++;
      r.released = passed = true;
    }
    r.wantSkip = false;
    if (!passed) return;
    for (const q of beat.together ? this.recruits : [r]) {
      if (q.passedAt !== undefined) continue;
      q.passedAt = g.tick;
      this.sounds.push({ cue: "step", to: q.id });
    }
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
    this.field = newNotes();
    for (const r of this.recruits) {
      r.notes = newNotes();
      r.passedAt = undefined;
    }
    if (this.beat.act !== act) {
      this.actSince = g.tick;
      for (const r of this.recruits) r.said = undefined;
      this.sound("act");
    }
    for (const part of this.beat.hud ?? []) this.hud.add(part);
    this.each(() => this.beat.enter?.(this, g));
  }
  // Figures and sacks stay where they stand, and the recruit's own side comes to no harm.
  private keep(g: Game) {
    for (const [id, { at }] of this.standing) {
      const q = g.players[id];
      Object.assign(q, { x: at.x, z: at.z, vx: 0, vz: 0, hp: strawDummyHp, staggerUntil: 0, lastHit: null });
      q.downed = undefined;
    }
    for (const id of this.marches.keys()) {
      const q = g.players[id];
      if (id === sergeantId || !this.live) if (q.hp > 0 && !q.downed) q.hp = soldierHealth;
    }
    for (const { id } of this.recruits) {
      const p = g.players[id];
      if (!this.live && p.hp > 0) p.hp = Math.max(p.hp, 35);
      if (p.hp <= 0) p.respawnAt = Math.min(p.respawnAt, g.tick + 45);
      // The rifle never runs dry on the ranges.
      if (p.reserve < 20) p.reserve = 60;
    }
    // The tank is his alone: no bot takes the empty seat, and nothing wrecks it.
    g.tanks.fillAt.blue = Infinity;
    for (const t of g.tanks.list) Object.assign(t, { hp: tankRules.hp }).cannon.ammo = tankRules.cannonAmmo;
  }

  /** The step as one recruit's page shows it. */
  view(g: Game, r = this.who): BasicView {
    return this.as(r, () => this.viewed(g, r));
  }
  private viewed(g: Game, r: Recruit): BasicView {
    const beat = this.beat,
      mates = this.beats.filter((b) => b.act === beat.act),
      age = this.age(g),
      passed = r.passedAt !== undefined;
    const keys = typeof beat.keys === "function" ? beat.keys(this, g) : beat.keys;
    return {
      act: beat.act,
      step: mates.indexOf(beat),
      steps: mates.length,
      line: typeof beat.line === "function" ? beat.line(this, g) : beat.line,
      label: typeof beat.label === "function" ? beat.label(this, g) : beat.label,
      keys,
      hint: !passed && age > basicRules.hintAfter ? beat.hint : undefined,
      coach: r.said && g.tick < r.said.until ? { text: r.said.text, good: r.said.good } : undefined,
      progress: passed ? 1 : beat.progress?.(this, g),
      count: beat.count?.(this, g),
      skippable: this.skippable(g, r),
      passed,
      waitingFor: this.waits(r.id) ? this.recruits.filter((q) => q.passedAt === undefined).map((q) => q.id) : undefined,
      actAge: g.tick - this.actSince,
    };
  }
  marker(g: Game, r = this.who) {
    return r.passedAt === undefined ? this.as(r, () => this.beat.marker?.(this, g)) : undefined;
  }
  /** The recruit may raise his field glasses only once the course hands them to him. */
  get glasses() {
    return this.beat.act === 4 && !!this.beat.glasses;
  }
}
