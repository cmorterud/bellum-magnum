import { blocked, bodyBlocked, supportHeight, dist, groundHeight, walkSegment, navigationStep, walkWork, type MapDefinition } from "./map";
import type { Vec, V3 } from "./engine/vec";
import { dominationRules, flagContains } from "./domination";
import { angleDelta, turnToward } from "./awareness";
import { buildingUnsafe, heldInOverwatch, squadAnchor, squadContact, squadFeatures, squadOf } from "./squads";
import { storming } from "./ai/storm";
import { cameToTake } from "./ai/wave";
import { hiveSoldier, postRules } from "./ai/targets";
import { villageRoad } from "./ground-surface";
import { botSmokeAvailable, smokeRules } from "./smoke";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import type { Command } from "./command";
import { closeStep, senses } from "./bot-aim";
import { searchWork } from "./engine/nav/search";
import { battlePerformance } from "./engine/battle-performance";
import { houseToClear, roomPost } from "./house-fighting";
import { mapTraits } from "./map-traits";
import { inTheWater } from "./swimming";

// A new post costs up to ten route searches. When a flag falls, a whole side
// wants a new post in the same tick, and those searches ran 100-450 ms in one
// tick (2026-12-09). Once this many graph nodes have gone on new posts in a
// tick (about 25 ms), a soldier keeps the post it has, or stays as it is with
// none, and asks again next tick. Nobody plans past the budget however long
// it has waited: a release after six ticks, and at once for a soldier with
// no post, let two or three 5,000-node searches land in one tick (13,500
// and 16,300 units in the worst ticks of two Gallipoli battles, 8,400 and
// 9,600 with the queue kept; 2026-12-10). Soldiers are served in the same
// order each tick.
// Walk checks count too, five ground samples to a node. Finding the nearest
// route node to a post in a fresh shell hole, where no node can be walked to
// from it, takes some 13,000 samples (25-48 ms); a soldier whose shortlist
// held several such posts spent 100 ms in one replan. Past the budget, a
// soldier stops looking and carries on next tick: the answers it
// found are remembered, so it picks up where it stopped.
export const villageReplanRules = { nodesPerTick: 3000, samplesPerNode: 5 };
const replanCost = () => searchWork.expanded + walkWork.samples / villageReplanRules.samplesPerNode;
const waitingSince = new WeakMap<Soldier, number>();

export interface VillagePlan {
  objective: number;
  goal: Vec;
  approach: Vec | null;
  cover: number;
  capture: boolean;
  until: number;
  revision: number;
  progress: Vec;
  progressAt: number;
  // Set at a window post: the yaw looking out through the window.
  window?: number;
  building?: string;
  // When the plan was made, and when its soldier first stood at the post
  // (hive soldiers commit to a post until they have reached it).
  madeAt?: number;
  reachedAt?: number;
  // The house this soldier is going in to clear (src/house-fighting.ts).
  clears?: string;
  // His place in the line of the flag he defends (src/bot-stand.ts).
  stand?: true;
}
// A deck post aboard an airship is chosen like a ground post, at its own height.
type Post = Vec & { cover: number; capture: boolean; window?: number; building?: string; floor?: string; deck?: boolean; clears?: string };
const catalogs = new WeakMap<MapDefinition, Map<string, { until: number; posts: Post[] }>>();
// Toward the enemy's spawn along x, so a map may put either team on either side.
const forward = (g: Game, p: Soldier) =>
  Math.sign(g.map.spawn[p.team === "blue" ? "red" : "blue"].x - g.map.spawn[p.team].x) || (p.team === "blue" ? 1 : -1);
// Maps whose bots pick individual cover posts around a flag.
export const usesVillageTactics = (map: { id: string }) => !!mapTraits(map).coverPosts;

// The next waypoint of a bot's lane aboard an airship: a third of each team
// climbs to the gallery and a few go over the top to the bomb bay; the rest
// take the keel, every route's shortest. A waypoint counts as passed once the
// bot is on its level and level with it or beyond, toward the enemy.
function laneWaypoint(g: Game, p: Soldier, flag: Vec & { id: string }): Vec | null {
  const lanes = g.map.zeppelin?.lanes[p.team];
  if (!lanes) return null;
  const ahead = forward(g, p),
    third = p.teamIndex % 3;
  // The enemy's slung car: two in three come at it along the catwalk, the rest down his stair.
  const slung = (flag.y ?? 0) < -1;
  const lane = slung
    ? third && flag.x * ahead > 0
      ? lanes.under
      : null
    : third === 1
      ? lanes.gallery
      : third === 2 && flag.id === "C"
        ? lanes.top
        : null;
  return lane?.find((w) => !(Math.abs(p.y - w.y!) < 1.2 && (p.x - w.x) * ahead > -1.5)) ?? null;
}
// Metres to a goal, and a long way when it lies on the floor above or below.
export const walkLeft = (p: Vec & { y: number }, at: Vec) => dist(p, at) + (at.y !== undefined && Math.abs(p.y - at.y) > 2 ? 50 : 0);
const reached = (p: Soldier, at: Vec) => dist(p, at) < 1.5 && (at.y === undefined || Math.abs(p.y - at.y) < 1.2);

// Probe actual geometry toward the opposing approach, or a recently observed
// threat. No hidden enemy position or future artillery plan is consulted.
export function villageCover(g: Game, p: Soldier, at: Vec, observed = false) {
  const y = at.y ?? groundHeight(at.x, at.z, g.map);
  const memory = observed && p.awareness.observed && g.tick - p.awareness.seenAt < 90 ? p.awareness.observed : null;
  const end = memory ?? { x: at.x + forward(g, p) * 7, y: y + 0.65, z: at.z };
  if (dist(at, end) < 1.5) return 0;
  const low = g.collision.ray({ ...at, y: y + 0.65 }, end) < 0.98;
  if (!low) return 0;
  const headEnd = memory ?? { ...end, y: y + 1.65 };
  const high = g.collision.ray({ ...at, y: y + 1.65 }, headEnd) < 0.98;
  return high ? 0.6 : 1;
}

// One defender in `every` (the one at `slot`) garrisons a house by its flag:
// a window post that faces the enemy weighs `pull` metres better to him.
export const garrisonRules = { every: 3, slot: 1, pull: 18 };

// Posts whose live cover is checked when a soldier under fire picks one.
const liveCoverChecks = 16;
export const supportRing = {
  radii: [13, 16, 19],
  directions: 16,
  // Preferred distance from the flag: a defender's post, an outpost on the
  // approach (every third defender), and an attacker's base of fire.
  defend: 7,
  outpost: 15,
  baseOfFire: 16,
};
function posts(g: Game, p: Soldier) {
  let cache = catalogs.get(g.map);
  if (!cache) catalogs.set(g.map, (cache = new Map()));
  const key = `${p.team}:${p.objective}`,
    old = cache.get(key);
  if (old && old.until > g.tick) return old.posts;
  const flag = g.sectors[p.objective],
    found: Post[] = [];
  // Aboard an airship the posts are the deck anchors round the flag: its own
  // floor to capture from, and the bridge or balcony above it for cover.
  // In a fort of several levels they are the anchors on the flag's own.
  const decks = !!g.map.sky || !!g.map.fort;
  if (decks)
    for (const at of g.map.navigationPoints ?? []) {
      if (at.y === undefined || dist(at, flag) > 10 || Math.abs(at.y - (flag.y ?? 0)) > (g.map.fort ? 1.2 : 6)) continue;
      if (found.some((q) => dist(q, at) < 0.9 && Math.abs(q.y! - at.y!) < 1)) continue;
      if (bodyBlocked(at.x, at.z, at.y, 0.6, g.map) || Math.abs(supportHeight(at.x, at.z, g.map, at.y + 0.02, 0.45) - at.y) > 0.1) continue;
      found.push({
        x: at.x,
        z: at.z,
        y: at.y,
        deck: true,
        capture: flagContains(g, { ...at, y: at.y }, flag),
        cover: villageCover(g, p, at),
      });
    }
  // Offset positions include both capture space and a wider supporting perimeter.
  if (!decks)
    for (let dx = -8.4; dx <= 8.5; dx += 2.1)
      for (let dz = -8.4; dz <= 8.5; dz += 2.1) {
        const at = { x: flag.x + dx, z: flag.z + dz };
        if (dist(at, flag) > 10 || blocked(at.x, at.z, 0.7, g.map) || inTheWater(g.map, at)) continue;
        const y = groundHeight(at.x, at.z, g.map);
        if (
          [
            [-0.45, 0],
            [0.45, 0],
            [0, -0.45],
            [0, 0.45],
          ].some(([x, z]) => Math.abs(groundHeight(at.x + x, at.z + z, g.map) - y) > 0.22)
        )
          continue;
        found.push({
          ...at,
          capture: flagContains(g, { ...at, y }, flag),
          cover: villageCover(g, p, at),
        });
      }
  // On open battlefields, an outer ring of fire positions: a base of fire
  // for attackers short of the flag, outposts on the approaches for its
  // defenders (src/bot-contact.ts). Shots are traded from here rather than
  // in a scrum on the flag itself.
  if (g.map.terrain && !g.map.sky && !g.map.fort && !g.ctf)
    for (const r of supportRing.radii)
      for (let i = 0; i < supportRing.directions; i++) {
        const a = ((i + ((r / 3) % 1) * 0.5) * Math.PI * 2) / supportRing.directions;
        const at = { x: flag.x + Math.sin(a) * r, z: flag.z - Math.cos(a) * r };
        if (blocked(at.x, at.z, 0.7, g.map) || inTheWater(g.map, at)) continue;
        const y = groundHeight(at.x, at.z, g.map);
        if (
          [
            [-0.45, 0],
            [0.45, 0],
            [0, -0.45],
            [0, 0.45],
          ].some(([x, z]) => Math.abs(groundHeight(at.x + x, at.z + z, g.map) - y) > 0.22)
        )
          continue;
        found.push({ ...at, capture: false, cover: villageCover(g, p, at) });
      }
  // A kit capture room is too small for the coarse grid alone: its clear
  // navigation anchors give soldiers more distinct spots near the flag.
  for (const building of g.map.buildings ?? []) {
    if (!building.kit || Math.abs(building.x - flag.x) > building.w / 2 || Math.abs(building.z - flag.z) > building.d / 2) continue;
    for (const at of g.map.navigationPoints ?? []) {
      if (
        at.y !== undefined ||
        (!building.held && dist(at, flag) > dominationRules.radius) ||
        Math.abs(at.x - building.x) > building.w / 2 ||
        Math.abs(at.z - building.z) > building.d / 2 ||
        found.some((q) => dist(q, at) < 0.9) ||
        blocked(at.x, at.z, 0.7, g.map)
      )
        continue;
      const y = groundHeight(at.x, at.z, g.map);
      found.push({ x: at.x, z: at.z, capture: flagContains(g, { ...at, y }, flag), cover: villageCover(g, p, at) });
    }
  }
  // Upstairs posts in buildings near the flag (on a deep map a far one is no post for it).
  for (const building of g.map.buildings ?? [])
    for (const at of building.posts) {
      if (
        at.y === undefined ||
        dist(at, flag) > 25 ||
        bodyBlocked(at.x, at.z, at.y, 0.6, g.map) ||
        Math.abs(supportHeight(at.x, at.z, g.map, at.y + 0.02) - at.y) > 0.1
      )
        continue;
      found.push({ ...at, capture: false, cover: villageCover(g, p, at), building: building.id, floor: floorUnder(g, at) });
    }
  // Window firing posts on every floor of kit buildings near the flag.
  for (const building of g.map.buildings ?? []) {
    if (!building.kit || dist(building, flag) > 25) continue;
    for (const w of building.kit.windows) {
      const at = { x: w.x, z: w.z, ...(w.y === undefined ? {} : { y: w.y }) };
      if (
        at.y !== undefined
          ? bodyBlocked(at.x, at.z, at.y, 0.6, g.map) || Math.abs(supportHeight(at.x, at.z, g.map, at.y + 0.02) - at.y) > 0.1
          : blocked(at.x, at.z, 0.65, g.map)
      )
        continue;
      found.push({
        ...at,
        capture: false,
        cover: villageCover(g, p, at),
        window: w.yaw,
        building: building.id,
        ...(at.y === undefined ? {} : { floor: floorUnder(g, at) }),
      });
    }
  }
  cache.set(key, { until: g.tick + 180, posts: found });
  return found;
}

// The upper floor piece a post stands on, so a damaged floor can be avoided.
function floorUnder(g: Game, at: Vec) {
  return g.map.boxes.find(
    (b) =>
      b.walkable &&
      b.architecture?.part === "floor" &&
      Math.abs(at.x - b.x) < b.w / 2 &&
      Math.abs(at.z - b.z) < b.d / 2 &&
      Math.abs((b.baseY ?? 0) + b.h - (at.y ?? 0)) < 0.1,
  )?.id;
}
const weakened = (g: Game, at: Post) =>
  buildingUnsafe(g, at.building) ||
  (!!at.floor && (!!g.map.destruction?.failing?.[at.floor] || (g.map.destruction?.objects[at.floor]?.stage ?? 0) > 0));

// Spread computer-controlled lives behind all three entrances. Human spawn
// remains unchanged. These are individual routes, not synchronized squads.
export function villageSpawn(g: Game, p: Soldier): Vec | null {
  // Maps with forward deployment points keep the spawn grid and their own points.
  if (!usesVillageTactics(g.map) || g.map.deployments || g.humanPlayerIds.includes(p.id)) return null;
  const routes = g.map.terrain?.communicationRoutes?.filter((r) => r.team === p.team) ?? [];
  if (!routes.length) return null;
  const entrance = routes[p.teamIndex % routes.length].entrance;
  const slot = Math.floor(p.teamIndex / routes.length),
    side = -forward(g, p);
  return {
    x: entrance.x + side * ((g.map.buildings ? 7 : 15) + ((slot % 4) - 1.5) * 1.8),
    z: entrance.z + (Math.floor(slot / 4) - 1.5) * 1.8,
  };
}

export function planVillageMove(g: Game, p: Soldier, route: (a: Vec, b: Vec) => Vec[]) {
  const old = p.villagePlan;
  if (old && dist(p, old.progress) > 0.65) {
    old.progress = { x: p.x, z: p.z };
    old.progressAt = g.tick;
  }
  // A hive soldier commits to his post (src/ai/targets.ts postRules): the
  // replan timer waits until he has stood there a while or the walk has run
  // far too long, and stopping to fire on the way is not being stuck.
  const hive = postRules.commit && hiveSoldier(g, p);
  if (hive && old && old.reachedAt === undefined && walkLeft(p, old.goal) < 1.2) {
    old.reachedAt = g.tick;
    old.until = Math.max(old.until, g.tick + postRules.dwellTicks);
  }
  // Nor is holding to cover the half of the squad that is moving.
  if (hive && old && g.tick - (heldInOverwatch.get(p) ?? -Infinity) < postRules.firedWithin) old.progressAt = g.tick;
  const fighting = hive && g.tick - p.lastShotAt < postRules.firedWithin;
  const stalled = !!old && walkLeft(p, old.goal) > 1.2 && g.tick - old.progressAt >= 90 && !fighting;
  const expired =
    !!old && old.until <= g.tick && (!hive || old.reachedAt !== undefined || g.tick - (old.madeAt ?? 0) > postRules.travelTicks);
  const unsafe = !!old && p.suppression > 0.3 && !villageCover(g, p, old.goal, true);
  const invalid =
    !!old &&
    ((old.goal.y !== undefined
      ? bodyBlocked(old.goal.x, old.goal.z, old.goal.y, 0.65, g.map) ||
        Math.abs(supportHeight(old.goal.x, old.goal.z, g.map, old.goal.y + 0.02) - old.goal.y) > 0.1
      : blocked(old.goal.x, old.goal.z, 0.65, g.map)) ||
      (old.revision !== g.map.destruction!.revision && old.cover > villageCover(g, p, old.goal) + 0.1));
  // His squad has found an enemy in a house and wants another man to go in.
  const house = old?.clears || old?.capture ? undefined : houseToClear(g, p);
  const due = !!house || !old || old.objective !== p.objective || expired || stalled || unsafe || invalid;
  // This tick's replan work so far, kept by the side's one scheduler.
  const spent = g.scheduler.used(g.tick, "villageReplan");
  const waiting = waitingSince.get(p);
  const deferred = due && spent >= villageReplanRules.nodesPerTick;
  if (deferred) {
    if (waiting === undefined) waitingSince.set(p, g.tick);
    battlePerformance.count("villageReplansDeferred");
  } else waitingSince.delete(p);
  const searched = replanCost();
  let stopped = false;
  if (due && !deferred) {
    if (invalid) catalogs.get(g.map)?.delete(`${p.team}:${p.objective}`);
    const flag = g.sectors[p.objective];
    const allies = g.players.filter((q) => q !== p && q.hp > 0 && q.team === p.team);
    const reserved = allies.filter((q) => q.villagePlan?.objective === p.objective);
    // A contested flag the team holds keeps one man in its circle to hold it;
    // the rest clear it by fire from the posts round it, rather than piling
    // in to shoot it out with the attackers on the flag.
    const holdingIn = flag.owner === p.team && flag.contested && !g.ctf;
    const capture =
      p.weapon !== "machineGun" &&
      (flag.owner !== p.team || flag.contested) &&
      // Every soldier of a storm or a wave that has gone makes for the flag itself
      // (src/ai/storm.ts, src/ai/wave.ts); otherwise a few take it under the rest's fire.
      (storming(g, p, squadOf(g, p)) ||
        cameToTake(g, p) ||
        reserved.filter((q) => q.villagePlan!.capture).length < (holdingIn ? 1 : flag.contested && !g.ctf ? 2 : 3));
    const manorPost = !!g.map.buildings && !g.map.sky && !capture && p.teamIndex % 11 === 4;
    const tactics = !!g.tactics && squadFeatures.windows;
    // Threat direction for window choice: a squad sighting, or the enemy side.
    const contact = tactics ? squadContact(g, p) : null;
    const threatYaw = contact ? Math.atan2(contact.x - flag.x, flag.z - contact.z) : Math.atan2(forward(g, p), 0);
    // Defenders hold the approaches: posts on the side the enemy comes from.
    // Attackers under fire send a flanker or two round the side.
    const defending = flag.owner === p.team;
    const flanker = !defending && !!contact && !g.ctf && p.teamIndex % 5 === 3;
    // A garrison: some of a held flag's defenders man the windows of the
    // houses round it rather than the open ground, one man to a window. Not
    // at a home flag by the spawn, where the men are meant to move out.
    const garrison = defending && tactics && !capture && !g.ctf && !flag.home && p.teamIndex % garrisonRules.every === garrisonRules.slot;
    // How far out this soldier wants its post. Attackers short of a held
    // flag hang back as a base of fire on their own side of it.
    const ring = !!g.map.terrain && !g.map.sky && !g.map.fort && !g.ctf;
    const held = !!flag.owner && !defending;
    const want = !ring ? 7 : defending ? supportRing.defend : held || contact ? supportRing.baseOfFire : 7;
    const homeYaw = Math.atan2(p.x - flag.x, flag.z - p.z);
    const anchor = tactics ? squadAnchor(g, p) : undefined;
    const spots: number[] = [];
    for (const q of allies) {
      const at = q.villagePlan?.goal ?? q;
      spots.push(at.x, at.z);
    }
    const taken = (at: Post) => allies.some((q) => q.villagePlan?.window !== undefined && dist(q.villagePlan.goal, at) < 0.6);
    // How much cover counts in his choice: his side's fieldcraft.
    const cover = senses(g, p).coverSense;
    const candidates = posts(g, p)
      .filter((at) => manorPost || at.y === undefined || at.deck || (tactics && !capture && at.window !== undefined))
      .filter(
        (at) =>
          !tactics ||
          ((at.y === undefined || at.deck) && at.window === undefined) ||
          (!weakened(g, at) && !(at.window !== undefined && taken(at))),
      )
      .filter((at) => tactics || at.window === undefined)
      .map((at, index) => {
        const distance = dist(at, flag);
        // Allies' posts (or feet) within 2.4 m crowd a post; most are far, so
        // test the square first.
        let crowd = 0;
        for (let i = 0; i < spots.length; i += 2) {
          const dx = at.x - spots[i],
            dz = at.z - spots[i + 1],
            d2 = dx * dx + dz * dz;
          if (d2 < 5.76) crowd += (2.4 - Math.sqrt(d2)) * 8;
        }
        const knownCover = at.cover;
        // One defender per window; windows facing the threat first.
        const facing = at.window === undefined ? 0 : Math.cos(angleDelta(at.window, threatYaw));
        const bearing = distance > 1 ? angleDelta(Math.atan2(at.x - flag.x, flag.z - at.z), threatYaw) : 0;
        const approach =
          capture || distance <= 1
            ? 0
            : flanker
              ? -5 * Math.abs(Math.sin(bearing))
              : defending && ring
                ? -4 * Math.cos(bearing)
                : want > 7
                  ? -4 * Math.cos(angleDelta(Math.atan2(at.x - flag.x, flag.z - at.z), homeYaw))
                  : 0;
        return {
          at,
          index,
          score:
            (at.window !== undefined ? (facing > -0.2 ? -8 - 12 * Math.max(0, facing) - (garrison ? garrisonRules.pull : 0) : 20) : 0) +
            (anchor ? Math.max(0, dist(at, anchor) - 8) * 1.5 : 0) +
            (manorPost && at.y !== undefined ? -45 : 0) +
            crowd +
            approach +
            // Only the men taking the flag stand in its circle.
            (ring && !capture && distance < dominationRules.radius + 0.5 ? 12 : 0) +
            dist(p, at) * 0.12 -
            knownCover * 11 * cover +
            (capture ? (at.capture ? 0 : 35) : manorPost ? 0 : Math.abs(distance - want) * 0.8) +
            (stalled && old && dist(at, old.goal) < 3 ? 15 : 0) +
            // Stable individual preference breaks ties without combat RNG.
            ((index * 17 + p.id * 13) % 23) * 0.035,
        };
      })
      .sort((a, b) => a.score - b.score || a.index - b.index);
    // Under fire, the cover a post gives against where shots are coming
    // from now counts instead of its catalogued cover: checked for the best
    // few only, as each check casts rays.
    if (p.suppression > 0.2) {
      for (const c of candidates.slice(0, liveCoverChecks)) c.score += (c.at.cover - villageCover(g, p, c.at, true)) * 11 * cover;
      candidates.sort((a, b) => a.score - b.score || a.index - b.index);
    }
    let chosen: Post | undefined;
    let path: Vec[] = [];
    let approach: Vec | null = null;
    const routes = g.map.terrain?.communicationRoutes?.filter((r) => r.team === p.team) ?? [];
    const lane = routes[p.teamIndex % Math.max(1, routes.length)];
    if (lane) {
      const end = lane.points.at(-1)!;
      const exit = { x: end.x + forward(g, p) * 9.3, z: end.z };
      // Not for a flag behind its end: he would run past the flag to the front, and back. The big
      // Verdun's defence still does, since its attack is balanced with that.
      const behind = (!g.offensive || g.map.offensive?.straightBack) && (exit.x - flag.x) * forward(g, p) > 8;
      if (!behind && (exit.x - p.x) * forward(g, p) > 3 && !blocked(exit.x, exit.z, 0.7, g.map)) approach = exit;
    }
    const waypoint = !stalled && !unsafe && p.suppression < 0.28 ? laneWaypoint(g, p, flag) : null;
    if (waypoint) approach = waypoint;
    if (g.map.fort && !stalled && !unsafe && p.suppression < 0.28) {
      // Most go straight down the galleries; a few making for the other side's
      // flag there cross the open yard instead, then resume ordinary cover play.
      const { yard } = g.map.fort.approach,
        flank =
          flag.home && flag.home !== p.team && p.teamIndex % 4 === 2 && Math.abs(p.y - yard.y!) < 1 && Math.abs((flag.y ?? 0) - yard.y!) < 1
            ? yard
            : null;
      if (flank && (p.x * forward(g, p) < -15 || (old?.approach === flank && dist(p, flank) > 1.5))) approach = flank;
    }
    const room = house && roomPost(g, house.building, house.at);
    if (room) candidates.unshift({ at: { ...room, cover: 0, capture: false, clears: house.building }, index: -1, score: -100 });
    // Reachability matters more than a cover score. Only a bounded shortlist
    // needs full A*: the shared catalog uses cheap footprint/height checks.
    for (const { at } of candidates.slice(0, 10)) {
      if (spent + replanCost() - searched >= villageReplanRules.nodesPerTick) {
        stopped = true;
        break;
      }
      if (at.y !== undefined ? bodyBlocked(at.x, at.z, at.y, 0.65, g.map) : blocked(at.x, at.z, 0.65, g.map)) continue;
      if (capture && !at.clears && !flagContains(g, { ...at, y: at.y ?? groundHeight(at.x, at.z, g.map) }, flag)) continue;
      const candidateRoute = route(approach ?? p, at);
      if (!candidateRoute.length) continue;
      chosen = at;
      path = candidateRoute;
      break;
    }
    if (stopped) {
      waitingSince.set(p, waiting ?? g.tick);
      battlePerformance.count("villageReplansDeferred");
    } else if (chosen) {
      p.villagePlan = {
        objective: p.objective,
        goal: { x: chosen.x, z: chosen.z, ...(chosen.y === undefined ? {} : { y: chosen.y }) },
        approach,
        capture: chosen.capture,
        cover: villageCover(g, p, chosen),
        until: g.tick + 180 + (p.id % 31),
        revision: g.map.destruction!.revision,
        progress: { x: p.x, z: p.z },
        progressAt: g.tick,
        madeAt: g.tick,
        ...(chosen.clears ? { clears: chosen.clears } : {}),
        ...(chosen.window === undefined ? {} : { window: chosen.window, building: chosen.building }),
      };
      g.emit({
        type: "botPosition",
        actor: p.id,
        objective: flag.id,
        goal: { ...p.villagePlan.goal },
        cover: p.villagePlan.cover,
        capture: p.villagePlan.capture,
        reason: !old
          ? "deploy"
          : old.objective !== p.objective
            ? "objective"
            : stalled
              ? "stuck"
              : invalid
                ? "coverLost"
                : unsafe
                  ? "underFire"
                  : "reposition",
      });
      p.path = approach ? route(p, approach) : path;
      if (approach && !p.path.length) {
        p.villagePlan.approach = null;
        p.path = route(p, chosen);
      }
    } else {
      p.villagePlan = null;
      p.path = route(p, flag);
    }
    g.scheduler.charge(g.tick, "villageReplan", replanCost() - searched);
  }
  if (old && (!due || deferred || stopped)) {
    old.revision = g.map.destruction!.revision;
    // Aboard an airship, drop a lane waypoint as soon as it is passed: a bot
    // that reached the gallery by another stair must not walk back to it.
    if (old.approach && g.map.zeppelin) {
      const next = laneWaypoint(g, p, g.sectors[old.objective]);
      if (next !== old.approach) {
        old.approach = next;
        p.path = [];
      }
    }
    if (old.approach && reached(p, old.approach)) {
      // Carry on to the lane's next waypoint, if it has one.
      old.approach = laneWaypoint(g, p, g.sectors[old.objective]);
      p.path = [];
    }
    const destination = old.approach ?? old.goal;
    // See closeStep (src/bot-aim.ts).
    if (!p.path.length || (!closeStep(g, p, p.path[0]) && !navigationStep(p, p.path[0], g.map))) p.path = route(p, destination);
  }
}

// On his way to a post a man stops running to fight an enemy within this:
// farther off when he is out to take a flag than when he has one to get back
// to. At 22 m, or at 12 for both, attacks stalled: they took 0 of 12 battles on
// Gallipoli where they had taken 6 (2026-12-31).
export const steeringRules = { attacker: 12, defender: 7 };
export function villageSteering(
  g: Game,
  p: Soldier,
  c: Command,
  targetDistance: number,
  // Holding under contact (src/bot-contact.ts): stay put and keep firing.
  holding = false,
) {
  const plan = p.villagePlan;
  if (!plan) return;
  const relocating = walkLeft(p, plan.goal) > 1.4 && !holding;
  if (relocating && targetDistance > (g.sectors[p.objective]?.owner === p.team ? steeringRules.defender : steeringRules.attacker)) {
    c.aim = false;
    c.sprint = dist(p, plan.goal) > 3 && p.suppression < 0.3;
    if (c.sprint) c.fire = false;
    p.mode = "Moving to cover";
  }
  const length = Math.hypot(c.x, c.z);
  if (length > 0.1) {
    const dx = c.x / length,
      dz = c.z / length;
    let steer = 0;
    for (const q of g.players) {
      if (q === p || q.hp <= 0 || q.team !== p.team || Math.abs(q.y - p.y) > 1.8) continue;
      const x = q.x - p.x,
        z = q.z - p.z;
      if (Math.abs(x) > 2.6 || Math.abs(z) > 2.6) continue;
      const d = Math.hypot(x, z);
      if (d < 0.01 || d > 2.6) continue;
      // Anticipate friends ahead, and give each pair a consistent passing side.
      if (x * dx + z * dz > 0 && Math.abs(x * dz - z * dx) < 1.1)
        steer += (q.vx * dx + q.vz * dz < -0.4 ? 1 : p.id < q.id ? 1 : -1) * (2.6 - d) * 0.55;
      if (d < 1.5) {
        c.x -= (x / d) * (1.5 - d) * 0.7;
        c.z -= (z / d) * (1.5 - d) * 0.7;
      }
    }
    const side = {
      x: p.x - dz * Math.sign(steer) * 0.8,
      z: p.z + dx * Math.sign(steer) * 0.8,
    };
    if (Math.abs(steer) > 0.05 && walkSegment(p, side, g.map)) {
      c.x -= dz * Math.max(-0.7, Math.min(0.7, steer));
      c.z += dx * Math.max(-0.7, Math.min(0.7, steer));
    }
  }
  if (plan.window !== undefined && dist(p, plan.goal) < 1.5) {
    // Stand to fire through the window; step back from it to reload or when
    // rounds are cracking past.
    const back = !!p.reloadAt || c.reload || p.suppression > 0.35;
    const out = { x: Math.sin(plan.window), z: -Math.cos(plan.window) };
    const spot = back ? { x: plan.goal.x - out.x * 0.8, z: plan.goal.z - out.z * 0.8 } : plan.goal;
    const d = Math.hypot(spot.x - p.x, spot.z - p.z);
    if (d > 0.2) {
      c.x = (spot.x - p.x) / d;
      c.z = (spot.z - p.z) / d;
      c.sprint = false;
    } else c.x = c.z = 0;
    c.crouch = back;
    if (p.target < 0 && !["Searching", "Listening", "Watching contact", "Suppressing"].includes(p.mode))
      c.yaw = turnToward(p.yaw, plan.window, 0.06);
    if (back || p.target < 0) p.mode = back ? "Clear of window" : "Window post";
    return;
  }
  const protectedPost = walkLeft(p, plan.goal) < 1.5 && villageCover(g, p, p) > 0.8;
  if (protectedPost) {
    c.crouch = !!p.reloadAt || c.reload || p.suppression > 0.2 || p.target < 0 || (g.tick + p.id * 11) % 90 < 30;
    p.mode = c.crouch ? "Sheltering" : "Covering approach";
  }
}

export function screenCrossing(g: Game, p: Soldier, c: Command, objective: Vec) {
  if (
    !g.map.terrain ||
    // Riflemen and assault men: both have a hand for the canister.
    (p.weapon !== "serviceRifle" && p.weapon !== "rifle") ||
    p.id % 8 !== 0 ||
    !botSmokeAvailable(g, p) ||
    p.reloadAt ||
    g.tick < p.nextGrenade ||
    g.tick < p.throwUntil ||
    g.tick < p.staggerUntil ||
    p.crouched ||
    c.crouch ||
    p.mantle ||
    p.hop ||
    p.fall ||
    p.melee
  )
    return;

  const dx = objective.x - p.x,
    dz = objective.z - p.z;
  if (c.x * dx + c.z * dz <= 1) return;
  const yaw = Math.atan2(dx, -dz);
  // Use existing observations and suppression to decide if the crossing needs smoke.
  const seen = p.awareness.observed;
  const threatAhead =
    seen &&
    g.tick - p.awareness.seenAt < 60 &&
    dist(p, seen) > 8 &&
    Math.abs(angleDelta(yaw, Math.atan2(seen.x - p.x, p.z - seen.z))) < 0.8;
  if (p.suppression < 0.16 && !threatAhead) return;

  const atCrossing = g.map.streets
    ? Math.abs(dx) > 12 &&
      p.y < groundHeight(p.x, p.z, g.map) + 0.25 &&
      (villageRoad(g.map, p.x, p.z) > 0.65 || villageRoad(g.map, p.x + Math.sign(dx) * 3, p.z) > 0.65)
    : Math.abs(p.x) > 6 && Math.abs(p.x) < 19 && p.x * objective.x < 0;
  if (!atCrossing) return;

  const ahead = { x: p.x + Math.sin(yaw) * 12, z: p.z - Math.cos(yaw) * 12 };
  const nearCrossing = (at: V3) => Math.abs(at.y - p.y) < 4 && (dist(p, at) < 12 || dist(ahead, at) < 10);
  if (
    g.grenades.some((grenade) => grenade.kind === "smoke" && nearCrossing(grenade)) ||
    g.smokeClouds.some((cloud) => cloud.expiresAt - g.tick > smokeRules.fade && nearCrossing(cloud))
  )
    return;

  c.smoke = true;
  c.fire = c.reload = c.aim = c.sprint = false;
  c.yaw = yaw;
  c.pitch = 0.38;
  p.mode = "Screening the crossing";
}
