// Pointing (the Spot key or the middle mouse button, src/controls.ts): a player
// points at what is under his sights and his squad (src/player-squads.ts) sees
// it. An enemy he can see near the crosshair is marked on that soldier for a
// few seconds, wherever he moves; so is an enemy tank. A wounded comrade or a
// flag is marked as what it is, and anything else is the place the sights rest
// on. The room judges it from the player's own eye, so a mark only ever shows
// what he could see. With the map open he points at a place on that instead.
// Pointing at a squadmate's mark answers it: "I'm going". Wordless: a tick,
// never a voice.
import { flagPosition } from "./ctf";
import { groundHeight, playArea } from "./map";
import { playerSquad } from "./player-squads";
import { rayTanks } from "./tanks";
import { smokeHides } from "./smoke";
import type { Game } from "./simulation";
import type { CollisionWorld, Soldier } from "./sim-types";
import type { V3, Vec } from "./engine/vec";
import { eyeHeightOf } from "./crouch";
import { cloudSight } from "./airship-voyage";
import { fogSight } from "./morning-fog";

/** What a player pointed at: one of these ids, or only the place. */
export type SpotMark = {
  tick: number;
  at: V3;
  enemy?: number;
  tank?: number;
  /** A comrade down and waiting for a dressing. */
  hurt?: number;
  /** A flag, by its place in Game.sectors (or CtfState.flags). */
  flag?: number;
  /** The squadmates who answered. */
  going?: number[];
};
type Sights = Pick<Game, "map" | "players" | "tick" | "smokeClouds"> &
  Partial<Pick<Game, "tanks" | "sectors" | "ctf" | "mission">> & { collision: Pick<CollisionWorld, "ray"> };

export const spotRules = {
  // How far a place can be marked, and an enemy spotted.
  range: 200,
  enemyRange: 150,
  // How near the crosshair an enemy must be, as an angle (radians).
  cone: 0.06,
  // The same for a flag on its pole and for a squadmate's mark being answered.
  flagCone: 0.035,
  answerCone: 0.07,
  // On the map: how near a flag or a squadmate's mark the cursor must be (m).
  mapReach: 8,
  // How long a place mark and an enemy mark last.
  placeTicks: 8 * 30,
  enemyTicks: 6 * 30,
  // One spot per player this often.
  cooldownTicks: 45,
};

type Look = { eye: V3; dir: V3 };
const look = (p: Soldier, yaw: number, pitch: number): Look => ({
  eye: { x: p.x, y: p.y + eyeHeightOf(p), z: p.z },
  dir: { x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) },
});
/** How far at is, and how far off the line of sight as an angle. */
function offSights({ eye, dir }: Look, at: V3) {
  const x = at.x - eye.x,
    y = at.y - eye.y,
    z = at.z - eye.z,
    far = Math.hypot(x, y, z);
  return { far, angle: Math.acos(Math.max(-1, Math.min(1, (x * dir.x + y * dir.y + z * dir.z) / (far || 1)))) };
}

/** What p marks looking along (yaw, pitch), or null when the sights rest on nothing in reach. */
export function spotFrom(g: Sights, p: Soldier, yaw: number, pitch: number): SpotMark | null {
  const { tick } = g,
    sights = look(p, yaw, pitch),
    { eye, dir } = sights;
  // Never one the fog hides.
  const range = Math.min(spotRules.enemyRange, fogSight(g.map, tick, undefined, g.mission?.fog));
  /** The soldier nearest the crosshair whom p can see. */
  const nearest = (wanted: (q: Soldier) => boolean, height: number) => {
    let best: { q: Soldier; angle: number } | undefined;
    for (const q of g.players) {
      if (q === p || q.hp <= 0 || q.tank !== undefined || !wanted(q)) continue;
      const at = { x: q.x, y: q.y + height, z: q.z },
        { far, angle } = offSights(sights, at);
      if (far < 1 || far > Math.min(range, cloudSight(g.map, tick, q))) continue;
      if (angle > spotRules.cone || (best && angle >= best.angle)) continue;
      if (smokeHides(g, eye, at) || g.collision.ray(eye, at) < 0.98) continue;
      best = { q, angle };
    }
    return best?.q;
  };
  const enemy = nearest((q) => q.team !== p.team && !q.coat, 1.2);
  if (enemy) return { tick, at: { x: enemy.x, y: enemy.y, z: enemy.z }, enemy: enemy.id };
  const along = (d: number) => ({ x: eye.x + dir.x * d, y: eye.y + dir.y * d, z: eye.z + dir.z * d });
  const wall = g.collision.ray(eye, along(spotRules.range)) * spotRules.range;
  const hull = rayTanks(g, eye, along(range)),
    tank = hull.tank;
  if (tank && tank.team !== p.team && tank.state !== "wreck" && hull.t * range <= wall && !smokeHides(g, eye, along(hull.t * range)))
    return { tick, at: { x: tank.x, y: tank.y, z: tank.z }, tank: tank.id };
  const hurt = nearest((q) => q.team === p.team && !!q.downed, 0.3);
  if (hurt) return { tick, at: { x: hurt.x, y: hurt.y, z: hurt.z }, hurt: hurt.id };
  // The flag nearest the crosshair, by the cloth on its pole.
  let flag: SpotMark | undefined,
    least = spotRules.flagCone;
  flagSpots(g).forEach((at, i) => {
    if (!at) return;
    const cloth = { x: at.x, y: at.y + 3, z: at.z },
      { far, angle } = offSights(sights, cloth);
    if (
      angle > least ||
      far > Math.min(spotRules.range, fogSight(g.map, tick, undefined, g.mission?.fog)) ||
      g.collision.ray(eye, cloth) < 0.98
    )
      return;
    least = angle;
    flag = { tick, at, flag: i };
  });
  if (flag) return flag;
  return wall < spotRules.range ? { tick, at: along(wall) } : null;
}

/** Where each flag stands, or lies; null for one on a man's back, which would give him away. */
function flagSpots(g: Pick<Sights, "map" | "sectors" | "ctf">): (V3 | null)[] {
  if (g.ctf) return g.ctf.flags.map((f) => (f.state === "carried" ? null : flagPosition(g as Game, f)));
  return (g.sectors ?? []).map((s) => ({ x: s.x, y: s.y ?? groundHeight(s.x, s.z, g.map), z: s.z }));
}

/** What p marks by pointing at a place on his map: a flag there, else the ground. */
export function spotOnMap(g: Pick<Sights, "map" | "tick" | "sectors" | "ctf">, p: Pick<Soldier, "y">, point: Vec): SpotMark | null {
  const { width, depth } = playArea(g.map);
  if (Math.abs(point.x) > width / 2 || Math.abs(point.z) > depth / 2) return null;
  let flag: SpotMark | undefined,
    least = spotRules.mapReach;
  flagSpots(g).forEach((at, i) => {
    const off = at ? Math.hypot(at.x - point.x, at.z - point.z) : Infinity;
    if (off >= least) return;
    least = off;
    flag = { tick: g.tick, at: at!, flag: i };
  });
  // A fort's plan is of the floor he is on.
  return flag ?? { tick: g.tick, at: { x: point.x, y: g.map.fort ? p.y : groundHeight(point.x, point.z, g.map), z: point.z } };
}

/** Whether a mark still shows at tick. */
export const spotShowing = (mark: SpotMark | null | undefined, tick: number): mark is SpotMark =>
  !!mark && tick - mark.tick < (mark.enemy !== undefined || mark.tank !== undefined ? spotRules.enemyTicks : spotRules.placeTicks);

/** Where a mark is now: on the man or the tank it was put on, or null once he is past marking. */
export function spotAt(g: Pick<Game, "players"> & Partial<Pick<Game, "tanks">>, mark: SpotMark): V3 | null {
  const id = mark.enemy ?? mark.hurt;
  if (id !== undefined) {
    const q = g.players[id];
    return q && q.hp > 0 && (mark.hurt === undefined || q.downed) ? q : null;
  }
  if (mark.tank === undefined) return mark.at;
  const tank = g.tanks?.list.find((t) => t.id === mark.tank);
  return tank && tank.state !== "wreck" ? tank : null;
}

/** Whether two marks are on the same man, tank or flag. */
const sameThing = (a: SpotMark, b: SpotMark) =>
  (["enemy", "tank", "hurt", "flag"] as const).some((key) => a[key] !== undefined && a[key] === b[key]);

/**
 * One press: puts p's mark into marks (one a seat), or answers a squadmate's
 * that he points at. point: the place on his map, when he has it open.
 */
export function pointOut(g: Sights, p: Soldier, marks: (SpotMark | null)[], aim: { yaw: number; pitch: number }, point?: Vec) {
  const own = point ? spotOnMap(g, p, point) : spotFrom(g, p, aim.yaw, aim.pitch);
  const sights = look(p, aim.yaw, aim.pitch);
  let answered: number | undefined,
    least = point ? spotRules.mapReach : spotRules.answerCone;
  marks.forEach((mark, seat) => {
    const mate = g.players[seat];
    if (seat === p.id || mate?.team !== p.team || playerSquad(seat) !== playerSquad(p.id) || !spotShowing(mark, g.tick)) return;
    const at = spotAt(g, mark);
    if (!at) return;
    const same = !!own && sameThing(own, mark);
    // Another enemy under his sights is news of its own.
    if (!same && (own?.enemy !== undefined || own?.tank !== undefined)) return;
    const off = same ? 0 : point ? Math.hypot(at.x - point.x, at.z - point.z) : offSights(sights, { ...at, y: at.y + 0.7 }).angle;
    if (off > least) return;
    least = off;
    answered = seat;
  });
  if (answered !== undefined) {
    // A second press on it changes nothing, so an eager one leaves no mark of its own on top.
    const mark = marks[answered]!;
    if (!mark.going?.includes(p.id)) marks[answered] = { ...mark, going: [...(mark.going ?? []), p.id] };
    return;
  }
  const last = marks[p.id];
  if (own && (!last || g.tick - last.tick >= spotRules.cooldownTicks)) marks[p.id] = own;
}
