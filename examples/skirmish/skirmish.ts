// A tiny modern skirmish built only from Bellum Magnum's reusable layers:
// the engine (route graphs, collider, tick), the bot AI library (shared
// picture, commander, sections, morale, senses, aim drift, unsticking) and
// the netcode (rewind for shooter-favoured hits, delta snapshots). Two teams
// of eight carbine riflemen fight over three objectives in a container yard.
//
// It imports nothing from the game itself (CI's "examples-use-layers-only"
// rule), so it is the test that the layers really carry over to another
// setting. It is headless; a real game would add rendering, input and a
// server on top.
import { aimWander } from "../../src/ai/aim";
import { commandHive } from "../../src/ai/commander";
import { advancePicture, createPicture, observePicture, reportSighting, type Picture } from "../../src/ai/picture";
import { moraleBotCommand, observeMorale } from "../../src/ai/morale";
import { BotScheduler } from "../../src/ai/scheduler";
import { flankPoint } from "../../src/ai/section";
import { type Awareness, angleDelta, freshAwareness, trackTarget } from "../../src/ai/senses";
import { respectTarget } from "../../src/ai/engage";
import { unstickStep } from "../../src/ai/unstick";
import {
  type AiCommand,
  type AiEvent,
  type AiHooks,
  type AiObjective,
  type AiSettings,
  type AiSoldier,
  type AiSquad,
  type AiWorld,
  idleCommand,
  type Side,
} from "../../src/ai/world";
import { pathfind, routesJoin } from "../../src/engine/nav/route-graph";
import { ticksPerSecond } from "../../src/engine/tick";
import { dist, raySphere, type Vec } from "../../src/engine/vec";
import { RewindHistory, type RewindPose } from "../../src/net/rewind";
import { blocked, collider, navWorld, walk, yard } from "./world";

export const carbine = { damage: 34, roundsPerSecond: 6, reach: 90, spread: 0.035 };
const runSpeed = 4.5 / ticksPerSecond;
const respawnTicks = 4 * ticksPerSecond;
// Every shot is judged as a remote player 100 ms behind would see it.
const lagTicks = 3;

export interface Trooper extends AiSoldier {
  name: string;
  path: Vec[];
  nextThink: number;
  nextShot: number;
  diedAt: number;
  awareness: Awareness;
  kills: number;
}
type Pose = RewindPose & { y: number };

export class Skirmish implements AiWorld {
  tick = 0;
  readonly bots = true;
  readonly players: Trooper[] = [];
  readonly sectors: AiObjective[] = [-36, 0, 36].map((x) => ({ x, z: x / 6, owner: null, contested: false, control: 0 }));
  readonly map = { spawn: { blue: { x: -54, z: 0 }, red: { x: 54, z: 0 } } as Record<Side, Vec>, width: yard.width, depth: yard.depth };
  readonly squads: AiSquad[] = [];
  readonly tactics = { squadOf: {} as Record<number, number> };
  readonly artillery = { readyAt: { blue: Infinity, red: Infinity }, missions: [] };
  readonly scheduler = new BotScheduler();
  picture?: Picture;
  events: AiEvent[] = [];
  private pending: AiEvent[] = [];
  readonly history = new RewindHistory<Pose>();
  readonly captures: { tick: number; flag: number; side: Side }[] = [];
  readonly ai: AiHooks;

  constructor(perSide = 8) {
    for (const team of ["blue", "red"] as const)
      for (let k = 0; k < perSide; k++) {
        const id = this.players.length,
          squad = Math.floor(id / 4);
        this.players.push({
          id,
          team,
          name: `${team}-${k + 1}`,
          ...this.spawnPoint(team, k),
          y: 0,
          yaw: team === "blue" ? Math.PI / 2 : -Math.PI / 2,
          hp: 100,
          suppression: 0,
          objective: 1,
          target: -1,
          spottedAt: -1,
          mode: "Deploying",
          reloadAt: 0,
          nextGrenade: Infinity,
          command: { aim: false },
          path: [],
          nextThink: id % 10,
          nextShot: 0,
          diedAt: -1,
          awareness: freshAwareness(),
          kills: 0,
        });
        if (k % 4 === 0) this.squads.push({ id: squad, team, members: [], objective: 1, reserve: false, assault: null });
        this.squads[squad].members.push(id);
        this.tactics.squadOf[id] = squad;
      }
    this.ai = {
      blocked: (x, z, r) => blocked(x, z, r),
      walkable: (a, b) => walk(a, b),
      route: (a, b) => pathfind(a, b, navWorld),
      reaches: (a, goals) => routesJoin(a, goals, navWorld),
      objectives: () => this.sectors,
      objectiveOpen: () => true,
      onObjective: (p, o) => dist(p, o) < 6,
      heavyWeapon: () => false,
      spokenFor: () => false,
      hasNerves: () => true,
      smokeReady: () => false,
      rethinkSoon: (p) => {
        (p as Trooper).nextThink = Math.min((p as Trooper).nextThink, this.tick + 1 + (p.id % 5));
      },
      mayCallGuns: () => false,
      fireMissionRefused: () => "no fire support in this example",
      fireMissionDanger: 30,
      inSight: () => true,
      strongpoint: () => false,
      cover: () => 0,
    };
    this.picture = createPicture(this);
  }

  settingsOf(): AiSettings {
    return { nerve: 1, pictureMemoryTicks: 20 * ticksPerSecond, linkDelayTicks: ticksPerSecond };
  }
  emit(e: AiEvent) {
    this.pending.push(e);
  }

  private spawnPoint(team: Side, k: number): Vec {
    const s = this.map.spawn[team];
    return { x: s.x, z: s.z + (k - 3.5) * 3 };
  }

  step() {
    this.tick++;
    this.events = this.pending;
    this.pending = [];
    observePicture(this, this.events);
    observeMorale(this, this.events);
    advancePicture(this);
    if (this.tick % ticksPerSecond === 1)
      for (const team of ["blue", "red"] as const)
        commandHive(
          this,
          team,
          this.squads.filter((s) => s.team === team),
        );
    for (const s of this.squads) for (const id of s.members) this.players[id].objective = s.objective;
    for (const p of this.players) {
      if (p.hp <= 0) {
        if (this.tick - p.diedAt >= respawnTicks) this.respawn(p);
        continue;
      }
      const c = moraleBotCommand(this, p, () => this.decide(p));
      this.move(p, c);
      if (c.fire) this.fire(p);
    }
    this.capture();
    this.history.keep(
      this.tick,
      this.players.map((p) => ({ x: p.x, y: 1.3, z: p.z, alive: p.hp > 0 })),
    );
  }

  private respawn(p: Trooper) {
    Object.assign(p, this.spawnPoint(p.team, p.id % 8), { hp: 100, target: -1, path: [], awareness: freshAwareness(), mode: "Deploying" });
  }

  // Who this trooper can see: in front of him (or close), in reach, with a clear line.
  private sees(p: Trooper, q: Trooper) {
    const d = dist(p, q);
    if (q.hp <= 0 || d > carbine.reach) return false;
    if (d > 10 && Math.abs(angleDelta(p.yaw, Math.atan2(q.x - p.x, p.z - q.z))) > 1.4) return false;
    return collider.ray({ x: p.x, y: 1.6, z: p.z }, { x: q.x, y: 1.3, z: q.z }) >= 1;
  }

  private decide(p: Trooper): AiCommand {
    const c = idleCommand();
    let target = p.target >= 0 ? this.players[p.target] : undefined;
    if (!target || !this.sees(p, target)) {
      target = this.players.filter((q) => q.team !== p.team && this.sees(p, q)).sort((a, b) => dist(p, a) - dist(p, b))[0];
      p.target = target?.id ?? -1;
      if (target) p.spottedAt = this.tick;
    }
    // Where his squad is sent (or a flank point on the way).
    const squad = this.squads[this.tactics.squadOf[p.id]];
    const goal = flankPoint(this, p, squad) ?? this.sectors[p.objective];
    if (this.tick >= p.nextThink || !p.path.length) {
      p.path = dist(p, goal) > 4 ? pathfind(p, goal, navWorld) : [];
      p.nextThink = this.tick + ticksPerSecond + (p.id % 7);
    }
    while (p.path.length && dist(p, p.path[0]) < 0.8) p.path.shift();
    const next = p.path[0];
    if (next) {
      const d = Math.max(0.01, dist(p, next));
      c.x = (next.x - p.x) / d;
      c.z = (next.z - p.z) / d;
    }
    p.mode = next ? "Moving" : "Holding";
    if (target) {
      trackTarget(p.awareness, this.tick, target.x, 1.3, target.z);
      reportSighting(this, p, target);
      respectTarget(p, target, c);
      c.yaw = Math.atan2(target.x - p.x, p.z - target.z);
      c.aim = true;
      c.fire = this.tick - p.spottedAt > 8 && this.tick >= p.nextShot;
      p.mode = "Fighting";
    } else if (next) c.yaw = Math.atan2(c.x, -c.z);
    else c.yaw = p.yaw;
    const stuck = unstickStep(p, {
      tick: this.tick,
      pressing: Math.hypot(c.x, c.z) >= 0.5,
      watched: p.path.length > 0 && !target,
      wanders: false,
      routeless: false,
      toward: () => next ?? goal,
      steps: (x, z) => dist(collider.move(p, { x: x * 0.3, z: z * 0.3 }), p) >= 0.2,
    });
    if (stuck) {
      c.x = stuck.x;
      c.z = stuck.z;
      if (!stuck.carry) p.path = [];
    }
    return c;
  }

  private move(p: Trooper, c: AiCommand) {
    const len = Math.hypot(c.x, c.z);
    if (len > 0.01) {
      const at = collider.move(p, { x: (c.x / len) * runSpeed, z: (c.z / len) * runSpeed });
      p.x = at.x;
      p.z = at.z;
    }
    p.yaw = c.yaw;
    p.command.aim = c.aim;
    p.suppression = Math.max(0, p.suppression - 0.01);
  }

  // A hitscan carbine round, judged against the bodies as a page 100 ms behind drew them.
  private fire(p: Trooper) {
    const target = this.players[p.target];
    p.nextShot = this.tick + Math.round(ticksPerSecond / carbine.roundsPerSecond);
    const past = this.history.seenBy(0, this.tick - lagTicks) ?? this.history.at(this.tick - 1);
    const seen = past?.[target.id];
    if (!seen?.alive) return;
    const wander = aimWander(p.id, this.tick);
    const spread = carbine.spread * (1 + p.suppression);
    const aim = Math.atan2(seen.x - p.x, seen.z - p.z) + wander.yaw * spread;
    const from = { x: p.x, y: 1.6, z: p.z },
      to = {
        x: p.x + Math.sin(aim) * carbine.reach,
        y: 1.6 + wander.pitch * spread * carbine.reach,
        z: p.z + Math.cos(aim) * carbine.reach,
      };
    const wall = collider.ray(from, to);
    const hit = raySphere(from, to, { x: seen.x, y: seen.y, z: seen.z }, 0.45);
    // A near miss still rattles him.
    if (dist(target, { x: from.x + (to.x - from.x) * hit, z: from.z + (to.z - from.z) * hit }) < 3)
      target.suppression = Math.min(1, target.suppression + 0.08);
    if (hit >= 1 || hit > wall) return;
    target.hp -= carbine.damage;
    this.emit({ type: "damage", actor: target.id, source: p.id, amount: carbine.damage, from: { x: p.x, z: p.z } });
    if (target.hp <= 0) {
      target.diedAt = this.tick;
      p.kills++;
      this.emit({ type: "kill", actor: target.id, killer: p.id });
    }
  }

  private capture() {
    this.sectors.forEach((s, flag) => {
      const near = (team: Side) => this.players.filter((p) => p.team === team && p.hp > 0 && dist(p, s) < 6).length;
      const blue = near("blue"),
        red = near("red");
      s.contested = blue > 0 && red > 0;
      if (s.contested || blue === red) return;
      s.control = Math.max(-1, Math.min(1, s.control + (blue > red ? 1 : -1) / (8 * ticksPerSecond)));
      const owner: Side | null =
        s.control >= 1
          ? "blue"
          : s.control <= -1
            ? "red"
            : s.owner && Math.sign(s.control) === (s.owner === "blue" ? 1 : -1)
              ? s.owner
              : null;
      if (owner !== s.owner) {
        s.owner = owner;
        if (owner) this.captures.push({ tick: this.tick, flag, side: owner });
      }
    });
  }

  /** What a client needs to draw the match: soldiers and objectives. */
  snapshot() {
    return {
      soldiers: this.players.map((p) => ({ id: p.id, x: p.x, z: p.z, yaw: p.yaw, hp: p.hp, mode: p.mode })),
      flags: this.sectors.map((s) => ({ owner: s.owner, control: s.control, contested: s.contested })),
    };
  }
}
