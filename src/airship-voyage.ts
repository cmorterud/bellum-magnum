import type { Command } from "./command";
import type { V3, Vec } from "./engine/vec";
import type { MapDefinition } from "./map";
import { factionFor } from "./loadouts";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import type { DamageDetails } from "./combat-history";

// What the airship does while she is fought over (ZeppelinLayout.voyage). She
// lists into cloud, where nobody on her outside sees more than a few metres
// and her loose crates slide across the keel (MapDefinition.rollingStock);
// the gallery amidships burns for a while; and she steers for whichever army
// is ahead. All but the course is read from the match's tick alone, so the
// room and every page have it the same. src/render/airship-voyage.ts draws it.

/** Comes `first` seconds into the match, then every `every`, and lasts `seconds`. */
interface Spell {
  first: number;
  every: number;
  seconds: number;
}
export interface Voyage {
  list: Spell & {
    /** Degrees she leans, one way and then the other. */
    roll: number;
    /** How far a man outside shows in the cloud, metres. */
    sight: number;
  };
  /** The stretch of gallery that burns. */
  fire: Spell & { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number };
}

export const voyageRules = {
  // Seconds for her to lean over, or come back.
  lean: 4,
  // Seconds of smoke before the gallery catches.
  smoke: 6,
  // Seconds the petrol of the mission burns.
  fuel: 45,
  // Hit points a second in the fire.
  burn: 34,
  // Bots go this much farther round rather than through it.
  detour: 12,
  // The flash of a shot carries this much farther in cloud.
  flash: 1.35,
  // Degrees she turns off her drift for a lead of `full` of the score limit, and at the end.
  turn: 50,
  full: 0.3,
  // Points ahead before the crew say which way she is going.
  tell: 15,
};
const perSecond = 30;
const smooth = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

/** Seconds into a spell (negative before the first), and which one it is. */
function spell(s: Spell, seconds: number) {
  const n = Math.max(0, Math.floor((seconds - s.first) / s.every));
  const into = seconds - s.first - n * s.every;
  return { n, into, next: into < 0 ? -into : s.every - into };
}

type Ship = Pick<MapDefinition, "zeppelin">;
/** How far she leans (degrees), and how thick the cloud is round her, 0 to 1. */
export function listAt(map: Ship, tick: number) {
  const v = map.zeppelin?.voyage;
  if (!v) return { roll: 0, cloud: 0 };
  const { n, into } = spell(v.list, tick / perSecond),
    over = smooth(Math.min(into / voyageRules.lean, (v.list.seconds - into) / voyageRules.lean));
  return { roll: over * v.list.roll * (n % 2 ? -1 : 1), cloud: over };
}

/** Out in the air: on the top walk, or on or under the keel. */
export const outsideShip = (map: Ship, p: { y?: number }) =>
  !!map.zeppelin && p.y !== undefined && (p.y > map.zeppelin.levels.top - 0.4 || p.y < map.zeppelin.levels.keel - 1);

/** How far off a man there can be seen. No limit out of the cloud. */
export function cloudSight(map: Ship, tick: number, at: { y?: number; lastShotAt?: number }): number {
  const v = map.zeppelin?.voyage;
  if (!v || !outsideShip(map, at) || listAt(map, tick).cloud < 0.6) return Infinity;
  return at.lastShotAt !== undefined && tick - at.lastShotAt < perSecond ? v.list.sight * voyageRules.flash : v.list.sight;
}

type Aboard = Pick<Game, "map" | "tick" | "mission">;
/** The gallery's fire: smoking before it, alight in it, or neither. A mission lights its own. */
export function galleryFire(g: Aboard): { zone: Voyage["fire"]; alight: boolean; next: number; into: number } | undefined {
  const v = g.map.zeppelin?.voyage;
  if (!v) return undefined;
  if (g.mission) return spiltFuel(v.fire, g.mission.tally, g.tick);
  const { into, next } = spell(v.fire, g.tick / perSecond),
    alight = into >= 0 && into < v.fire.seconds;
  return alight || next <= voyageRules.smoke ? { zone: v.fire, alight, next, into } : undefined;
}
/** Her petrol alight in the keel, from side to side of it, where the party let it run (src/missions/airship-tasks.ts). */
function spiltFuel(fire: Voyage["fire"], tally: Record<string, number>, tick: number) {
  if (tally.blaze === undefined || tally.way) return undefined;
  const into = (tick - tally.blaze) / perSecond,
    zone = { ...fire, seconds: voyageRules.fuel, x0: tally.spill - 3.4, x1: tally.spill + 3.4, z0: -2.4, z1: 2.4, y0: -0.4, y1: 2.6 };
  return into < zone.seconds ? { zone, alight: true, next: 0, into } : undefined;
}
const within = (z: Voyage["fire"], p: Vec, pad = 0) =>
  p.x > z.x0 - pad && p.x < z.x1 + pad && p.z > z.z0 && p.z < z.z1 && (p.y ?? 0) > z.y0 && (p.y ?? 0) < z.y1;

const burning = new WeakMap<object, Voyage["fire"] | undefined>();
/** Whether a straight walk crosses the fire of the match fought on this map. */
export function throughFire(map: MapDefinition, a: Vec, b: Vec): boolean {
  const zone = burning.get(map);
  if (!zone || Math.max(a.x, b.x) < zone.x0 || Math.min(a.x, b.x) > zone.x1) return false;
  for (let k = 0; k <= 1; k += 0.1)
    if (within(zone, { x: a.x + (b.x - a.x) * k, y: (a.y ?? 0) + ((b.y ?? 0) - (a.y ?? 0)) * k, z: a.z + (b.z - a.z) * k }, 0.5))
      return true;
  return false;
}

/** Once a tick: burns whoever is in the fire, and keeps its flames lit. */
export function advanceVoyage(g: Game) {
  const fire = galleryFire(g);
  if (g.map.zeppelin) burning.set(g.map, fire?.zone);
  if (!fire?.alight) return;
  const { zone } = fire,
    middle = (zone.x0 + zone.x1) / 2;
  const cause: DamageDetails = { kind: "burn", weapon: "The burning airship", from: { x: middle, y: zone.y0 + 1, z: 0 } };
  for (const p of g.players) if (p.hp > 0 && within(zone, p)) g.damage(p, voyageRules.burn / perSecond, -1, null, cause);
  if (g.tick % 15 !== 0) return;
  // Low flames along the floor, the length of it in turn.
  const f = g.fires,
    id = ++f.sequence,
    k = (Math.floor(g.tick / 15) * 0.382) % 1,
    left = (zone.seconds - fire.into) * perSecond;
  f.list.push({
    id,
    x: zone.x0 + 0.6 + k * (zone.x1 - zone.x0 - 1.2),
    y: zone.y0 + 0.6,
    z: ((id % 3) - 1) * 0.9,
    object: `gallery-${id}`,
    bornAt: g.tick,
    flamesUntil: g.tick + Math.min(5 * perSecond, left),
    outAt: g.tick + Math.min(7 * perSecond, left + 2 * perSecond),
  });
  while (f.list.length > 14) f.list.shift();
}

/** What a stretch of a bot's route costs over its length for the fire on it, if there is one. */
export function voyageCost(g: Game): ((a: Vec, b: Vec) => number) | undefined {
  const zone = galleryFire(g)?.zone;
  if (!zone) return undefined;
  return (a, b) =>
    within(zone, { x: (a.x + b.x) / 2, y: ((a.y ?? 0) + (b.y ?? 0)) / 2, z: (a.z + b.z) / 2 }, 0.5)
      ? Math.hypot(a.x - b.x, a.z - b.z) * voyageRules.detour
      : 0;
}

/** A bot in the fire runs out of it by the nearer end; one coming to it stops, and looks for another way. */
export function mindTheFire(g: Game, p: Soldier, c: Command) {
  const zone = galleryFire(g)?.zone;
  if (!zone || !within(zone, p, 1.2)) return;
  const out = p.x < (zone.x0 + zone.x1) / 2 ? -1 : 1;
  if (within(zone, p)) {
    c.x = out;
    c.z = Math.max(-0.4, Math.min(0.4, -p.z));
    c.sprint = true;
    c.crouch = c.prone = false;
  } else if (c.x * out < 0) c.x = 0;
  else return;
  p.path = [];
}

/** How far she has turned for France, -1 (for home) to 1. */
export function courseOf(g: Pick<Game, "map" | "scores" | "phase"> & { winner?: string }, limit: number): number {
  if (!g.map.zeppelin?.voyage) return 0;
  const french = factionFor(g.map, "blue") === "french" ? "blue" : "red",
    german = french === "blue" ? "red" : "blue";
  if (g.phase === "ended") return g.winner === french ? 1 : g.winner === german ? -1 : 0;
  return Math.max(-1, Math.min(1, (g.scores[french] - g.scores[german]) / (limit * voyageRules.full)));
}

/** The line on the screen now, if any. */
export function voyageLine(g: Pick<Game, "map" | "tick" | "mission" | "phase" | "localPlayer">): string | undefined {
  const v = g.map.zeppelin?.voyage;
  if (!v || g.phase !== "playing") return;
  const p: V3 | undefined = g.localPlayer,
    fire = galleryFire(g);
  if (fire && !fire.alight) return `FIRE ON THE MIDDLE DECK IN ${Math.ceil(fire.next)}`;
  if (fire && (fire.into < 4 || (p && within(fire.zone, p, 4)))) return `FIRE ON THE ${g.mission ? "LOWER" : "MIDDLE"} DECK · GO ROUND`;
  const list = spell(v.list, g.tick / perSecond);
  if (list.into >= 0 && list.into < 4) return "INTO THE CLOUDS · HOLD ON";
}
