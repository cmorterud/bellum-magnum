// The one great moment of a battlefield (MapDefinition.moment): the railway
// bridge at Mons goes into the canal, the church tower comes down across the
// village. Cody, 2026-12-27, after the falling skyscraper in Siege of Shanghai:
// "It changes how the map plays, and it is a large, visible sort of moment in
// the battle."
//
// A man brings it about. He holds Interact where the charge is laid and lights
// it; everybody is told, the enemy has until the fuse is through to put it out,
// and then it goes. A landmark also gives way to the heavy shells of either
// side's men, though never to the stray ones. It happens once a match at most,
// it may never happen, and nobody loses control of his soldier for it.
//
// Where everything is follows from `MomentState.at` and the plan alone
// (src/moment-plan.ts), so every page sees the same fall (src/render/moment-fall.ts).
import { evadeGround } from "./clear-ground";
import type { Command } from "./command";
import { scriptedHp, type DestructionChange, type ExplosionProfile } from "./destruction";
import type { V3, Vec } from "./engine/vec";
import { openTile } from "./ground-tiles";
import { blowOutLamps } from "./fort-lamps";
import { recordHit } from "./hit-reaction";
import { layPieces } from "./lay-pieces";
import { bodyBlocked, dist, groundHeight, supportHeight, type Box, type MapDefinition } from "./map";
import { momentGround, momentTiles } from "./moment-ground";
import { setMine } from "./mine";
import { flagStatus } from "./offensive";
import type { MomentEvent, MomentPlan, MomentState } from "./moment-plan";
import { concuss } from "./shell-shock";
import { rollingAt } from "./rolling-stock";
import type { Soldier, Team } from "./sim-types";
import type { Game } from "./simulation";
import { explosionOnTanks } from "./tanks";
import { wakeWeaponDrops } from "./weapon-drops";

export const momentRules = {
  // A man works at the charge from this near.
  reach: 2.3,
  // Put out, it can't be lit again for this long.
  again: 30 * 30,
  // Shelled through, it groans this long before it goes.
  groan: 75,
  // Thrown down and shaken out to this far past the danger.
  shake: 26,
  // Bots leave the danger, and keep off it, for this long before.
  clearing: 7 * 30,
  // Bots who go and light it, or put it out: from this far, the nearest so many.
  muster: 45,
  // A man on another floor has this much further to walk than it looks.
  stairs: 25,
  hands: { light: 2, cut: 3 },
  // They wait this long for a player of their side to do it, and only then
  // when this many enemies are about the place.
  patience: { alone: 30 * 30, player: 120 * 30 },
  // With nobody pressing them they get round to it after this long.
  leisure: { alone: 150 * 30, player: 270 * 30 },
  pressed: { men: 3, within: 38, ours: 3 },
  // A player this near the charge is left to it, for so long past his time.
  turn: { near: 12, longer: 12 * 30 },
};

type Staged = Pick<Game, "map" | "moment">;
export const momentPieces = (map: MapDefinition, plan: MomentPlan) =>
  plan.pieces ? Object.values(map.destruction!.objects).filter((o) => o.id.startsWith(plan.pieces!)) : [];
/** The tick it is on the ground. */
export const momentLands = (plan: MomentPlan, m: Pick<MomentState, "at">) => m.at + Math.round(plan.drop * 30);

export function createMoment(g: Pick<Game, "map" | "offensive">): MomentState | undefined {
  const plan = g.map.moment;
  if (!plan || g.map.hold || g.map.mission) return undefined;
  // Nothing but this brings it down.
  for (const o of momentPieces(g.map, plan)) o.hp = o.maxHp = scriptedHp;
  const opens = (g.offensive?.zeroHour?.at ?? 0) + plan.opens * 30;
  return { stage: "ready", opens, at: 0, by: -1, team: null, sure: false, strain: 0, opened: 0 };
}

/** Whether a side may light it. */
export const mayLight = (g: Pick<Game, "map" | "offensive">, team: Team) => {
  const by = g.map.moment?.by;
  return by === "either" || !g.offensive || g.offensive[by === "attacker" ? "attacker" : "defender"] === team;
};
export type MomentWork = "light" | "cut";
/** What a man of this side can do at the charge now, if anything. */
export function momentWork(g: Pick<Game, "map" | "moment" | "offensive" | "tick" | "phase">, team: Team): MomentWork | undefined {
  const m = g.moment;
  if (!m || g.phase !== "playing") return undefined;
  if (m.stage === "ready") return g.tick >= m.opens && mayLight(g, team) ? "light" : undefined;
  return m.stage === "lit" && !m.sure && m.team !== team ? "cut" : undefined;
}
/** The floor a place is on. */
const floorOf = (map: MapDefinition, at: Vec) => at.y ?? groundHeight(at.x, at.z, map);
type Hands = Pick<Soldier, "x" | "z" | "y" | "team" | "hp" | "downed">;
export function momentAtHand(g: Pick<Game, "map" | "moment" | "offensive" | "tick" | "phase">, p: Hands): MomentWork | undefined {
  const plan = g.map.moment;
  if (!g.moment || !plan || p.hp <= 0 || p.downed) return undefined;
  const at = chargeFor(g, p.team);
  if (dist(p, at) > momentRules.reach || Math.abs(p.y - floorOf(g.map, at)) > 1.5) return undefined;
  return momentWork(g, p.team);
}
/** The charge a man of this side has to do with now: his own side's, or the one the enemy has lit. */
export function chargeFor(g: Pick<Game, "map" | "moment" | "tick">, team: Team): Vec {
  const plan = g.map.moment!,
    whose = g.moment!.stage === "lit" ? g.moment!.team : team,
    red = whose === "red" ? plan.redCharge : undefined;
  return ridden(g.map, plan.rides?.[red ? "red" : "blue"], red ?? plan.charge, g.tick);
}
/** Where a wagon has carried a place to. */
function ridden(map: MapDefinition, track: string | undefined, at: Vec, tick: number): Vec {
  const on = track && map.rollingStock?.find((t) => t.id === track);
  return on ? { ...at, z: at.z + rollingAt(on, tick).offset } : at;
}
/** The danger ground as it will lie when it goes; before anybody has lit it, as it lies now. */
export function dangerOf(g: Pick<Game, "map" | "moment" | "tick">): Pick<MomentPlan, "danger"> {
  const plan = g.map.moment!;
  if (!plan.rides) return plan;
  const { a, b } = plan.danger,
    when = g.moment && g.moment.stage !== "ready" ? g.moment.at : g.tick;
  return { danger: { ...plan.danger, a: ridden(g.map, plan.rides.blue, a, when), b: ridden(g.map, plan.rides.red, b, when) } };
}
/**
 * A mine under a flag the attackers have taken for good: fired now it would only kill their own men,
 * so bots leave it alone and nothing on the screen sends a player to it.
 */
export function momentSpent(g: Pick<Game, "map" | "offensive" | "orders" | "sectors">, team: Team): boolean {
  const plan = g.map.moment;
  return (
    plan?.fall.kind === "mine" &&
    g.offensive?.attacker === team &&
    g.sectors.some((s) => flagStatus(g, s) === "taken" && fromDanger(plan, s) < plan.danger.r)
  );
}
export const momentSeconds = (plan: MomentPlan, work: MomentWork) => plan[work];

/** A man holding Interact at the charge lights it, or puts it out. Whether that is what he is busy with. */
export function workMoment(g: Game, p: Soldier, c: Command): boolean {
  if (!g.moment) return false;
  const work = c.interact && !p.mantle && !p.melee ? momentAtHand(g, p) : undefined;
  if (!work) {
    p.bagging = undefined;
    return false;
  }
  p.bagging = (p.bagging ?? 0) + 1;
  c.x = c.z = 0;
  c.fire = c.aim = c.sprint = c.grenade = false;
  if (p.bagging < momentSeconds(g.map.moment!, work) * 30) return true;
  p.bagging = undefined;
  if (work === "light") lightMoment(g, p.id, p.team);
  else {
    Object.assign(g.moment, { stage: "ready", opens: g.tick + momentRules.again, by: -1, team: null });
    if (g.map.moment!.fall.kind === "mine") setMine(g);
    tell(g, "cut", p.id, p.team);
  }
  return true;
}
const tell = (g: Game, phase: MomentEvent["phase"], actor: number, team: Team | null) =>
  g.emit({ type: "moment", phase, actor, ...(team ? { team } : {}), at: { ...g.map.moment!.middle } });

export function lightMoment(g: Game, actor: number, team: Team | null, seconds = g.map.moment!.fuse) {
  Object.assign(g.moment!, { stage: "lit", at: g.tick + Math.round(seconds * 30), by: actor, team });
  if (g.map.moment!.fall.kind === "mine") setMine(g, Math.round(seconds * 30));
  tell(g, "lit", actor, team);
}

/** Something has been struck: no shell wears the thing itself away, but a landmark takes only so many of men's own. */
export function strainMoment(g: Game, actor: number, change: DestructionChange) {
  const m = g.moment,
    plan = g.map.moment;
  if (!m || !plan || (m.stage !== "ready" && m.stage !== "lit")) return;
  let worst = 0;
  for (const o of change.objects) {
    if (!plan.pieces || !o.id.startsWith(plan.pieces)) continue;
    const object = g.map.destruction!.objects[o.id];
    worst = Math.max(worst, scriptedHp - object.hp);
    object.hp = o.hp = scriptedHp;
  }
  if (!worst || !plan.strength || actor < 0 || m.sure) return;
  m.strain += worst;
  if (m.strain < plan.strength) return;
  const team = g.players[actor]?.team ?? null;
  Object.assign(m, { stage: "lit", sure: true, at: Math.floor(g.tick) + momentRules.groan, by: actor, team });
  if (plan.fall.kind === "mine") setMine(g, momentRules.groan);
  tell(g, "groan", actor, team);
}

/** Metres from the line it falls along; on a floor it doesn't reach, no end of them. */
export function fromDanger(plan: Pick<MomentPlan, "danger">, p: Vec) {
  if ((p.y ?? -Infinity) >= (plan.danger.below ?? Infinity)) return Infinity;
  const c = nearestTo(plan, p);
  return Math.hypot(p.x - c.x, p.z - c.z);
}
function nearestTo({ danger }: Pick<MomentPlan, "danger">, p: Vec): Vec {
  const one = onLine(danger, p),
    other = danger.also && onLine(danger.also, p);
  return other && dist(p, other) < dist(p, one) ? other : one;
}
function onLine({ a, b }: { a: Vec; b: Vec }, p: Vec): Vec {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return { x: a.x + dx * t, z: a.z + dz * t };
}

export function advanceMoment(g: Game) {
  const m = g.moment,
    plan = g.map.moment;
  if (!m || !plan || m.stage === "ready" || g.tick < m.at) return;
  // The rest is the mine's own (src/mine.ts).
  if (plan.fall.kind === "mine") {
    m.stage = "down";
    return;
  }
  if (m.stage === "lit") {
    m.stage = "falling";
    tell(g, "bang", m.by, m.team);
    if (plan.danger.when === "bang") strike(g, m, plan);
  }
  // Ground that goes with the bang opens under what is still falling, a patch a tick;
  // otherwise it goes once that is down.
  if (m.stage === "down" || (plan.danger.when === "bang" && g.tick > m.at + 5)) openNext(g, m, plan);
  if (m.stage !== "falling" || g.tick < momentLands(plan, m)) return;
  m.stage = "down";
  if (plan.danger.when === "landing") strike(g, m, plan);
  land(g, plan);
  tell(g, "landed", m.by, m.team);
}
function openNext(g: Game, m: MomentState, plan: MomentPlan) {
  const tiles = tilesOf(g.map);
  if (m.opened >= tiles.length) return;
  const change = openTile(g.map, tiles[m.opened++], plan.middle);
  if (change) g.applyDestruction(-1, change);
}
const tileLists = new WeakMap<MomentPlan, ReturnType<typeof momentTiles>>();
function tilesOf(map: MapDefinition) {
  let tiles = tileLists.get(map.moment!);
  if (!tiles) tileLists.set(map.moment!, (tiles = momentTiles(map)));
  return tiles;
}

function strike(g: Game, m: MomentState, plan: MomentPlan) {
  const weapon = plan.words.weapon,
    ground = dangerOf(g);
  for (const p of g.players) {
    if (p.hp <= 0 || p.aloft) continue;
    const from = { ...nearestTo(ground, p), y: plan.middle.y },
      d = Math.hypot(p.x - from.x, p.z - from.z);
    if (d >= plan.danger.r + momentRules.shake) continue;
    if (fromDanger(ground, p) >= plan.danger.r) {
      const near = Math.min(1, 1 - (d - plan.danger.r) / momentRules.shake);
      // Bombs let go shake a man less than what goes up beside him.
      concuss(g, p, near ** 1.4 * (plan.fall.kind === "bombs" ? 0.3 : 0.9), false);
      continue;
    }
    if (p.tank !== undefined || g.tick < p.protectedUntil) continue;
    // His own side's dead are nobody's credit.
    const theirs = p.team !== m.team;
    recordHit(p, g.tick, "blast", from, { x: p.x, y: p.y + 1, z: p.z }, 1);
    g.damage(p, 1000, theirs ? m.by : -1, theirs ? m.team : null, { kind: "artillery", weapon, from });
  }
  if (plan.fall.kind === "breach")
    for (const { a, b } of [plan.danger, plan.danger.also ?? plan.danger])
      blowOutLamps(g, { x: (a.x + b.x) / 2, y: plan.middle.y - 3, z: (a.z + b.z) / 2 }, 16);
  explosionOnTanks(g, plan.middle, m.by, m.team, tankProfile(plan.danger.r));
  wakeWeaponDrops(g, plan.middle, plan.danger.r + 8, 8);
}
const tankProfile = (r: number): ExplosionProfile => ({
  kind: "artillery-mine",
  radius: r,
  damage: 0,
  structuralRadius: r + 3,
  structuralDamage: 400,
  craterRadius: 0,
  craterDepth: 0,
  terrainReach: 0,
});

function land(g: Game, plan: MomentPlan) {
  // What a slide ran over is under it.
  const slid = plan.ground?.kind === "slide" ? plan.ground : undefined,
    buried = slid
      ? Object.values(g.map.destruction!.objects).filter((o) => momentGround(slid, o.original.x, o.original.z, 0) !== undefined)
      : [],
    // What stood close beside a burst wagon goes with it, and what stood under a roof is under it still.
    { a, b } = dangerOf(g).danger,
    lost =
      plan.fall.kind === "burst"
        ? (q: Box) => Math.min(dist(q, a), dist(q, b)) < plan.danger.r
        : plan.fall.kind === "breach"
          ? (q: Box) =>
              plan.leaves.some(
                (l) =>
                  Math.abs(l.x - q.x) < (l.w + q.w) / 2 &&
                  Math.abs(l.z - q.z) < (l.d + q.d) / 2 &&
                  Math.abs((l.baseY ?? 0) - (q.baseY ?? 0)) < 1,
              )
          : undefined,
    beside = lost ? Object.values(g.map.destruction!.objects).filter((o) => o.maxHp < scriptedHp && !o.lining && lost(o.original)) : [],
    ids = [...momentPieces(g.map, plan), ...buried, ...beside].filter((o) => o.stage < 2).map((o) => o.id),
    // Not on top of a tank.
    leaves = plan.leaves.filter((b) => !g.tanks.list.some((t) => dist(t, b) < 4.5 + Math.max(b.w, b.d) / 2));
  const change = layPieces(g.map, plan.id, ids, plan.middle, leaves);
  g.applyDestruction(-1, change);
  // Whoever it came down round is found standing beside it.
  const fresh = change.objects.filter((c) => c.stage === 0).map((c) => g.map.destruction!.objects[c.id].original);
  const under = (p: V3) =>
    fresh.some(
      (b) =>
        Math.abs(p.x - b.x) < b.w / 2 + 0.45 &&
        Math.abs(p.z - b.z) < b.d / 2 + 0.45 &&
        (b.baseY === undefined || (p.y < b.baseY + b.h && p.y + 1.8 > b.baseY)),
    );
  for (const p of g.players) {
    if (p.tank !== undefined || !under(p)) continue;
    const spot = clearSpot(g.map, p, under);
    if (!spot) continue;
    Object.assign(p, spot);
    p.mantle = p.hop = p.fall = null;
    p.path = [];
  }
}
function clearSpot(map: MapDefinition, p: V3, under: (at: V3) => boolean): V3 | undefined {
  for (let r = 0.5; r <= 8; r += 0.5)
    for (let k = 0; k < 16; k++) {
      const x = p.x + Math.cos((k * Math.PI) / 8) * r,
        z = p.z + Math.sin((k * Math.PI) / 8) * r;
      // On his own floor, where there are several.
      const y = supportHeight(x, z, map, (map.stairways ? p.y : groundHeight(x, z, map)) + 0.05, 0.45);
      if (under({ x, y, z })) continue;
      if (Math.abs(y - p.y) < 1.2 && !bodyBlocked(x, z, y, 0.45, map)) return { x, y, z };
    }
  return undefined;
}

/** Bots get out from under it, and wait at the edge until it is down. */
export function evadeMoment(g: Game, p: Soldier): Command | null {
  const m = g.moment,
    plan = g.map.moment;
  if (!m || !plan || plan.fall.kind === "mine" || (m.stage !== "lit" && m.stage !== "falling")) return null;
  const goes = plan.danger.when === "bang" && m.stage === "lit" ? m.at : momentLands(plan, m);
  const ground = dangerOf(g);
  if (p.y >= (plan.danger.below ?? Infinity)) return null;
  return evadeGround(g, p, {
    at: goes,
    clearing: momentRules.clearing,
    nearest: (q) => nearestTo(ground, q),
    radius: plan.danger.r + 1.5,
  });
}

/** Where a bot goes to light it or put it out, when it is his to do. */
export function momentGoal(g: Game, p: Soldier): Vec | undefined {
  const m = g.moment,
    plan = g.map.moment;
  if (!m || !plan || !free(p) || stranded(g, p)) return undefined;
  const at = chargeFor(g, p.team),
    way = (q: Soldier) => dist(q, at) + (Math.abs(q.y - floorOf(g.map, at)) > 1.5 ? momentRules.stairs : 0),
    mine = way(p);
  if (mine > momentRules.muster) return undefined;
  const work = momentWork(g, p.team);
  if (!work || (work === "light" && momentSpent(g, p.team))) return undefined;
  if (work === "light") {
    const { patience, leisure, pressed } = momentRules,
      whose = g.humanPlayerIds.some((id) => g.players[id]?.team === p.team) ? "player" : "alone";
    const { prompt } = plan,
      ground = dangerOf(g);
    // Where it opens the way, they are at the charge before the attack runs off, and give a player the first go at it.
    if (g.tick < m.opens + (plan.prompt ? plan.prompt.alone * 30 : patience[whose])) return undefined;
    if (g.offensive && g.offensive.phase < (prompt?.phase ?? 0)) return undefined;
    let about = 0,
      ours = 0;
    for (const q of g.players) {
      if (q.hp <= 0) continue;
      const away = fromDanger(ground, q);
      if (q.team !== p.team && !q.coat) about += Number(away < pressed.within);
      else if (away < plan.danger.r) ours++;
    }
    // Nor under more of his own than he can bear.
    if ((about < pressed.men && !p.bagging && !prompt && g.tick < m.opens + leisure[whose]) || ours > pressed.ours) return undefined;
    // The fuse burns: only who can be there in time runs for it.
  } else if (mine > ((m.at - g.tick) / 30 - plan.cut) * 4) return undefined;
  let nearer = 0;
  for (const q of g.players) if (q !== p && q.team === p.team && free(q) && !stranded(g, q) && way(q) < mine) nearer++;
  return nearer < momentRules.hands[work] ? { ...at } : undefined;
}
// Men who found no way to it, and when they may look again.
const noWay = new WeakMap<Soldier, number>();
const stranded = (g: Game, p: Soldier) => (noWay.get(p) ?? 0) > g.tick;
export const momentUnroutable = (g: Game, p: Soldier) => void noWay.set(p, g.tick + 20 * 30);
// On his feet, with nothing else in his hands.
const free = (p: Soldier) => p.hp > 0 && !p.downed && p.tank === undefined && p.mountedGun === undefined && p.aloft === undefined;

/** Whether bots leave the charge to a player of this side for now: until he has had the time to get there, and a while longer once he is close. */
function playersTurn(g: Game, team: Team, at: Vec) {
  const { prompt } = g.map.moment!,
    since = g.tick - g.moment!.opens - (prompt?.player ?? 0) * 30,
    { near, longer } = momentRules.turn;
  const ours = g.humanPlayerIds.map((id) => g.players[id]).filter((q) => q?.team === team);
  if (!prompt || g.moment!.stage !== "ready" || !ours.length || since >= longer) return false;
  return since < 0 || ours.some((q) => free(q) && dist(q, at) < near);
}
/** A bot at the charge gets on with it. */
export function momentDuty(g: Game, p: Soldier): boolean {
  const goal = g.moment && momentGoal(g, p);
  return !!goal && dist(p, goal) <= momentRules.reach - 0.3 && !!momentAtHand(g, p) && !playersTurn(g, p.team, goal);
}
export const momentDown = (g: Staged) => g.moment?.stage === "down";
