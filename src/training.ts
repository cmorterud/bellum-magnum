import { BasicTraining } from "./basic-training";
import { cloudExposure, masked } from "./gas";
import { artillerySector } from "./artillery-sectors";
import { crewTank, deployTank, tankRules } from "./tanks";
import { dropFlame, flameRules } from "./flamethrower";
import { resupplyEmplacement } from "./emplacements";
import { layWeapon } from "./weapon-drops";
import type { Game } from "./simulation";
import { botCommand } from "./bot-brain";
import type { Event, Soldier } from "./sim-types";
import { idle, type Command } from "./command";
import { dist, groundHeight, blocked } from "./map";
import type { Vec } from "./engine/vec";
import { equipLoadout, type Loadout, type FactionId, type WeaponState } from "./loadouts";
import { weaponProfile } from "./weapons";
import { soldierHealth } from "./weapon-stats";
import { flagOccupant } from "./domination";
import { smokeRules } from "./smoke";
import { strawDummyHp } from "./straw-dummy";
import {
  trainingStations,
  trainingForwardZ,
  trainingYaw,
  movementMarks,
  demolitionMarks,
  bayonetLane,
  trainingAid,
  trainingFinale,
  trainingInstructor,
  trainingRoutes,
  trainingTank,
  trainingTrenchExit,
  trainingWire,
  type TrainingStationId,
} from "./training-map";

export type TrainingArrival = Pick<Soldier, "x" | "z" | "yaw" | "pitch">;

export const trainingLessons = [
  ["walk", "sprint", "strafe", "crouch", "hop", "wire", "mantle", "view", "step"],
  ["rifle", "reload", "scope", "machineGun", "pistol", "flame", "semi", "deployGun", "fireGun", "reloadGun", "packGun"],
  ["grenade", "smoke"],
  ["thrust", "charge"],
  ["mortarSet", "mortarFire", "mortarHit"],
  ["breach", "tree", "crater"],
  ["gasCall", "gasMask", "gasLand", "gasExposure", "firstAid"],
  ["tankBoard", "tankSteer", "tankDrive", "tankFire", "tankExit"],
  ["reaction", "defeat"],
  ["prepareAssault", "advanceAssault", "clear", "capture"],
] as const;
export type TrainingGoal = (typeof trainingLessons)[number][number];
const drillKits: Partial<Record<TrainingGoal, Loadout>> = {
  deployGun: "emplacement",
  fireGun: "emplacement",
  reloadGun: "emplacement",
  packGun: "emplacement",
  mortarSet: "mortar",
  mortarFire: "mortar",
  mortarHit: "mortar",
};
// Fire support is a trench mortar fire mission: set the tube up in the pit,
// drop a ranging bomb, read the splash and correct onto the target house.
// The pit is off to the side, on the road to the demolition yard: far enough
// out (42 m) for the tube to range on the house.
export const mortarDrill = { pit: { x: -31, z: 21 }, pitRadius: 3, hitRadius: 5 };
// Guided range drills take these weapons off the ready-line benches behind
// the firing line instead of having them handed over.
export const benchDrills = {
  scope: { loadout: "marksman" as Loadout, bench: { x: -9, z: 76 }, label: "Scoped rifle" },
  machineGun: { loadout: "support" as Loadout, bench: { x: 9, z: 76 }, label: "Machine gun" },
  semi: { loadout: "rifleman" as Loadout, bench: { x: 0, z: 76 }, label: "AR-01 rifle", faction: "trainingBlue" as FactionId },
};
export type BenchGoal = keyof typeof benchDrills;
const benchTop = 0.55;
export const isBenchGoal = (goal?: TrainingGoal): goal is BenchGoal => !!goal && goal in benchDrills;

/** Metres each way the strafe drill asks for: a deliberate step, not a twitch. */
export const strafeDistance = 1.5;
export class TrainingSession {
  /** Basic training while it runs (src/basic-training.ts); the ten stations and free practice wait. */
  basic?: BasicTraining;
  lesson = 0;
  free = false;
  loadout: Loadout = "rifleman";
  faction: FactionId = "british";
  progress = trainingLessons.map(() => new Set<TrainingGoal>());
  active = new Map<number, Vec>();
  private shots = new Map<number, TrainingGoal>();
  private previous?: Vec;
  private walked = 0;
  private sprintTicks = 0;
  private views = new Set<boolean>();
  private crouchedForDrill = false;
  private strafed = { left: 0, right: 0, back: 0 };
  private wireStarted = false;
  /** The running time trial: only a guided course from the first station, advanced along the camp road, counts. */
  // The clock waits for the trainee's first step, so reading the welcome is free.
  // `splits` holds the course time at which each station was passed.
  trial?: { ticks: number; started: boolean; splits: number[] };
  /** The last finished time trial, if this course just ended one. */
  trialResult?: { ticks: number; splits: number[] };
  /** Course time at each station in this device's best run, to show splits against. */
  bestSplits?: number[];
  /** Set on the tick a station is passed during a timed run: that station's index. */
  splitAt?: number;
  private reloadingRifle = false;
  private enteredCaptureZone = false;
  private assaultMission?: number;
  private route?: { points: readonly Vec[]; index: number };
  get routePoint() {
    const at = this.route?.points[this.route.index];
    if (at) {
      const trench = trainingTrenchExit.includes(at);
      return { at, trench, radius: trench ? 0.8 : 1.8 };
    }
  }
  private gasDrill?: { id: number; calledAt: number };
  get station() {
    return trainingStations[this.lesson];
  }
  get goals(): readonly TrainingGoal[] {
    return trainingLessons[this.lesson];
  }
  get combat() {
    if (this.basic) return this.basic.live;
    return this.id === "squad" || this.id === "finale";
  }
  get passed() {
    return this.goals.every((goal) => this.progress[this.lesson].has(goal));
  }
  get finalePassed() {
    return !this.basic && this.id === "finale" && !this.free && this.passed;
  }
  get completed() {
    return trainingLessons.filter((goals, i) => goals.every((goal) => this.progress[i].has(goal))).length;
  }
  get standingAfterCrouch() {
    return this.crouchedForDrill;
  }
  get strafeProgress() {
    return { ...this.strafed };
  }
  get underWire() {
    return this.wireStarted;
  }
  get nextStation() {
    return this.lesson + 1 < trainingStations.length ? this.lesson + 1 : null;
  }
  get nextGoal() {
    const completed = this.progress[this.lesson];
    const emplacementGoals = ["deployGun", "fireGun", "reloadGun", "packGun"] as const;
    if (this.free && this.lesson === 1 && this.loadout === "emplacement") {
      const next = emplacementGoals.find((goal) => !completed.has(goal));
      if (next) return next;
    }
    return this.goals.find((goal) => !completed.has(goal));
  }
  select(index: number, replay = false, viaRoute = false) {
    if (!Number.isInteger(index) || index < 0 || index >= trainingStations.length) throw Error("Unknown training station");
    // Jumping to another exercise leaves the timed course; retrying the current one keeps the clock running.
    if (!viaRoute && index !== this.lesson) this.trial = undefined;
    this.basic = undefined;
    this.lesson = index;
    if (replay) this.progress[index].clear();
  }
  /** Clears every exercise and starts the guided course, and its time trial, from the first station. */
  restartCourse() {
    this.basic = undefined;
    for (const done of this.progress) done.clear();
    this.free = false;
    this.lesson = 0;
    this.trial = undefined;
    this.trialResult = undefined;
  }
  /** Opens Basic training, from its first step, at the next deployment. */
  startBasic() {
    this.basic = new BasicTraining();
    this.free = false;
    this.lesson = 0;
    this.trial = undefined;
  }
  set practice(free: boolean) {
    this.basic = undefined;
    this.free = free;
    if (free) this.trial = undefined;
  }
  private resetDrill() {
    this.walked = this.sprintTicks = 0;
    this.strafed = { left: 0, right: 0, back: 0 };
    this.crouchedForDrill = this.reloadingRifle = this.wireStarted = false;
    this.views.clear();
  }
  private issuedKit(goal = this.nextGoal) {
    // Free practice keeps the Armory pick at every station, the mortar pit too.
    if (this.free || this.combat) return { loadout: this.loadout, faction: this.faction };
    if (this.id === "artillery")
      return { loadout: "mortar" as Loadout, faction: this.faction === "trainingBlue" ? ("british" as const) : this.faction };
    return {
      loadout: goal ? (drillKits[goal] ?? "rifleman") : "rifleman",
      faction: this.faction === "trainingBlue" ? ("british" as const) : this.faction,
    };
  }
  /** The weapon a bench drill lays out, built as that kit would carry it. */
  benchWeapon(goal: BenchGoal): WeaponState {
    const drill = benchDrills[goal],
      faction: FactionId = ("faction" in drill ? drill.faction : undefined) ?? (this.faction === "trainingBlue" ? "british" : this.faction);
    const dummy = { faction } as Soldier;
    equipLoadout(dummy, drill.loadout, faction === "trainingBlue" ? "trainer" : "service");
    return { ...dummy.inventory!.primary };
  }
  private benchDrops = new Map<BenchGoal, number>();
  /** Keeps every unfinished bench drill's weapon on its bench (again after a death or a swap). */
  private stockBenches(g: Game) {
    if (this.free || this.lesson !== 1) return;
    const p = g.players[0];
    for (const goal of Object.keys(benchDrills) as BenchGoal[]) {
      if (this.progress[1].has(goal)) continue;
      const weapon = this.benchWeapon(goal),
        id = this.benchDrops.get(goal);
      const onBench = g.weaponDrops.list.some((d) => d.id === id);
      if (
        onBench ||
        (p.hp > 0 && p.weaponId === weapon.id && p.equippedSlot !== "sidearm") ||
        (p.hp > 0 && p.inventory?.primary.id === weapon.id)
      )
        continue;
      const { bench } = benchDrills[goal];
      this.benchDrops.set(
        goal,
        layWeapon(g, weapon, { x: bench.x, y: benchTop, z: bench.z }, Math.PI / 2, { team: p.team, faction: p.faction }).id,
      );
    }
  }
  private equip(p: Soldier) {
    const { loadout, faction } = this.issuedKit();
    p.faction = faction;
    equipLoadout(p, loadout, faction === "trainingBlue" ? "trainer" : "service");
  }
  artilleryTarget() {
    if (this.basic) return undefined;
    if (this.free) return this.station.target;
    if (this.route) return undefined;
    if ((this.id === "gas" && this.nextGoal === "gasCall") || (this.id === "finale" && this.nextGoal === "prepareAssault"))
      return this.station.target;
    const goal = this.nextGoal;
    if (this.id === "destruction" && (goal === "breach" || goal === "tree" || goal === "crater")) return demolitionMarks[goal];
    return undefined;
  }
  gasCloud(g: Game) {
    return g.gas.clouds.find((cloud) => cloud.id === this.gasDrill?.id);
  }
  private place(g: Game, p: Soldier, at: Vec, yaw = 0) {
    let safe = { x: at.x, z: at.z };
    search: for (const dx of [0, -1.5, 1.5, -3, 3])
      for (const dz of [0, -1.5, 1.5, -3, 3]) {
        if (!blocked(at.x + dx, at.z + dz, 0.6, g.map)) {
          safe = { x: at.x + dx, z: at.z + dz };
          break search;
        }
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
      reloadAt: 0,
      throwAction: null,
      throwUntil: 0,
      protectedUntil: g.tick + 60,
      command: idle(),
    });
  }
  begin(g: Game, arrival?: TrainingArrival) {
    if (this.basic) {
      this.startBasic();
      this.basic.begin(g);
      return;
    }
    this.active.clear();
    this.shots.clear();
    this.previous = undefined;
    this.gasDrill = undefined;
    this.enteredCaptureZone = false;
    this.assaultMission = undefined;
    this.route = undefined;
    this.resetDrill();
    const s = this.station,
      p = g.players[0];
    if (!this.free && this.lesson === 0 && !this.trial && this.progress.every((done) => !done.size)) {
      this.trial = { ticks: 0, started: false, splits: [] };
      this.trialResult = undefined;
    }
    if ((this.id === "gas" || this.id === "tank") && !this.passed) {
      this.progress[this.lesson].clear();
    }
    this.equip(p);
    this.place(g, p, arrival ?? s, arrival?.yaw ?? trainingYaw(s));
    this.benchDrops.clear();
    this.stockBenches(g);
    p.pitch = arrival?.pitch ?? 0;
    const combat = this.combat;
    const forward = trainingForwardZ(s);
    const kitAt = { x: s.x + 6, z: s.z + forward * 4 };
    for (const q of g.players.slice(1)) {
      q.hp = 0;
      q.respawnAt = Infinity;
      delete q.unarmed;
      delete q.strawDummy;
    }
    if (this.id === "movement") {
      const instructor = g.players[3];
      instructor.hp = soldierHealth;
      this.place(g, instructor, trainingInstructor, Math.atan2(s.x - trainingInstructor.x, trainingInstructor.z - s.z));
      instructor.faction = "british";
      instructor.unarmed = true;
      equipLoadout(instructor, "rifleman", "service");
      instructor.protectedUntil = Infinity;
    }
    if (this.id === "tank") deployTank(g, "blue", trainingTank.spawn, 0);
    for (let n = 0; n < (combat || this.id === "weapons" || this.id === "grenades" || this.id === "bayonet" ? 3 : 0); n++) {
      const q = g.players[4 + n];
      const at =
        this.lesson === 3
          ? [...bayonetLane.thrust, bayonetLane.charge][n]
          : { x: s.target.x + (n - 1) * 5, z: this.lesson === 1 && n === 2 ? s.z - 40 : s.target.z - (n === 1 ? forward * 4 : 0) };
      q.hp = soldierHealth;
      this.place(g, q, at, trainingYaw(s) + Math.PI);
      q.protectedUntil = 0;
      this.active.set(q.id, at);
      if (this.id === "bayonet") {
        q.strawDummy = true;
        q.hp = strawDummyHp;
      }
    }
    if (this.lesson === 1) {
      const q = g.players[7],
        at = { x: kitAt.x, z: kitAt.z - 6 };
      q.hp = soldierHealth;
      this.place(g, q, at, trainingYaw(s) + Math.PI);
      q.protectedUntil = 0;
      this.active.set(q.id, at);
    }
    if (combat)
      for (const [i, dx] of [
        [1, -4],
        [2, 4],
      ]) {
        const q = g.players[i];
        q.hp = soldierHealth;
        const at = { x: s.x + dx, z: s.z - 2 };
        this.place(g, q, at);
        this.active.set(q.id, at);
      }
    Object.assign(g.sectors[0], { x: s.target.x, z: s.target.z, owner: null, control: 0, contested: false });
    // Safe targets never participate in capture; only the two combat exercises do.
    if (!combat) Object.assign(g.sectors[0], { x: 40, z: -85 });
    const kit = g.flames.kits[0];
    Object.assign(kit, { home: kitAt, at: kitAt, fuel: flameRules.fuel, carrier: null, readyAt: 0, droppedAt: null });
    for (const other of g.flames.kits.slice(1)) {
      other.at = null;
      other.readyAt = Infinity;
    }
    // The guns stay silent while the mortar drill runs: this one is the tube's.
    g.artillery.readyAt.blue = this.mortarOnly ? Number.MAX_SAFE_INTEGER : 0;
    g.artillery.readyAt.red = Number.MAX_SAFE_INTEGER;
    g.commandOverride = (game, soldier) => this.command(game, soldier);
  }
  command(g: Game, p: Soldier): Command {
    if (!this.active.has(p.id)) return { ...idle(), yaw: p.yaw };
    if (this.combat) {
      const holdAssault = this.id === "finale" && !this.free && !this.progress[this.lesson].has("advanceAssault");
      return this.route || holdAssault ? { ...idle(), yaw: p.yaw } : botCommand(g, p);
    }
    const moving = this.lesson === 1 && p.id === 6;
    const home = this.active.get(p.id)!;
    return {
      ...idle(),
      yaw: trainingYaw(this.station) + Math.PI,
      ...(moving ? { x: Math.cos(g.tick / 100) * 0.65, z: (home.z - p.z) * 0.4 } : {}),
    };
  }
  resupply(g: Game) {
    const p = g.players[0],
      profile = weaponProfile(p);
    if (p.hp <= 0) return false;
    if (p.inventory)
      for (const state of [p.inventory.primary, p.inventory.sidearm, p.flamePrimary]) {
        if (!state) continue;
        const ammo = weaponProfile({ weapon: state.kind, weaponId: state.id });
        state.ammo = ammo.magazine;
        state.reserve = ammo.reserve;
      }
    p.hp = soldierHealth;
    p.recentDamage = [];
    p.ammo = profile.magazine;
    p.reserve = profile.reserve;
    p.grenades = 3;
    p.smokes = smokeRules.perSpawn;
    p.reloadAt = 0;
    if (!this.mortarOnly) g.artillery.readyAt.blue = g.tick;
    resupplyEmplacement(g, p);
    const kit = g.flames.kits[0];
    if (kit.carrier === p.id) kit.fuel = flameRules.fuel;
    else if (kit.carrier === null && kit.fuel === 0) {
      Object.assign(kit, { at: { ...kit.home }, fuel: flameRules.fuel, readyAt: 0, droppedAt: null });
    }
    return true;
  }
  interaction(g: Game): number | null {
    const p = g.players[0];
    if (p.hp <= 0) return null;
    if (!this.free) return null;
    for (const [i, s] of trainingStations.entries()) if (i !== this.lesson && dist(p, { x: s.x - 7, z: s.z }) < 5) return i;
    return null;
  }
  advanceRoute(g: Game): number | null {
    if (this.basic) return null;
    const next = this.nextStation,
      p = g.players[0];
    if (this.free || !this.passed || next === null || p.hp <= 0) return null;
    if (!this.route) {
      const road = trainingRoutes[this.lesson];
      const inTrench = this.id === "movement" && p.y < -0.25 && dist(p, movementMarks.trench) < 7;
      this.route = { points: inTrench ? [...trainingTrenchExit, ...road] : road, index: 0 };
    }
    if (p.hop || p.fall || p.mantle || p.mountedGun !== undefined || p.tank !== undefined) return null;
    if (dist(p, trainingStations[next]) <= 1.8) return next;
    const point = this.routePoint;
    if (point && dist(p, point.at) <= point.radius) this.route.index++;
    return null;
  }
  observe(g: Game, input: Command, events: readonly Event[] = g.events) {
    if (this.basic) {
      this.basic.observe(g, input, events);
      return;
    }
    const p = g.players[0],
      done = this.progress[this.lesson],
      goal = this.nextGoal;
    // Targets and terrain can change irreversibly within one explosion. Preserve
    // combined credit there while walking and weapon handling teach one input at a time.
    const ordered = !this.free && (this.lesson <= 4 || this.id === "tank");
    const credit = (action: TrainingGoal) => {
      if ((!ordered || action === goal) && this.goals.includes(action)) done.add(action);
    };
    this.splitAt = undefined;
    if (this.trial && !this.trial.started && p.hp > 0 && this.previous && dist(p, this.previous) > 0.02) this.trial.started = true;
    if (this.trial?.started && !this.free && !this.finalePassed) this.trial.ticks++;
    if (this.lesson === 0 && p.hp > 0) {
      const travelled = this.previous ? dist(p, this.previous) : 0;
      if (travelled < 1) {
        this.walked += travelled;
        if (input.sprint && travelled > 0.01 && !p.crouched && !input.aim) this.sprintTicks++;
        if (this.previous && travelled > 0.01 && (this.free || goal === "strafe")) {
          // Steps are judged against the way the trainee faces, not the keys pressed.
          const dx = p.x - this.previous.x,
            dz = p.z - this.previous.z;
          const side = dx * Math.cos(p.yaw) + dz * Math.sin(p.yaw),
            ahead = dx * Math.sin(p.yaw) - dz * Math.cos(p.yaw);
          if (Math.abs(side) > Math.abs(ahead)) this.strafed[side < 0 ? "left" : "right"] += Math.abs(side);
          else if (ahead < 0) this.strafed.back -= ahead;
        }
        if (Object.values(this.strafed).every((d) => d >= strafeDistance)) credit("strafe");
      }
      const underWire = Math.abs(p.x - trainingWire.x) < trainingWire.w / 2 && Math.abs(p.z - trainingWire.z) < trainingWire.d / 2;
      if (underWire && p.z > trainingWire.z + trainingWire.d / 2 - 1.5) this.wireStarted = true;
      if (this.wireStarted && !underWire) {
        if (p.z < trainingWire.z - trainingWire.d / 2 && Math.abs(p.x - trainingWire.x) < trainingWire.w / 2 + 0.6) credit("wire");
        if (p.z < trainingWire.z + trainingWire.d / 2) this.wireStarted = false;
      }
      if (this.free ? this.walked >= 8 : dist(p, movementMarks.walk) < 1.4) credit("walk");
      if (this.sprintTicks >= (this.free ? 20 : 12) && (this.free || dist(p, movementMarks.sprint) < 1.3)) credit("sprint");
      this.views.add(!!input.firstPerson);
      if (this.views.size === 2) credit("view");
    }
    this.previous = { x: p.x, z: p.z };
    for (const e of events) {
      if (e.type === "respawn" && this.active.has(e.actor)) {
        const q = g.players[e.actor];
        this.place(g, q, this.active.get(e.actor)!, trainingYaw(this.station) + (q.team === "red" ? Math.PI : 0));
        q.protectedUntil = 0;
      }
      if (e.type === "respawn" && e.actor === 0) {
        this.route = undefined;
        this.resetDrill();
        this.equip(p);
        this.place(g, p, this.station, trainingYaw(this.station));
      }
      if (e.type === "stance" && e.actor === 0) {
        if (this.free && e.crouched) credit("crouch");
        if (goal === "crouch") {
          if (e.crouched) this.crouchedForDrill = true;
          else if (this.crouchedForDrill) credit("crouch");
        }
      }
      if (
        e.type === "hop" &&
        e.actor === 0 &&
        e.phase === "land" &&
        (this.free || (Math.abs(e.at.x - movementMarks.hop.x) < 2 && e.at.z >= 58 && e.at.z <= 66))
      )
        credit("hop");
      if (
        e.type === "mantle" &&
        e.actor === 0 &&
        e.phase === "end" &&
        (this.free || (dist(e.from, movementMarks.mantle) < 2 && e.to.z < 56))
      )
        credit("mantle");
      if (e.type === "reload" && e.actor === 0) {
        if (this.free) credit("reload");
        else if (goal === "reload" && p.loadout === "rifleman" && p.weapon === "serviceRifle") this.reloadingRifle = true;
      }
      if (e.type === "emplacement" && e.actor === 0) {
        const tube = g.emplacements.get(0);
        if (e.phase === "deploy" && tube?.mortar && (this.free || dist(tube.at, mortarDrill.pit) < mortarDrill.pitRadius))
          credit("mortarSet");
        if (e.phase === "deploy") credit("deployGun");
        if (e.phase === "reload") credit("reloadGun");
        if (e.phase === "pack") credit("packGun");
      }
      if (e.type === "fire" && e.actor === 0) {
        if (this.lesson === 1) {
          const shot =
            e.weapon === "rifle"
              ? "semi"
              : e.weapon === "machineGun"
                ? p.mountedGun !== undefined
                  ? "fireGun"
                  : "machineGun"
                : e.weapon === "pistol"
                  ? "pistol"
                  : p.loadout === "marksman" && input.aim
                    ? "scope"
                    : "rifle";
          if (!ordered || shot === goal) this.shots.set(e.projectile, shot);
        }
        if (
          this.lesson === 0 &&
          input.aim &&
          !p.hop &&
          !p.fall &&
          p.y > -0.7 &&
          p.y < -0.3 &&
          Math.abs(p.x + 48) < 6 &&
          p.z > 45 &&
          p.z < 47.1 &&
          e.from.y > 0.2
        )
          credit("step");
      }
      if (e.type === "impact" && e.actor === 0) {
        if (e.hit && e.target !== null && g.players[e.target]?.team === "red") {
          const shot = this.shots.get(e.projectile);
          if (shot) credit(shot);
        }
        this.shots.delete(e.projectile);
      }
      if (e.type === "damage" && e.kind === "flame" && e.source === 0 && g.players[e.actor]?.team === "red") credit("flame");
      if (e.type === "grenadeExplosion" && e.actor === 0 && dist(e.at, this.station.target) < 9) credit("grenade");
      if (e.type === "smokeBloom" && e.actor === 0) {
        credit("smoke");
        if (dist(e.at, trainingFinale.approach) < 9) credit("prepareAssault");
      }
      if (e.type === "melee" && e.actor === 0 && e.phase === "strike" && e.damage && e.target !== null && e.kind !== "butt")
        credit(e.kind === "charge" ? "charge" : "thrust");
      if (
        e.type === "artilleryCall" &&
        e.actor === 0 &&
        artillerySector(g.map, e.target).name === artillerySector(g.map, this.station.target).name
      ) {
        if (this.id === "finale") this.assaultMission = e.mission;
      }
      if (e.type === "artilleryImpact" && e.actor === 0) {
        if (this.assaultMission !== undefined && e.mission === this.assaultMission) credit("prepareAssault");
      }
      if (e.type === "mortar" && e.actor === 0 && e.phase === "impact") {
        credit("mortarFire");
        // A first bomb on target counts as both the ranging round and the hit.
        if (dist(e.at, this.station.target) < mortarDrill.hitRadius && (this.free || done.has("mortarFire"))) done.add("mortarHit");
      }
      if (e.type === "tank" && e.actor === 0) {
        if (e.phase === "board") credit("tankBoard");
        if (e.phase === "exit") credit("tankExit");
      }
      if (e.type === "grenadeExplosion" && e.actor === 0 && e.grenade < 0 && dist(e.at, this.station.target) < 5) credit("tankFire");
      if (e.type === "gasStrike" && e.actor === 0 && this.id === "gas") {
        if (e.phase === "call" && !done.has("gasCall") && dist(e.at, this.station.target) < 8) {
          this.gasDrill = { id: e.cloud, calledAt: g.tick };
          credit("gasCall");
        }
        if (e.phase === "land" && e.cloud === this.gasDrill?.id) credit("gasLand");
        if (e.phase === "end" && e.cloud === this.gasDrill?.id && !done.has("gasExposure")) {
          done.clear();
          this.gasDrill = undefined;
        }
      }
      if (
        e.type === "damage" &&
        e.actor === 0 &&
        e.kind === "gas" &&
        this.id === "gas" &&
        this.gasDrill &&
        done.has("gasLand") &&
        masked(p, g.tick) &&
        cloudExposure(g, p)?.cloud.id === this.gasDrill.id
      )
        credit("gasExposure");
      if (e.type === "destruction" && e.actor === 0) {
        if (e.change.objects.some((o) => o.stage === 2 && o.id.startsWith("village-demolition-house-"))) credit("breach");
        if (e.change.objects.some((o) => o.stage === 2 && o.id === "training-demo-tree")) credit("tree");
        if (e.change.crater) credit("crater");
      }
      if (
        (e.type === "suppression" && e.source === 0 && g.players[e.actor]?.team === "red") ||
        (e.type === "reactionCover" && g.players[e.actor]?.team === "red")
      )
        credit("reaction");
    }
    if (
      goal === "reload" &&
      p.hp > 0 &&
      this.reloadingRifle &&
      !p.reloadAt &&
      p.weapon === "serviceRifle" &&
      p.ammo === weaponProfile(p).magazine
    )
      credit("reload");
    if (p.kills >= 2) credit("defeat");
    if (this.id === "gas" && p.hp > 0 && this.gasDrill && (p.gasMask?.since ?? -1) >= this.gasDrill.calledAt && masked(p, g.tick))
      credit("gasMask");
    if (this.id === "gas" && done.has("gasExposure") && goal === "firstAid" && p.hp > 0 && input.interact && dist(p, trainingAid) < 1.8) {
      p.hp = soldierHealth;
      p.recentDamage = [];
      credit("firstAid");
    }
    if (this.id === "tank") {
      const tank = crewTank(g, p);
      if (tank && dist(tank, trainingTank.steeringGate) < 3) credit("tankSteer");
      if (tank && dist(tank, trainingTank.firingBay) < 3) credit("tankDrive");
      if (tank && goal === "tankFire" && !tank.cannon.ammo) tank.cannon.ammo = tankRules.cannonAmmo;
      if (goal === "tankBoard" && tank) credit("tankBoard");
    }
    if (this.id === "finale") {
      if (done.has("prepareAssault") && p.hp > 0 && !p.hop && !p.fall && !p.mantle && dist(p, trainingFinale.approach) < 2.4)
        credit("advanceAssault");
      if (this.free) {
        credit("prepareAssault");
        credit("advanceAssault");
      }
      if (
        (this.free || done.has("advanceAssault")) &&
        [...this.active.keys()].every((id) => g.players[id].team !== "red" || g.players[id].hp <= 0)
      )
        credit("clear");
      const flag = g.sectors[0];
      if (!this.enteredCaptureZone && flagOccupant(g, p, flag)) this.enteredCaptureZone = true;
      if (done.has("clear") && this.enteredCaptureZone && flag.owner === p.team) credit("capture");
    }
    if (this.trial && !this.free && this.passed && this.trial.splits.length === this.lesson) {
      this.trial.splits.push(this.trial.ticks);
      this.splitAt = this.lesson;
    }
    if (this.finalePassed && this.trial) {
      this.trialResult = { ticks: this.trial.ticks, splits: [...this.trial.splits] };
      this.trial = undefined;
    }
    if (this.lesson === 1 && !this.free && p.hp > 0) {
      // The flame kit fills both hands; put it down before the next bench weapon.
      if (this.nextGoal === "semi" && p.flameKit !== undefined) dropFlame(g, p);
      this.stockBenches(g);
    }
    if (goal !== this.nextGoal && !this.free) {
      this.resetDrill();
      if (
        p.hp > 0 &&
        this.lesson === 1 &&
        this.nextGoal &&
        (this.issuedKit(goal).loadout !== this.issuedKit().loadout || this.issuedKit(goal).faction !== this.issuedKit().faction)
      ) {
        dropFlame(g, p);
        this.equip(p);
      }
    }
    if (!this.free && p.hp > 0 && !this.passed) {
      if (
        this.id === "finale" &&
        !done.has("prepareAssault") &&
        !p.smokes &&
        !p.throwAction &&
        !g.grenades.some((q) => q.actor === 0 && q.kind === "smoke")
      )
        p.smokes = smokeRules.perSpawn;
      // Refill exhausted drill supplies after their last throw or barrage has resolved.
      if (this.lesson === 2 && !p.throwAction && !g.grenades.some((q) => q.actor === 0)) {
        if (this.nextGoal === "grenade" && !p.grenades) p.grenades = 3;
        if (this.nextGoal === "smoke" && !p.smokes) p.smokes = smokeRules.perSpawn;
      }
      // A fresh load of bombs once the last one has landed.
      const tube = g.emplacements.get(0);
      if (this.id === "artillery" && tube?.mortar && !tube.ammo && !g.mortars.bombs.some((b) => b.owner === 0)) resupplyEmplacement(g, p);
      if (
        (this.id === "destruction" ||
          (this.id === "gas" && !done.has("gasCall")) ||
          (this.id === "finale" && !done.has("prepareAssault"))) &&
        !g.artillery.missions.some((m) => m.team === "blue") &&
        !g.gas.clouds.length
      )
        g.artillery.readyAt.blue = g.tick;
      if (this.nextGoal === "flame") {
        const kit = g.flames.kits[0];
        if (kit.carrier === null && !kit.at) kit.readyAt = g.tick;
      }
    }
    // Straw sacks take every blow and hang where they were.
    for (const q of g.players)
      if (q.strawDummy && this.active.has(q.id)) {
        const home = this.active.get(q.id)!;
        Object.assign(q, { x: home.x, z: home.z, vx: 0, vz: 0, hp: strawDummyHp, staggerUntil: 0, lastHit: null });
        q.downed = undefined;
      }
    for (const q of g.players.slice(1))
      if (this.active.has(q.id) && q.hp <= 0) {
        // Targets reset; the final defenders stay defeated so capture is achievable.
        q.respawnAt = this.id === "finale" && q.team === "red" ? Infinity : Math.min(q.respawnAt, g.tick + 75);
      }
    if (p.hp <= 0) p.respawnAt = Math.min(p.respawnAt, g.tick + 45);
  }
  get id(): TrainingStationId {
    return this.station.id;
  }
  private get mortarOnly() {
    return this.id === "artillery" && !this.free;
  }
}
