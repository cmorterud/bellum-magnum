// The one thing a player's score buys (src/valour.ts): a turn at the gun of a
// two-seater over the battle, as in Eye in the Sky. His own body leaves the
// ground; the pilot flies him round the enemy nearest him and takes the same
// orders as in the mission (src/gunship.ts); when the time is up he is back
// where he stood, with what he carried. One aeroplane a side at a time.
import type { Command } from "./command";
import { hordeMiddle } from "./horde/middle";
import { equipLoadout } from "./loadouts";
import { bodyBlocked, dist, groundHeight, playArea, supportHeight, type MapDefinition } from "./map";
import { mapTraits } from "./map-traits";
import {
  aboardLook,
  askPilot,
  circleCourse,
  dropBomb,
  gunAloft,
  gunshipRules,
  lieOfTheLand,
  passCourse,
  sitAtGun,
  steer,
  wingInTheWay,
  type Course,
  type Overhead,
  type PilotOrder,
} from "./gunship";
import type { Plane } from "./missions/types";
import { sceneHolds } from "./phase-scenes";
import type { Soldier, Team } from "./sim-types";
import type { Game } from "./simulation";

export const gunnerRules = {
  seconds: 30,
  bombs: 4,
  // She goes round the middle of so many of the enemies nearest the player.
  about: 12,
  // With an enemy this near where he stood, or the place built up or under a tank, he comes back with his side instead.
  clear: 8,
  // Nobody can hurt him for so long after he is back.
  protects: 3 * 30,
};

export interface GunnerTurn {
  id: number;
  actor: number;
  team: Team;
  plane: Plane;
  course: Course;
  bombs: number;
  bombAt: number;
  until: number;
  /** What he had and where he stood; it stays with the simulation (`wireTurn`). */
  kept?: Partial<Soldier>;
}
export type GunnerEvent =
  | { type: "gunner"; phase: "up" | "down"; actor: number; team: Team }
  | { type: "gunner"; phase: "order"; actor: number; team: Team; order: PilotOrder };

/** Under a fort's roof, or already in the sky, there is nothing for her to fly round. */
export const gunnerOffered = (map: MapDefinition) => !map.fort && !map.sky && !map.mission && !mapTraits(map).practice;
export const turnOf = (g: Pick<Game, "gunners">, id: number) => g.gunners.find((t) => t.actor === id);
export const wireTurn = ({ kept: _kept, ...turn }: GunnerTurn): GunnerTurn => turn;
export const secondsLeft = (t: GunnerTurn, tick: number) => Math.max(0, Math.ceil((t.until - tick) / 30));

/** The aeroplane this player rides: a mission's, or the one he has earned. */
export function overheadOf(g: Pick<Game, "gunners" | "mission">, id: number): Overhead | undefined {
  const m = g.mission,
    own = m?.planes?.find((q) => q.side === "ours");
  if (m)
    return own && { plane: own, way: m.eye?.way ?? "round", bombs: m.tally.bombs ?? 0, left: m.tally.plane ?? 100, fire: m.eye?.fire ?? 0 };
  const t = turnOf(g, id);
  return t && { plane: t.plane, way: t.course.way, bombs: t.bombs, left: 100, fire: 0 };
}

/** Why he can't go up just now, whatever he has earned, or null. */
export function gunnerReason(g: Game, p: Soldier): string | null {
  if (g.phase !== "playing" || !gunnerOffered(g.map)) return "Not on this map";
  if (p.hp <= 0 || p.downed) return "Not while you are down";
  if (p.aloft) return "You are at the gun";
  if (p.tank !== undefined || p.sidecar !== undefined || p.mountedGun !== undefined || p.horse) return "Get out first";
  if (g.ctf?.flags.some((f) => f.state === "carried" && f.carrier === p.id)) return "Not with the flag";
  if (p.unarmed || p.plate || p.weapon === "flamethrower" || p.carrying) return "Both hands are full";
  if (p.mantle || p.fall || p.hop || p.melee || p.slide || p.thrown || g.tick < (p.buriedUntil ?? 0) || sceneHolds(g))
    return "Wait a moment";
  if (g.gunners.some((t) => t.team === p.team)) return "Your side's plane is out";
  return null;
}

const keeps = [
  ...([
    "x",
    "y",
    "z",
    "faction",
    "loadout",
    "mastery",
    "fitting",
    "weapon",
    "weaponId",
    "equippedSlot",
    "inventory",
    "ammo",
    "reserve",
  ] as const),
  ...(["barrel", "club", "slung", "scavenged", "periscope"] as const),
];

export function callGunner(g: Game, p: Soldier) {
  const { width, depth } = playArea(g.map),
    foes = g.players
      .filter((q) => q.team !== p.team && q.hp > 0 && !q.aloft && !q.coat)
      .sort((a, b) => dist(a, p) - dist(b, p))
      .slice(0, gunnerRules.about),
    middle = (k: "x" | "z", size: number) =>
      Math.max(-size / 2, Math.min(size / 2, foes.length ? foes.reduce((s, q) => s + q[k], 0) / foes.length : p[k])),
    at = hordeMiddle(g) ?? { x: middle("x", width), z: middle("z", depth) },
    { radius, height, speed } = gunshipRules.round,
    nextLife = p.pendingLoadout,
    // On her round already, over his own side of it.
    from = Math.atan2(p.z - at.z, p.x - at.x),
    x = at.x + Math.cos(from) * radius,
    z = at.z + Math.sin(from) * radius,
    yaw = from + Math.PI,
    plane: Plane = {
      ...{ id: ++g.gunnerSequence, side: "ours", kind: "brisfit", x, y: 0, z, yaw, pitch: 0, roll: 0, turn: 0, at: g.tick },
      ...{ vx: (Math.sin(yaw) * speed) / 30, vy: 0, vz: (-Math.cos(yaw) * speed) / 30 },
    };
  plane.y = Math.max(groundHeight(x, z, g.map) + height, lieOfTheLand(g, plane) + gunshipRules.pass.clear);
  const kept: Partial<Soldier> = {};
  for (const k of keeps) Object.assign(kept, { [k]: p[k] });
  // An enemy's coat comes off as he goes up (src/spy.ts): he lands in his own army's.
  if (p.coat) kept.faction = p.coat.own;
  g.gunners.push({
    ...{ id: plane.id, actor: p.id, team: p.team, plane, bombs: gunnerRules.bombs, bombAt: 0, kept },
    course: { at, way: "round", since: g.tick, held: 1, orderAt: 0 },
    until: g.tick + gunnerRules.seconds * 30,
  });
  // The same gun for every army: the Lewis on its ring.
  p.faction = "british";
  equipLoadout(p, "support");
  p.faction = kept.faction;
  // The class he comes back as stays his own pick, also one he makes up there.
  p.pendingLoadout = nextLife;
  Object.assign(p, {
    reserve: gunshipRules.rounds,
    barrel: { heat: 0, overheated: false },
    slung: undefined,
    throwAction: null,
    throwUntil: g.tick,
  });
  p.dressing = p.tending = p.wireCut = p.mending = p.working = p.bagging = p.spying = undefined;
  p.triggerHeld = p.triggerPressed = false;
  p.aloft = true;
  g.emit({ type: "gunner", phase: "up", actor: p.id, team: p.team });
}

// Back on the ground where he stood, or with his side where that is no place to come back to.
function land(g: Game, t: GunnerTurn) {
  const p = g.players[t.actor];
  g.emit({ type: "gunner", phase: "down", actor: p.id, team: t.team });
  // Fallen or brought back some other way: he has his next life's kit already.
  if (!p.aloft || p.hp <= 0) return;
  Object.assign(p, t.kept, {
    vx: 0,
    vz: 0,
    reloadAt: 0,
    nextShot: g.tick + 15,
    aimSince: -1,
    aimMotion: undefined,
    weaponChange: undefined,
  });
  p.aloft = undefined;
  p.recoilPitch = p.recoilYaw = p.recoilShots = 0;
  p.triggerHeld = true;
  p.triggerPressed = false;
  p.commandInteractHeld = true;
  p.y = supportHeight(p.x, p.z, g.map, p.y + 0.5, 0.3);
  const crowded =
    bodyBlocked(p.x, p.z, p.y, 0.35, g.map) ||
    g.tanks.list.some((q) => dist(q, p) < 5) ||
    (g.crowd?.near(p.x, p.z, gunnerRules.clear) ?? 0) > 0 ||
    g.players.some((q) => q.team !== p.team && q.hp > 0 && !q.aloft && dist(q, p) < gunnerRules.clear);
  if (crowded) g.respawn(p);
  p.protectedUntil = Math.max(p.protectedUntil, g.tick + gunnerRules.protects);
}

/** Every aeroplane a tick on, before anyone moves; those whose time is up put their man down. */
export function advanceGunners(g: Game) {
  if (!g.gunners.length) return;
  const halted = sceneHolds(g);
  g.gunners = g.gunners.filter((t) => {
    const p = g.players[t.actor];
    // While the whole battle holds its breath, so does his clock.
    if (halted) t.until++;
    if (g.tick >= t.until || g.phase !== "playing" || !p.aloft || p.hp <= 0 || !g.humanPlayerIds.includes(p.id)) {
      land(g, t);
      return false;
    }
    const { plane, course: e } = t,
      { height, speed } = gunshipRules[e.way as "round" | "pass" | "high"],
      to = e.way === "pass" ? passCourse(g, plane, e) : { course: circleCourse(plane, e), height };
    steer(g, plane, e, to.course, to.height, speed);
    return true;
  });
}

/** The whole tick of a man at her gun; false for anyone else. */
export function flyGunner(g: Game, p: Soldier, c: Command): boolean {
  const t = p.aloft && turnOf(g, p.id);
  if (!t) return false;
  const look = aboardLook(c);
  sitAtGun(p, t.plane, look);
  p.yaw = look.yaw;
  p.pitch = look.pitch;
  const order = askPilot(g, t.course, p, t.plane, c);
  if (order) g.emit({ type: "gunner", phase: "order", actor: p.id, team: p.team, order });
  if (wingInTheWay(t.plane, look)) c.fire = false;
  gunAloft(g, p, c);
  if (c.grenade && t.bombs > 0 && g.tick >= t.bombAt) {
    t.bombs--;
    t.bombAt = g.tick + gunshipRules.bombEvery;
    dropBomb(g, p, t.plane, look);
  }
  c.x = c.z = 0;
  c.fire = c.aim = c.sprint = false;
  return true;
}
/** Between two whole ticks he goes along with her; his gun and bombs wait for the whole one. */
export function rideHalf(g: Game, p: Soldier): boolean {
  const t = p.aloft && turnOf(g, p.id);
  if (!t) return false;
  p.x += t.plane.vx / 2;
  p.y += t.plane.vy / 2;
  p.z += t.plane.vz / 2;
  return true;
}
