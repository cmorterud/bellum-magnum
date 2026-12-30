// Your section: up to five bots who go where a player goes and do what he
// points at. One key gives the order, by what he is looking at: a flag to
// storm, a gun to man, ground to hold; pressed again on the same thing, or at
// nothing, they form on him. They are ordinary bots with ordinary skill, and
// fight, duck and dodge shells as any other (src/bot-brain.ts): a section only
// says where they go. Left with nobody to follow (their leader dead, idle or
// far off) they fight for the flags like the rest.
//
// A man who dies is gone from it, and a stranger takes his place. One who
// lives earns a stripe for it, up to three.
import { carriedFlag } from "./ctf";
import { angleDelta, turnToward } from "./ai/senses";
import { rescueRangeOf, sendRescuer } from "./downed";
import { groundMark } from "./ground-mark";
import { crossOpenGround } from "./assault";
import { bodyBlocked, dist, groundHeight, supportHeight, walkSegment } from "./map";
import { mapTraits } from "./map-traits";
import { routesJoin } from "./navigation";
import { objectiveOpen } from "./offensive";
import { crossingTo, frontTrench } from "./over-the-top";
import { eyeHeightOf } from "./crouch";
import { viewDirection } from "./player-view";
import { sectionOf, type Section, type SectionOrder, type Veteran } from "./section-roster";
import { advanceAlong, advanceRide, alongGoal, alongUnroutable, free, rideGoal, rideParty, standing } from "./section-ride";
import { soldierName, spareName } from "./soldier-names";
import { botSmokeAvailable, lobSmoke } from "./smoke";
import type { Command } from "./command";
import type { V3, Vec } from "./engine/vec";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";

export const sectionRules = {
  men: 5,
  // Never more than this part of a side's bots, shared among its players.
  share: 0.6,
  // A lost man's place is filled after this long.
  replaceTicks: 12 * 30,
  // A stripe for each of these a man lives through.
  stripeTicks: 90 * 30,
  stripes: 3,
  // A leader who has done nothing for this long is not followed.
  idleTicks: 20 * 30,
  // Nor one who has come back to life this far from them, until he is nearer.
  far: 90,
  // How far off a flag or a gun can be pointed at, and ground.
  flagReach: 160,
  reach: 70,
  // Within this angle of the middle of the view (radians).
  aim: 0.09,
  // They walk after him past this, and stop within the second.
  follow: 4,
  there: 1.5,
  // Farther than this they run to him, fight or no fight.
  hurry: 14,
  smokeTicks: 25 * 30,
};
// What stays with the simulation: where the leader has walked, and who is
// throwing smoke for him.
type Mind = {
  trail: Vec[];
  heading: number;
  yaw: number;
  activeAt: number;
  vacancies: number[];
  smoke?: { by: number; at: Vec; until: number };
  smokeAt: number;
  unreachable: Map<number, number>;
  /** Men from his last battle, until his section forms. */
  veterans?: Veteran[];
  called?: true;
  /** Men going by a veteran's name, to have their own back when they next live. */
  lent: Set<number>;
  /** Men with a parapet between them and their place, going over the top to it. */
  over: Set<number>;
  /** The car or motorcycle he is on, as last seen. */
  riding?: number;
};
const minds = new WeakMap<Game, Map<number, Mind>>();
function mindOf(g: Game, leader: number) {
  let all = minds.get(g);
  if (!all) minds.set(g, (all = new Map()));
  let m = all.get(leader);
  if (!m)
    all.set(
      leader,
      (m = {
        trail: [],
        heading: 0,
        yaw: Number.NaN,
        activeAt: -Infinity,
        vacancies: [],
        smokeAt: 0,
        unreachable: new Map(),
        lent: new Set(),
        over: new Set(),
      }),
    );
  return m;
}

/** How many men a player of this side leads. */
export function sectionSize(g: Pick<Game, "players" | "humanPlayerIds" | "map" | "bots">, team: Soldier["team"]) {
  if (!g.bots || g.map.mission || mapTraits(g.map).practice || mapTraits(g.map).testRange) return 0;
  let bots = 0,
    leaders = 0;
  for (const p of g.players)
    if (p.team === team) {
      if (g.humanPlayerIds.includes(p.id)) leaders++;
      else bots++;
    }
  const men = leaders ? Math.min(sectionRules.men, Math.floor((bots * sectionRules.share) / leaders)) : 0;
  return men >= 2 ? men : 0;
}

function recruit(g: Game, leader: Soldier, section: Section) {
  let best: Soldier | undefined,
    near = Infinity;
  for (const q of g.players) {
    if (q.team !== leader.team || !free(g, q) || sectionOf(g, q.id)) continue;
    const d = dist(q, leader);
    if (d < near) [best, near] = [q, d];
  }
  if (!best) return false;
  section.men.push({ id: best.id, since: g.tick, stripes: 0 });
  comeUp(g, leader, section);
  best.villagePlan = null;
  best.nextThink = 0;
  g.emit({ type: "section", phase: "joined", actor: leader.id, man: best.id, stripes: section.men.at(-1)!.stripes });
  return true;
}

// The man who has just joined turns out to be one who lived through the last
// battle with him, if any of those is still to come.
function comeUp(g: Game, leader: Soldier, section: Section, man = section.men.at(-1)!) {
  const v = section.reserve?.[0];
  if (!v) return;
  section.reserve = section.reserve!.length > 1 ? section.reserve!.slice(1) : undefined;
  Object.assign(man, { stripes: v.stripes, since: g.tick - v.stripes * sectionRules.stripeTicks, battles: v.battles });
  const q = g.players[man.id],
    side = g.players.filter((o) => o.team === q.team && o !== q);
  // Anyone already going by that name takes another.
  const double = side.find((o) => soldierName(o, g.map) === v.name);
  if (double && !double.name) double.name = spareName(double, g.map, new Set([v.name, ...side.map((o) => soldierName(o, g.map))]));
  q.name = v.name;
  mindOf(g, leader.id).lent.add(q.id);
}

/** The men who lived through his last battle, sent by his page with his first commands: heard once a battle. */
export function callVeterans(g: Game, p: Soldier, list: readonly Veteran[]) {
  const mind = mindOf(g, p.id);
  if (mind.called) return;
  mind.called = true;
  const section = g.sections[p.id];
  if (!section) mind.veterans = [...list];
  else {
    section.reserve = [...list];
    for (const m of section.men) if (!m.battles) comeUp(g, p, section, m);
  }
}

export function advanceSections(g: Game) {
  for (const key of Object.keys(g.sections))
    if (!g.humanPlayerIds.includes(Number(key))) {
      delete g.sections[Number(key)];
      const mind = mindOf(g, Number(key));
      for (const id of mind.lent) g.players[id].name = undefined;
      mind.lent.clear();
      mind.called = undefined;
    }
  if (g.sidecars.list.length) advanceAlong(g);
  for (const id of g.humanPlayerIds) {
    const p = g.players[id];
    if (!p) continue;
    const mind = mindOf(g, id);
    if (standing(p)) follow(g, p, mind);
    if (g.sidecars.list.length && g.sections[id]) {
      advanceRide(g, p, g.sections[id]);
      // He has got into a car, or out of one: his men look up at once.
      if (mind.riding !== p.sidecar) for (const m of g.sections[id].men) g.players[m.id].nextThink = 0;
      mind.riding = p.sidecar;
    }
    if (g.tick % 10 !== id % 10) continue;
    const size = sectionSize(g, p.team);
    let section = g.sections[id];
    // Nobody falls in behind a man who hasn't stirred.
    if (!section && size && standing(p) && mind.activeAt >= 0) {
      section = g.sections[id] = { men: [], order: { kind: "form" }, ...(mind.veterans?.length ? { reserve: mind.veterans } : {}) };
      mind.veterans = undefined;
      while (section.men.length < size && recruit(g, p, section));
    }
    if (!section) continue;
    muster(g, p, section, mind, size);
    // The dead man's name goes with him; whoever comes back in his place has his own.
    for (const m of mind.lent)
      if (!section.men.some((o) => o.id === m) && g.players[m].hp > 0) {
        g.players[m].name = undefined;
        mind.lent.delete(m);
      }
    if (section.order.kind === "storm") {
      const s = g.sectors.find((q) => q.id === (section.order as { sector?: string }).sector);
      // Taken: they stay and hold it. Shut by the battle moving on: back to him.
      if (s?.owner === p.team && !s.contested) section.order = { ...section.order, kind: "hold" };
      else if (!s || !objectiveOpen(g, s)) section.order = { kind: "form" };
    }
    lookAfter(g, p, section, mind);
  }
}

const spot = (p: V3): V3 => ({ x: p.x, y: p.y, z: p.z });
// Where he has walked lately, for them to follow through trenches and doors.
function follow(g: Game, p: Soldier, mind: Mind) {
  const last = mind.trail[0],
    c = p.command;
  if (!last || dist(last, p) > 6) mind.trail = [spot(p)];
  else if (dist(last, p) > 1.3) {
    mind.trail.unshift(spot(p));
    mind.trail.length = Math.min(mind.trail.length, 8);
  }
  if (Math.hypot(p.vx, p.vz) > 1) mind.heading = Math.atan2(p.vx, -p.vz);
  if (c.x || c.z || c.fire || c.aim || c.drive?.throttle || c.drive?.turn || Math.abs(angleDelta(mind.yaw, p.yaw)) > 0.02)
    mind.activeAt = g.tick;
  mind.yaw = p.yaw;
}

function muster(g: Game, p: Soldier, section: Section, mind: Mind, size: number) {
  section.men = section.men.filter((m) => {
    const q = g.players[m.id];
    if (q && q.hp > 0 && q.team === p.team && !g.humanPlayerIds.includes(m.id)) return true;
    mind.vacancies.push(g.tick + sectionRules.replaceTicks);
    g.emit({ type: "section", phase: "lost", actor: p.id, man: m.id, stripes: m.stripes });
    return false;
  });
  for (const m of section.men) {
    const earned = Math.min(sectionRules.stripes, Math.floor((g.tick - m.since) / sectionRules.stripeTicks));
    if (earned <= m.stripes) continue;
    m.stripes = earned;
    g.emit({ type: "section", phase: "stripe", actor: p.id, man: m.id, stripes: earned });
  }
  section.men.length = Math.min(section.men.length, size);
  mind.vacancies = mind.vacancies.filter((at) => section.men.length < size && (g.tick < at || !standing(p) || !recruit(g, p, section)));
  if (!mind.vacancies.length && section.men.length < size && standing(p)) recruit(g, p, section);
}

// Down, he is fetched at once, fight or no fight; pinned, one of them puts
// smoke between him and whoever is doing it.
function lookAfter(g: Game, p: Soldier, section: Section, mind: Mind) {
  const men = section.men.map((m) => g.players[m.id]).filter((q) => standing(q) && q.mountedGun === undefined && q.sidecar === undefined);
  const nearest = (able: (q: Soldier) => boolean) => men.filter(able).sort((a, b) => dist(a, p) - dist(b, p))[0];
  if (p.downed && p.hp > 0 && p.downed.rescuer === undefined) {
    const q = nearest((m) => m.rescueOf === undefined && !m.tending && dist(m, p) < rescueRangeOf(m) && Math.abs(m.y - p.y) < 3);
    if (q) sendRescuer(q, p);
  }
  if (mind.smoke && g.tick > mind.smoke.until) mind.smoke = undefined;
  if (p.hp <= 0 || mind.smoke || g.tick < mind.smokeAt) return;
  const wound = p.recentDamage?.at(-1),
    hurt = wound?.from && g.tick - wound.tick < 60 && p.hp < 60;
  if (!hurt && p.suppression < 0.6 && !p.downed) return;
  // From the last man who hit him, else the nearest enemy any of them sees.
  const threat: Vec | undefined =
    wound?.from && g.tick - wound.tick < 120
      ? wound.from
      : men
          .map((q) => g.players[q.target])
          .filter((q) => q && q.hp > 0)
          .sort((a, b) => dist(a, p) - dist(b, p))[0];
  if (!threat || dist(threat, p) < 10) return;
  const by = nearest((q) => botSmokeAvailable(g, q) && dist(q, p) < 15 && !q.reloadAt);
  if (!by) return;
  const d = dist(threat, p),
    k = Math.min(9, d * 0.4) / d;
  mind.smoke = { by: by.id, at: { x: p.x + (threat.x - p.x) * k, z: p.z + (threat.z - p.z) * k }, until: g.tick + 45 };
  mind.smokeAt = g.tick + sectionRules.smokeTicks;
}

/** The order the key gives now, by what he looks at: the HUD shows it, the press gives it. */
export function orderFor(g: Game, p: Soldier, yaw = p.yaw, pitch = p.pitch): SectionOrder {
  const R = sectionRules,
    eye = { x: p.x, y: p.y + eyeHeightOf(p), z: p.z },
    look = viewDirection(yaw, pitch),
    now = g.sections[p.id]?.order;
  const off = (at: V3) => {
    const x = at.x - eye.x,
      y = at.y - eye.y,
      z = at.z - eye.z,
      l = Math.hypot(x, y, z) || 1;
    return Math.acos(Math.max(-1, Math.min(1, (x * look.x + y * look.y + z * look.z) / l)));
  };
  const toward = (at: Vec) => Math.atan2(at.x - p.x, -(at.z - p.z));
  let gun: { owner: number; seat: V3 } | undefined,
    nearest: number = R.aim;
  for (const e of g.emplacements.values()) {
    if (e.mortar || e.operator !== undefined || e.field?.downUntil !== undefined) continue;
    if (e.team !== p.team && !e.neutral && !e.field) continue;
    const a = dist(e.seat, p) < R.reach ? off({ ...e.at, y: e.at.y + 0.5 }) : Infinity;
    if (a < nearest) [gun, nearest] = [e, a];
  }
  if (gun) {
    if (now?.kind === "gun" && now.gun === gun.owner) return { kind: "form" };
    return { kind: "gun", x: gun.seat.x, z: gun.seat.z, y: gun.seat.y, yaw: toward(gun.seat), gun: gun.owner };
  }
  let flag: (typeof g.sectors)[number] | undefined;
  nearest = R.aim;
  if (g.scoring !== "eliminations")
    for (const s of g.sectors) {
      const d = dist(s, p);
      if (d < 6 || d > R.flagReach || !objectiveOpen(g, s)) continue;
      const a = off({ x: s.x, y: (s.y ?? groundHeight(s.x, s.z, g.map)) + 2.5, z: s.z });
      if (a < nearest) [flag, nearest] = [s, a];
    }
  if (flag) {
    if (now && now.kind !== "form" && now.sector === flag.id) return { kind: "form" };
    const kind = flag.owner === p.team && !flag.contested ? "hold" : "storm";
    return { kind, x: flag.x, z: flag.z, y: flag.y, yaw: toward(flag), sector: flag.id };
  }
  const mark = groundMark(g.map, (a, b) => g.collision.ray(a, b), p, yaw, pitch, R.reach);
  if (!mark || mark.range < 3.5 || (now && now.kind !== "form" && dist(now, mark) < 3)) return { kind: "form" };
  return { kind: "hold", x: mark.x, z: mark.z, y: mark.y, yaw };
}

// What he pointed at may be a wall, a wagon or a roof: the nearest place
// short of it that a man can stand and his men can walk to. Between trenches
// no walk crosses, and they go over the top to it.
function footing(g: Game, p: Soldier, section: Section, mark: V3, yaw: number): V3 {
  const from = [p, ...section.men.map((m) => g.players[m.id])],
    eye = p.y + eyeHeightOf(p),
    range = dist(p, mark),
    crossed = !!frontTrench(g.map, p.team);
  let asked = 0;
  for (let back = 0; back < range - 1 && asked < 6; back += 0.7 + back * 0.15) {
    const k = back / range,
      x = mark.x - Math.sin(yaw) * back,
      z = mark.z + Math.cos(yaw) * back,
      y = supportHeight(x, z, g.map, mark.y + (eye - mark.y) * k + 0.3, 0.45);
    if (bodyBlocked(x, z, y, 0.6, g.map)) continue;
    const at = { x, y, z };
    asked++;
    // undefined: the routes are still being worked out, so let them try it.
    if (routesJoin(at, crossed ? [at] : from, g.map) !== false) return at;
  }
  return spot(p);
}

export function giveOrder(g: Game, p: Soldier) {
  const section = g.sections[p.id];
  if (!section || p.hp <= 0) return;
  const order = orderFor(g, p);
  if (order.kind === "hold" && order.sector === undefined)
    Object.assign(order, footing(g, p, section, { x: order.x, y: order.y!, z: order.z }, order.yaw));
  section.order = order;
  const mind = mindOf(g, p.id);
  mind.unreachable.clear();
  mind.over.clear();
  for (const m of section.men) g.players[m.id].nextThink = 0;
  // The nearest free man raises a hand to it.
  const men = section.men.map((m) => g.players[m.id]).filter((q) => standing(q) && q.target < 0);
  const nearest = men.sort((a, b) => dist(a, p) - dist(b, p))[0];
  section.answer = nearest && { id: nearest.id, tick: g.tick + 6 };
  g.emit({ type: "section", phase: "order", actor: p.id, order: section.order.kind, at: { x: p.x, y: p.y + eyeHeightOf(p), z: p.z } });
}

type Part = { goal: Vec; press: boolean; facing: number; low: boolean; gun?: number; over?: boolean };
const wedge = [
  { side: -2.4, back: 1.8 },
  { side: 2.4, back: 1.8 },
  { side: -4.4, back: 3.8 },
  { side: 4.4, back: 3.8 },
  { side: 0, back: 4.6 },
];
const watch = [-0.6, 0.6, -1.5, 1.5, Math.PI];

// A place `side` and `back` of a point facing `yaw`, where a man can walk to it from there.
function beside(g: Game, at: Vec, yaw: number, side: number, back: number): Vec | undefined {
  const x = at.x + Math.cos(yaw) * side - Math.sin(yaw) * back,
    z = at.z + Math.sin(yaw) * side + Math.cos(yaw) * back,
    y = supportHeight(x, z, g.map, at.y === undefined ? undefined : at.y + 0.5, 0.45),
    to = { x, y, z };
  return !bodyBlocked(x, z, y, 0.35, g.map) && walkSegment(at, to, g.map) ? to : undefined;
}

/** What his section has this bot doing, or undefined to fight on as he would. */
export function sectionPart(g: Game, p: Soldier): Part | undefined {
  const part = placeOf(g, p);
  if (!part) return ridePart(g, p);
  const mind = mindOf(g, sectionOf(g, p.id)!.leader);
  if (!mind.over.has(p.id)) return part;
  return { ...part, ...crossingTo(g.map, p, part.goal), press: true };
}
// In nobody's section, he may still ride along with players who have none.
function ridePart(g: Game, p: Soldier): Part | undefined {
  if (!g.sidecars.list.length || !free(g, p) || sectionOf(g, p.id)) return undefined;
  const goal = alongGoal(g, p);
  return goal && { goal, press: true, facing: p.yaw, low: false };
}
function placeOf(g: Game, p: Soldier): Part | undefined {
  const mine = sectionOf(g, p.id);
  if (!mine || carriedFlag(g, p) || p.downed || p.sidecar !== undefined) return undefined;
  const leader = g.players[mine.leader],
    { order } = mine.section,
    i = mine.place,
    mind = mindOf(g, leader.id);
  if (g.tick < (mind.unreachable.get(p.id) ?? -Infinity)) return undefined;
  if (order.kind === "form") {
    const seat = rideGoal(g, p, rideParty(g, leader, mine.section));
    if (seat) return { goal: seat, press: true, facing: leader.yaw, low: false };
    const d = dist(p, leader);
    if (
      !standing(leader) ||
      g.tick - mind.activeAt > sectionRules.idleTicks ||
      leader.tank !== undefined ||
      leader.aloft ||
      d > sectionRules.far
    )
      return undefined;
    const place = wedge[i % wedge.length];
    const slot = beside(g, leader, mind.heading, place.side, place.back) ?? mind.trail[Math.min(i + 1, mind.trail.length - 1)] ?? spot(p);
    const away = Math.abs(p.y - (slot.y ?? p.y)) > 1.5 ? Infinity : dist(p, slot);
    // Settled near him, they stay put until he moves off.
    const goal = away < sectionRules.there || (away < sectionRules.follow && Math.hypot(p.vx, p.vz) < 0.5) ? spot(p) : slot;
    return { goal, press: d > sectionRules.hurry, facing: leader.yaw + watch[i % watch.length], low: !!leader.crouched || !!leader.prone };
  }
  const ring = beside(g, order, order.yaw, (i - (mine.section.men.length - 1) / 2) * 2.2, i % 2) ?? { x: order.x, y: order.y, z: order.z };
  if (order.kind === "gun") {
    const gun = g.emplacements.get(order.gun!);
    const crew = gun?.operator !== undefined ? gun.operator : nearestMan(g, mine.section, order);
    if (gun && crew === p.id) return { goal: spot(gun.seat), press: true, facing: gun.baseYaw, low: false, gun: gun.owner };
  }
  return {
    goal: ring,
    press: order.kind === "storm" || dist(p, ring) > 25,
    facing: order.yaw + watch[i % watch.length] * 0.5,
    low: order.kind === "hold",
  };
}
function nearestMan(g: Game, section: Section, at: Vec) {
  return section.men
    .map((m) => g.players[m.id])
    .filter(standing)
    .sort((a, b) => dist(a, at) - dist(b, at) || a.id - b.id)[0]?.id;
}

/** No route to where he was sent: over the top to it where there are trenches, or he fights on his own for a while. */
export function sectionUnroutable(g: Game, p: Soldier) {
  const mine = sectionOf(g, p.id);
  if (!mine) return alongUnroutable(g, p);
  const mind = mindOf(g, mine.leader);
  if (frontTrench(g.map, p.team) && !mind.over.has(p.id)) {
    mind.over.add(p.id);
    p.nextThink = g.tick + 1;
  } else {
    mind.over.delete(p.id);
    mind.unreachable.set(p.id, g.tick + 8 * 30);
  }
}
/** He has a route again: out of the trenches' way. */
export function sectionRouted(g: Game, p: Soldier) {
  const mine = sectionOf(g, p.id),
    place = mine && placeOf(g, p),
    mind = mine && mindOf(g, mine.leader);
  if (place && mind!.over.has(p.id) && routesJoin(p, [place.goal], g.map)) mind!.over.delete(p.id);
}

/** The last word on a section man's tick: smoke for his leader, his gun, and which way he watches. */
export function sectionBotCommand(g: Game, p: Soldier, c: Command): Command {
  const mine = sectionOf(g, p.id);
  // In a car he has his seat to see to (src/bot-sidecar.ts).
  if (!mine || p.sidecar !== undefined) return c;
  const smoke = mindOf(g, mine.leader).smoke;
  if (smoke?.by === p.id && botSmokeAvailable(g, p) && !p.mantle && g.tick >= p.throwUntil) {
    p.mode = "Smoke for the leader";
    return { ...c, ...lobSmoke(g.map, p, smoke.at), x: 0, z: 0, fire: false, aim: false, sprint: false, smoke: true };
  }
  const part = sectionPart(g, p);
  if (!part || p.mantle || p.artilleryEvade) return c;
  if (part.over && dist(p, part.goal) > 1.5) {
    crossOpenGround(g, p, c, part.goal);
    p.mode = "Over the top";
    return c;
  }
  const there = dist(p, part.goal) <= 1.2;
  if (part.gun !== undefined && dist(p, part.goal) < 1.6 && p.mountedGun === undefined)
    return { ...c, x: 0, z: 0, sprint: false, fire: false, interact: !p.commandInteractHeld };
  if (!there || p.target >= 0 || c.fire) return c;
  p.mode = "With the section";
  return { ...c, yaw: turnToward(p.yaw, part.facing, 0.06), pitch: 0, crouch: c.crouch || part.low };
}
