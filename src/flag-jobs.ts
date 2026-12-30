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
import { scriptedHp, type DestructionChange, type ExplosionProfile } from "./destruction";
import {
  atBomb,
  blockGap,
  blockShut,
  blockWork,
  flagJobRules,
  flagWork,
  houseTaken,
  inHouse,
  isBomb,
  isDig,
  isKind,
  isLoad,
  jobPlan,
  jobTank,
  onFootBy,
  openJobs,
  type FlagJob,
  type FlagJobPlan,
  type FlagJobsState,
  type FlagWork,
  type RoadBlock,
} from "./flag-job-state";
import { beginFlag, dropFlagPieces, tellFlag } from "./flag-job-steps";
import { advanceLoad } from "./flag-loads";
import type { Vec } from "./engine/vec";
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
function piecesOf(map: MapDefinition, block: RoadBlock, kind: FlagJobPlan["kind"]): Box[] {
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
      // The cable's junction lies under a low heap of them.
      ...(kind === "cable"
        ? { kind: "sandbag", h: 1.1 }
        : n === 1
          ? { kind: "wood", farmProp: "cart", h: 2.1 }
          : { kind: "sandbag", h: 2.1 }),
      maxHp: scriptedHp,
    } as Box;
  });
}

/** What only a job brings down. */
const heldBy = (plan: { jobs: FlagJobPlan[] }) =>
  new Set(plan.jobs.flatMap((j) => (j.kind === "kiln" || j.kind === "pillbox" ? j.falls : [])));

/** The same battlefield with its jobs, on trial in every lane; one that has none as it is. */
export function withFlagJobs(map: MapDefinition, everyLane = false): MapDefinition {
  if (!takesFlagJobs(map)) return map;
  const plan = mapTraits(map).flagJobs!(map, everyLane),
    held = heldBy(plan);
  return {
    ...map,
    flagJobs: plan,
    offensive: plan.clock ? { ...map.offensive!, clock: plan.clock } : map.offensive,
    sectors: map.sectors.map((s) => ({ ...s, ...plan.flags?.[s.id] })),
    boxes: [
      ...map.boxes.map((b) => (b.id && held.has(b.id) ? { ...b, maxHp: scriptedHp } : b)),
      ...plan.jobs.flatMap((j) => (j.kind === "road" || j.kind === "cable" ? j.blocks.flatMap((b) => piecesOf(map, b, j.kind)) : [])),
    ],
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
      ...(j.kind === "road" || j.kind === "cable" ? { blocks: j.blocks.map(() => ({ work: 0, tick: -1, hands: 0 })) } : {}),
      ...(j.kind === "houses" ? { houses: j.houses.map(() => 0) } : {}),
      ...(j.kind === "pillbox" ? { broken: 0 } : {}),
    })),
  };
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
  beginFlag(g, j, p.id);
  wear(g, j, n, isSapper(p) ? flagJobRules.engineer : 1, p.id);
  return true;
}
/** Work done on a barricade: it goes a third at a time. */
function wear(g: Game, j: FlagJob, n: number, ticks: number, actor: number) {
  const b = j.blocks![n],
    plan = jobPlan(g, j as FlagJob & { kind: "road" | "cable" }).blocks[n],
    whole = blockWork(j),
    gone = (work: number) => Math.floor((work / whole) * thirds + 1e-9),
    before = gone(b.work);
  b.work = Math.min(whole, b.work + ticks);
  const now = gone(b.work);
  if (now === before) return;
  dropBlock(
    g,
    plan,
    Array.from({ length: now - before }, (_, k) => before + k),
    actor,
  );
  if (now === thirds) tellFlag(g, j, "cleared", actor, { x: plan.x, y: groundHeight(plan.x, plan.z, g.map) + 1, z: plan.z });
}
const dropBlock = (g: Game, plan: RoadBlock, which: number[], actor: number) =>
  dropFlagPieces(
    g,
    plan,
    which.map((n) => pieceId(plan, n)),
    actor,
  );
/** Something has struck a barricade: no shell wears it away. */
export function strainRoad(g: Game, change: DestructionChange) {
  if (!g.flagJobs || change.kind === "barricade") return;
  const held = heldBy(g.map.flagJobs!);
  for (const o of change.objects)
    if (o.id.startsWith("flagjob-") || held.has(o.id)) g.map.destruction!.objects[o.id].hp = o.hp = scriptedHp;
}
/** An engineer's charge blows up a barricade beside it at once. */
export function blastRoad(g: Game, at: Vec, actor: number) {
  if (g.players[actor]?.team !== g.offensive?.attacker) return;
  for (const j of openJobs(g))
    if (isDig(j))
      jobPlan(g, j).blocks.forEach((b, n) => {
        if (!blockShut(j, n) || blockGap(b, at) > flagJobRules.blast) return;
        beginFlag(g, j, actor);
        wear(g, j, n, blockWork(j), actor);
      });
}

/** A burst by the pillbox's walls breaks some of it, whoever of the attack made it. */
export function strikePillbox(g: Game, at: Vec, actor: number, profile: ExplosionProfile) {
  if (!g.flagJobs || g.players[actor]?.team !== g.offensive?.attacker) return;
  const { breach } = flagJobRules;
  for (const j of openJobs(g)) {
    if (!isKind(j, "pillbox")) continue;
    const plan = jobPlan(g, j),
      gap = blockGap({ id: "", ...plan.at, width: plan.width, depth: plan.depth }, at);
    if (gap > breach.reach) continue;
    const heavy = profile.kind.startsWith("artillery") || profile.kind === "mortar";
    const took = heavy
      ? breach.barrage
      : profile.structuralDamage > 200
        ? breach.charge
        : profile.kind === "grenade"
          ? breach.grenade
          : breach.shell;
    beginFlag(g, j, actor);
    const before = j.broken!;
    j.broken = Math.min(1, before + took);
    // It is seen to go: a third of it at a time, the roof last.
    const { falls } = plan,
      gone = (n: number) => Math.floor(n * 3 + 1e-9) * Math.ceil(falls.length / 3);
    dropFlagPieces(g, plan.at, falls.slice(gone(before), gone(j.broken)), actor);
  }
}

function workBomb(g: Game, p: Soldier, j: FlagJob, work: FlagWork): boolean {
  const now = atBomb(g, j);
  // One man at a time.
  if (now && now.by !== p.id) return false;
  if (!now) j.work = { by: p.id, ticks: 0, at: g.tick };
  j.work!.ticks++;
  j.work!.at = g.tick;
  if (work === "set") beginFlag(g, j, p.id);
  if (j.work!.ticks < (work === "set" ? ordersRules.layTicks : ordersRules.pullTicks)) return true;
  j.work = undefined;
  if (work === "set") j.charge = { by: p.id, at: g.tick + ordersRules.fuseTicks };
  else {
    j.charge = undefined;
    p.captures++;
  }
  tellFlag(g, j, work === "set" ? "set" : "stopped", p.id);
  return true;
}
function blow(g: Game, j: FlagJob & { kind: "gun" | "kiln" }) {
  if (isKind(j, "gun")) blowGun(g, j);
  else if (isKind(j, "kiln")) blowKiln(g, j);
}
function blowKiln(g: Game, j: FlagJob & { kind: "kiln" }) {
  const { falls, to } = jobPlan(g, j),
    by = j.charge!.by,
    at = { ...to, y: groundHeight(to.x, to.z, g.map) + 1.6 };
  j.charge = undefined;
  g.explode({ ...at, y: at.y + 1 }, by, g.offensive!.attacker, { ...gunChargeProfile, label: "Kiln blown up" });
  dropFlagPieces(g, to, falls, by);
  tellFlag(g, j, "blown", by, at);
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
  tellFlag(g, j, "blown", by, at);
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
  tellFlag(g, j, "done", by.at(-1) ?? -1);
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
      if (isDig(j)) jobPlan(g, j).blocks.forEach((b) => dropBlock(g, b, [0, 1, 2], -1));
      continue;
    }
    if (isKind(j, "tank")) mendTank(g, j);
    if (!laneOpen(o.lanes, j.flag)) continue;
    j.since ??= g.tick;
    if (!j.ring && g.tick - j.since >= flagJobRules.ringAfter) {
      j.ring = true;
      tellFlag(g, j, "ring", -1);
    }
    if (isDig(j) && j.blocks!.every((_, n) => !blockShut(j, n))) {
      if (isKind(j, "cable")) silence(g);
      finish(g, j, j.by);
    } else if (isKind(j, "houses")) advanceHouses(g, j);
    else if (isKind(j, "pillbox") && j.broken! >= 1) finish(g, j, j.by);
    else if (isLoad(j) && advanceLoad(g, j) && isKind(j, "maps")) finish(g, j, j.by);
    else if (isKind(j, "tank")) advanceTankJob(g, j);
    else if (isBomb(j) && j.charge && g.tick >= j.charge.at) {
      const { by } = j;
      blow(g, j);
      finish(g, j, by);
    }
  }
}
/** With the cable cut nobody hears the enemy's calls for artillery for a while. */
function silence(g: Game) {
  const team = g.offensive!.attacker === "blue" ? "red" : "blue";
  g.artillery.readyAt[team] = Math.max(g.artillery.readyAt[team], g.tick + flagJobRules.silence);
}
/** A house goes to the attack once its men have stood in it alone for a few seconds, and stays theirs. */
function advanceHouses(g: Game, j: FlagJob & { kind: "houses" }) {
  const { houses } = jobPlan(g, j),
    ours = g.offensive!.attacker;
  houses.forEach((h, n) => {
    if (houseTaken(j, n)) return;
    const inside = g.players.filter((p) => inHouse(g, h, p)),
      men = inside.filter((p) => p.team === ours);
    if (!men.length || men.length < inside.length) return;
    for (const p of men) beginFlag(g, j, p.id);
    j.houses![n]++;
    if (!houseTaken(j, n)) return;
    for (const p of men) g.players[p.id].captures++;
    tellFlag(g, j, "cleared", men[0].id, { x: h.x, y: groundHeight(h.x, h.z, g.map) + 1, z: h.z });
  });
  if (houses.every((_, n) => houseTaken(j, n))) finish(g, j, j.by);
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
      tellFlag(g, j, "ring", -1);
    }
    return;
  }
  const men = onFootBy(g, t);
  if (!men.length) return;
  if (!j.begun && dist(t, goal) < dist(waits, goal)) beginFlag(g, j, men[0].id);
  if (dist(t, goal) <= flagJobRules.there)
    finish(
      g,
      j,
      men.map((p) => p.id),
    );
}
