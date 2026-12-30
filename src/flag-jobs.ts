// A job at a flag, in place of standing in its ring: on Spring Offensive's
// south lane Germany clears the road, brings up its tank and blows up the
// railway gun. The job done, the flag falls. Whoever holds it may still win
// it back in the ring as at any other flag, and a flag whose job drags on
// falls to men in its ring as well, so that no attack stands still for it.
//
// Bots do all three and stop them too (src/bot-flag-jobs.ts); what a player
// reads of it is src/flag-jobs-view.ts.
//
// Cody played the south lane's and gave it to everybody, solo and online
// (2026-12-30). A German co-op squad's own raid on the railway gun went with
// it (src/squad-job.ts).
import type { Command } from "./command";
import { scriptedHp, setCoverDamage, type DestructionChange } from "./destruction";
import {
  atBomb,
  blockGap,
  blockShut,
  flagJobRules,
  flagWork,
  isKind,
  jobPlan,
  jobTank,
  onFootBy,
  openJobs,
  type FlagJob,
  type FlagJobEvent,
  type FlagJobsState,
  type FlagWork,
  type RoadBlock,
} from "./flag-job-state";
import type { V3, Vec } from "./engine/vec";
import { dist, groundHeight, type Box, type MapDefinition } from "./map";
import { mapTraits } from "./map-traits";
import { laneOpen } from "./offensive-lanes";
import { gunChargeProfile, ordersRules } from "./orders";
import { isSapper } from "./sapper";
import { mendHull } from "./tanks";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { earnValour } from "./valour";

export const takesFlagJobs = (map: MapDefinition) => !!map.offensive?.lanes && !map.mission && !map.hold && !!mapTraits(map).flagJobs;

const thirds = 3;
const pieceId = (block: RoadBlock, n: number) => `flagjob-${block.id}-${n}`;
function piecesOf(map: MapDefinition, block: RoadBlock): Box[] {
  const w = block.width / thirds;
  return Array.from({ length: thirds }, (_, n) => {
    const z = block.z + (n - 1) * w,
      // Sunk a little, so that a shell hole beside it shows no gap under it.
      baseY = groundHeight(block.x, z, map) - 0.35;
    return {
      id: pieceId(block, n),
      x: block.x,
      z,
      w: block.depth,
      d: w,
      baseY,
      // A carter's wagon between two walls of bags. All stand too high for a tank to climb.
      ...(n === 1 ? { kind: "wood", farmProp: "cart", h: 2.1 } : { kind: "sandbag", h: 2.1 }),
      maxHp: scriptedHp,
    } as Box;
  });
}

/** The same battlefield with its jobs; one that has none as it is. */
export function withFlagJobs(map: MapDefinition): MapDefinition {
  if (!takesFlagJobs(map)) return map;
  const plan = mapTraits(map).flagJobs!(map);
  return {
    ...map,
    flagJobs: plan,
    sectors: map.sectors.map((s) => ({ ...s, ...plan.flags?.[s.id] })),
    boxes: [...map.boxes, ...plan.jobs.flatMap((j) => (j.kind === "road" ? j.blocks.flatMap((b) => piecesOf(map, b)) : []))],
  };
}

export function createFlagJobs(g: Pick<Game, "map" | "sectors" | "offensive">): FlagJobsState | undefined {
  const plan = g.map.flagJobs;
  if (!plan || !g.offensive?.lanes) return undefined;
  return {
    blown: [],
    jobs: plan.jobs.map((j) => ({
      flag: g.sectors.findIndex((s) => s.id === j.flag),
      kind: j.kind,
      by: [],
      ...(j.kind === "road" ? { blocks: j.blocks.map(() => ({ work: 0, tick: -1, hands: 0 })) } : {}),
    })),
  };
}

const tell = (g: Game, j: FlagJob, phase: FlagJobEvent["phase"], actor: number, at?: V3) =>
  g.emit({
    type: "flagJob",
    phase,
    kind: j.kind,
    flag: g.sectors[j.flag].id,
    actor,
    team: actor < 0 ? g.offensive!.attacker : g.players[actor].team,
    ...(at ? { at } : {}),
  });
function begin(g: Game, j: FlagJob, actor: number) {
  if (!j.by.includes(actor)) j.by.push(actor);
  if (j.begun) return;
  j.begun = true;
  tell(g, j, "begun", actor);
}

/** A man holding Interact at a job. Whether that is what he is busy with. */
export function workFlagJob(g: Game, p: Soldier, c: Command): boolean {
  if (!g.flagJobs) return false;
  const at = c.interact ? flagWork(g, p) : undefined,
    busy = at && (at.work === "clear" ? clearRoad(g, p, at.job, at.block!) : workBomb(g, p, at.job, at.work));
  if (!busy) {
    // Where nothing else of the kind is there to say that he has stopped (src/moments.ts, src/barricades.ts).
    if (!g.moment && !g.barricades) p.bagging = undefined;
    return false;
  }
  c.x = c.z = 0;
  c.fire = c.aim = c.sprint = c.grenade = false;
  p.protectedUntil = 0;
  p.bagging = (p.bagging ?? 0) + 1;
  return true;
}
function clearRoad(g: Game, p: Soldier, j: FlagJob, n: number): boolean {
  const b = j.blocks![n];
  if (b.tick !== g.tick) Object.assign(b, { tick: g.tick, hands: 0 });
  if (b.hands >= flagJobRules.hands) return false;
  b.hands++;
  begin(g, j, p.id);
  wear(g, j, n, isSapper(p) ? flagJobRules.engineer : 1, p.id);
  return true;
}
/** Work done on a barricade: it goes a third at a time. */
function wear(g: Game, j: FlagJob, n: number, ticks: number, actor: number) {
  const b = j.blocks![n],
    plan = jobPlan(g, j as FlagJob & { kind: "road" }).blocks[n],
    gone = (work: number) => Math.floor((work / flagJobRules.road) * thirds + 1e-9),
    before = gone(b.work);
  b.work = Math.min(flagJobRules.road, b.work + ticks);
  const now = gone(b.work);
  if (now === before) return;
  dropPieces(
    g,
    plan,
    Array.from({ length: now - before }, (_, k) => before + k),
    actor,
  );
  if (now === thirds) tell(g, j, "cleared", actor, { x: plan.x, y: groundHeight(plan.x, plan.z, g.map) + 1, z: plan.z });
}
function dropPieces(g: Game, plan: RoadBlock, which: number[], actor: number) {
  const state = g.map.destruction!,
    objects = which
      .map((n) => state.objects[pieceId(plan, n)])
      .filter((o) => o && o.stage < 2)
      .map((o) => ({ id: o.id, hp: 0, stage: 2 }));
  if (!objects.length) return;
  for (const o of objects) setCoverDamage(g.map, state.objects[o.id], o);
  state.revision++;
  g.applyDestruction(actor, {
    revision: state.revision,
    kind: "barricade",
    at: { x: plan.x, y: groundHeight(plan.x, plan.z, g.map), z: plan.z },
    crater: null,
    terrain: [],
    objects,
    patches: [],
  });
}
/** Something has struck a barricade: no shell wears it away. */
export function strainRoad(g: Game, change: DestructionChange) {
  if (!g.flagJobs || change.kind === "barricade") return;
  for (const o of change.objects) if (o.id.startsWith("flagjob-")) g.map.destruction!.objects[o.id].hp = o.hp = scriptedHp;
}
/** An engineer's charge blows up a barricade beside it at once. */
export function blastRoad(g: Game, at: Vec, actor: number) {
  if (g.players[actor]?.team !== g.offensive?.attacker) return;
  for (const j of openJobs(g))
    if (isKind(j, "road"))
      jobPlan(g, j).blocks.forEach((b, n) => {
        if (!blockShut(j, n) || blockGap(b, at) > flagJobRules.blast) return;
        begin(g, j, actor);
        wear(g, j, n, flagJobRules.road, actor);
      });
}

function workBomb(g: Game, p: Soldier, j: FlagJob, work: FlagWork): boolean {
  const now = atBomb(g, j);
  // One man at a time.
  if (now && now.by !== p.id) return false;
  if (!now) j.work = { by: p.id, ticks: 0, at: g.tick };
  j.work!.ticks++;
  j.work!.at = g.tick;
  if (work === "set") begin(g, j, p.id);
  if (j.work!.ticks < (work === "set" ? ordersRules.layTicks : ordersRules.pullTicks)) return true;
  j.work = undefined;
  if (work === "set") j.charge = { by: p.id, at: g.tick + ordersRules.fuseTicks };
  else {
    j.charge = undefined;
    p.captures++;
  }
  tell(g, j, work === "set" ? "set" : "stopped", p.id);
  return true;
}
function blowGun(g: Game, j: FlagJob & { kind: "gun" }) {
  const n = jobPlan(g, j).gun,
    gun = g.map.siegeGuns![n],
    by = j.charge!.by,
    at = { x: gun.x, y: groundHeight(gun.x, gun.z, g.map) + 1.6, z: gun.z };
  g.flagJobs!.blown.push({ gun: n, at: g.tick });
  j.charge = undefined;
  // From over the gun: its own bulk must not shield the men round it.
  g.explode({ ...at, y: at.y + 3 }, by, g.offensive!.attacker, gunChargeProfile);
  tell(g, j, "blown", by, at);
}

function finish(g: Game, j: FlagJob, by: number[]) {
  const s = g.sectors[j.flag],
    team = g.offensive!.attacker;
  Object.assign(s, { owner: team, control: team === "blue" ? 1 : -1, contested: false });
  j.done = g.tick;
  for (const id of by) {
    if (g.players[id].team !== team) continue;
    g.players[id].captures++;
    earnValour(g, id, "capture");
  }
  tell(g, j, "done", by.at(-1) ?? -1);
  g.emit({ type: "capture", sector: s.id, team });
}

/** Once a tick, before the rings. */
export function advanceFlagJobs(g: Game) {
  const o = g.offensive;
  if (!g.flagJobs || !o?.lanes || g.phase !== "playing" || g.tick < (o.zeroHour?.at ?? 0)) return;
  for (const j of g.flagJobs.jobs) {
    if (j.done) continue;
    // It fell to men in the ring, or the lane is long past it: the column's own men clear what is left.
    if (g.sectors[j.flag].owner === o.attacker) {
      j.done = g.tick;
      if (isKind(j, "road")) jobPlan(g, j).blocks.forEach((b) => dropPieces(g, b, [0, 1, 2], -1));
      continue;
    }
    if (isKind(j, "tank")) mendTank(g, j);
    if (!laneOpen(o.lanes, j.flag)) continue;
    j.since ??= g.tick;
    if (!j.ring && g.tick - j.since >= flagJobRules.ringAfter) {
      j.ring = true;
      tell(g, j, "ring", -1);
    }
    if (isKind(j, "road") && j.blocks!.every((_, n) => !blockShut(j, n))) finish(g, j, j.by);
    else if (isKind(j, "tank")) advanceTankJob(g, j);
    else if (isKind(j, "gun") && j.charge && g.tick >= j.charge.at) {
      const { by } = j;
      blowGun(g, j);
      finish(g, j, by);
    }
  }
}
/** Men on foot beside the tank put right what is shot at, under fire too: walking with it is what keeps it going. */
function mendTank(g: Game, j: FlagJob & { kind: "tank" }) {
  const t = jobTank(g, jobPlan(g, j).goal);
  const men = t ? onFootBy(g, t).length : 0;
  if (!t || !men) return;
  mendHull(g, t, flagJobRules.mend * Math.min(flagJobRules.menders, men), flagJobRules.rolls);
  // With its driver hit, one of them climbs in soon.
  if (t.driver === undefined) g.tanks.fillAt[t.team] = Math.min(g.tanks.fillAt[t.team], g.tick + flagJobRules.climbsIn);
}
function advanceTankJob(g: Game, j: FlagJob & { kind: "tank" }) {
  const { goal, waits } = jobPlan(g, j),
    t = jobTank(g, goal);
  if (!t) {
    // No tank to bring: it is a flag like any other.
    if (!j.ring) {
      j.ring = true;
      tell(g, j, "ring", -1);
    }
    return;
  }
  const men = onFootBy(g, t);
  if (!men.length) return;
  if (!j.begun && dist(t, goal) < dist(waits, goal)) begin(g, j, men[0].id);
  if (dist(t, goal) <= flagJobRules.there)
    finish(
      g,
      j,
      men.map((p) => p.id),
    );
}
