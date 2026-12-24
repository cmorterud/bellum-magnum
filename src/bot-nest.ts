// Bots at a map's nests and waiting weapons (src/map-armoury.ts), on the
// orders capture the flag gives them (src/ctf.ts armouryRoles): a gunner sent
// to a nest takes the last steps to its seat, sits down and fires in bursts at
// whatever comes into his sights, and climbs off once nothing has for a while;
// a soldier sent up to his side's hide takes up the scoped rifle lying there
// and keeps low behind its sandbags.
import { angleDelta } from "./awareness";
import { garrisonNest } from "./bot-garrison";
import { armouryRoleRules, restNest } from "./ctf";
import { mountedGun } from "./emplacements";
import { factionFor, factions } from "./loadouts";
import { climbFor, isNest, perchGoal } from "./map-armoury";
import { dist } from "./map";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import type { Command } from "./command";
import { botHoldsFire } from "./weapon-heat";

export const botNestRules = {
  // With no target this long, a nest's gunner climbs off and rejoins the raid.
  idleTicks: 20 * 30,
  // Bursts: fire for the first part of each cycle.
  burstCycle: 40,
  burstOn: 22,
  // How close a bot must stand to press Interact at a seat or a weapon.
  reach: 1.4,
  // A gunner this far above or below the seat can't sit at it (nearbyGun allows 0.32 m).
  seatLevel: 0.32,
};

const idleSince = new WeakMap<Soldier, number>();
// How far up a roof's steps each climbing bot is: the waypoint it heads for.
const climbing = new WeakMap<Soldier, number>();
export const botClimbRules = {
  // The route hands over to the climb this close to its foot.
  start: 1.6,
  // A waypoint counts as reached this close.
  reached: 0.45,
  // Further than this off the line to the next waypoint, the bot has been knocked off it: back to the route.
  lost: 3,
};

// Up a roof's steps to a gun or weapon (src/roof-climb.ts): from the foot the
// route brought him to, waypoint by waypoint. True while it steers him.
function climbTo(g: Game, p: Soldier, c: Command, at: { x: number; y: number; z: number }): boolean {
  const climb = climbFor(g.map, at);
  if (!climb) {
    climbing.delete(p);
    return false;
  }
  const points = climb.points,
    last = points.length - 1;
  let i = climbing.get(p);
  if (i === undefined) {
    // Already up (or not yet at the foot): nothing to climb.
    if (p.y >= at.y - 0.3 || Math.hypot(points[0].x - p.x, points[0].z - p.z) > botClimbRules.start) return false;
    i = 1;
  }
  while (i < last && Math.hypot(points[i].x - p.x, points[i].z - p.z) < botClimbRules.reached) i++;
  const next = points[i],
    from = points[i - 1];
  const d = Math.hypot(next.x - p.x, next.z - p.z);
  // On the roof, near the spot: the gun's or rifle's own last steps take over.
  if (i === last && d < 1.5) {
    climbing.delete(p);
    return false;
  }
  // Off the steps (shoved, fell): back to the route.
  if (p.y < from.y - 1 || d > Math.hypot(next.x - from.x, next.z - from.z) + botClimbRules.lost) {
    climbing.delete(p);
    return false;
  }
  climbing.set(p, i);
  Object.assign(c, { x: (next.x - p.x) / Math.max(d, 0.01), z: (next.z - p.z) / Math.max(d, 0.01), sprint: false, crouch: false });
  c.yaw = Math.atan2(next.x - p.x, -(next.z - p.z));
  p.mode = "Climbing up";
  return true;
}
export function nestBotCommand(g: Game, p: Soldier, c: Command): Command {
  if (p.hp <= 0 || p.tank !== undefined || g.humanPlayerIds.includes(p.id) || !(g.ctf || g.map.nests?.length)) return c;
  const mounted = mountedGun(g, p);
  const target = g.players.find((q) => q.id === p.target && q.hp > 0);
  if (mounted && isNest(mounted)) {
    p.mode = "Manning gun";
    if (target || !idleSince.has(p)) idleSince.set(p, g.tick);
    const bearing = target ? Math.atan2(target.x - p.x, -(target.z - p.z)) : c.yaw;
    const onTarget = !!target && Math.abs(angleDelta(c.yaw, bearing)) < 0.08;
    c.fire = onTarget && !botHoldsFire(mounted.barrel) && (g.tick + p.id * 7) % botNestRules.burstCycle < botNestRules.burstOn;
    c.reload = mounted.ammo === 0;
    // A garrison keeps its gun while its flag stands (src/bot-garrison.ts).
    const done = g.ctf ? g.tick - idleSince.get(p)! > botNestRules.idleTicks : garrisonNest(g, p) !== mounted.owner;
    if (done) {
      c.fire = false;
      c.interact = !p.commandInteractHeld;
      idleSince.delete(p);
      if (g.ctf) restNest(g, mounted.owner, p.team);
    }
    return c;
  }
  idleSince.delete(p);
  const role = g.ctf?.roles[p.id],
    nest = role?.kind === "man" ? role.nest : garrisonNest(g, p);
  if (nest !== undefined) {
    const gun = g.emplacements.get(nest);
    if (!gun || gun.operator !== undefined) return c;
    if (climbTo(g, p, c, gun.seat) || Math.abs(gun.seat.y - p.y) > botNestRules.seatLevel) return c;
    const d = Math.hypot(gun.seat.x - p.x, gun.seat.z - p.z);
    if (d < botNestRules.reach) {
      Object.assign(c, { x: 0, z: 0, sprint: false });
      c.interact = !p.commandInteractHeld;
      p.mode = "To the gun";
    } else if (d < 6) {
      // The last steps straight in: the route ends at the nearest waypoint.
      Object.assign(c, { x: (gun.seat.x - p.x) / d, z: (gun.seat.z - p.z) / d, sprint: false });
      p.mode = "To the gun";
    }
    return c;
  }
  if (role?.kind === "perch") {
    const spot = perchGoal(g, role.pickup!);
    if (!spot || climbTo(g, p, c, spot)) return c;
    const d = dist(p, spot);
    const holding = p.weaponId === factions[factionFor(g.map, p.team)].scoped && p.equippedSlot !== "sidearm";
    if (!holding) {
      if (d < botNestRules.reach) {
        Object.assign(c, { x: 0, z: 0, sprint: false });
        c.interact = !p.commandInteractHeld;
        p.mode = "Taking the rifle";
      } else if (d < 2.5) {
        Object.assign(c, { x: (spot.x - p.x) / d, z: (spot.z - p.z) / d, sprint: false });
        p.mode = "To the hide";
      }
      return c;
    }
    if (d < armouryRoleRules.perchHold) {
      // On the ridge: stay behind the sandbags and let the rifle work.
      Object.assign(c, { x: 0, z: 0, sprint: false, crouch: !c.aim });
      p.mode = "Holding the ridge";
    } else if (d < 2.5) {
      Object.assign(c, { x: (spot.x - p.x) / d, z: (spot.z - p.z) / d, sprint: false });
      p.mode = "To the hide";
    }
  }
  return c;
}
