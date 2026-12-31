// Bots in a machine-gun car on an attack (src/gun-cars.ts): three of a side's
// men take it from where it stands to a flag that is being fought over. It
// stops short of the flag, the passenger gets out and goes in on foot, and
// the gunner covers him from the back. After a while the driver tries another
// flag; with nobody left at the gun he goes home for more men.
//
// A car goes nowhere a soldier can't, and few of the places he can: every
// trench stops it. So its driver plans on the tanks' coarse grid
// (src/tank-routes.ts), a slice a tick, over ground a car can stand on. A
// player's own men ride with him by the rules of src/section-ride.ts; one of
// them at the wheel drives by the rules here.
import { angleDelta } from "./awareness";
import { botWorkRules } from "./ai/scheduler";
import { idle, type Command } from "./command";
import type { Vec } from "./engine/vec";
import { dist } from "./map";
import { objectiveOpen } from "./objective-open";
import { sectionOf } from "./section-roster";
import { free, ridesWithLeader, waitsForParty } from "./section-ride";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { board, carGround, leave, rideOf, seatsFor, seatsOn, shedAt, sidecarRules, toWorld, type Sidecar } from "./sidecar";
import { riderGunnery } from "./bot-sidecar";
import { blockRouteNear, continueTankPlan, routeRules, startTankPlan, type TankPlan } from "./tank-routes";

export const gunCarRules = {
  // Men this near an empty car at home get in; else the next to come back do.
  near: 25,
  home: 12,
  // With a player on the side the car is his to take for this long after it comes up,
  // and for as long as he stands this near it.
  playersTicks: 20 * 30,
  playersReach: 25,
  // It stops this far from a flag, stays this long, and then would sooner go to another.
  stand: 24,
  stayTicks: 20 * 30,
  // Metres to either side that must be clear along a route.
  spare: 0.5,
  // Fresh ground checks a plan may make in a tick (about 15 microseconds each).
  checks: 120,
  // Waypoints this near are passed; round a sharp bend it goes this fast, m/s.
  reach: 3,
  bend: 5,
  cruise: 13,
  // No nearer along its way in this long: the crew get out and walk.
  lostTicks: 20 * 30,
  stuckTicks: 40,
  reverseTicks: 30,
  // With nobody at the wheel this long, the gunner takes it.
  wheelTicks: 2 * 30,
};

interface Drive {
  plan?: TankPlan;
  points: Vec[];
  goal?: Vec;
  flag?: number;
  arrived?: number;
  last?: number;
  slowSince: number;
  reverseUntil: number;
  turn: number;
  best: number;
  bestAt: number;
  noDriver?: number;
}
// Beside the car, never in a snapshot: only where the battle is stepped do bots drive.
const drives = new WeakMap<Sidecar, Drive>();
const fresh = (tick: number): Drive => ({ points: [], slowSince: tick, reverseUntil: 0, turn: 1, best: Infinity, bestAt: tick });
function driveOf(g: Game, b: Sidecar) {
  let d = drives.get(b);
  if (!d) drives.set(b, (d = fresh(g.tick)));
  return d;
}

const crewed = (g: Game) => !!g.offensive && !g.mission && g.sidecars.list.length > 0;
const aboard = (g: Game, b: Sidecar) => seatsOn(b).flatMap((s) => (b.seats[s] === undefined ? [] : [g.players[b.seats[s]!]]));
const playerAboard = (g: Game, b: Sidecar) => aboard(g, b).some((q) => g.humanPlayerIds.includes(q.id));

/** Whether bots may get into this car now. */
function wantsCrew(g: Game, b: Sidecar) {
  const R = gunCarRules;
  if (b.state !== "ready" || Math.abs(b.speed) > 1 || dist(b, b.home) > R.home || playerAboard(g, b)) return false;
  const players = g.humanPlayerIds.map((id) => g.players[id]).filter((q) => q?.team === b.team);
  if (!players.length || b.seats.driver !== undefined) return true;
  return g.tick - b.riddenAt > R.playersTicks && !players.some((q) => q.hp > 0 && dist(q, b) < R.playersReach);
}
// Standing where it covers a flag already, it has let its passenger off and wants no other.
const nextSeat = (g: Game, b: Sidecar, q: Soldier) =>
  seatsFor(g, b, q).find((seat) => seat !== "pillion" || drives.get(b)?.arrived === undefined);

/** A bot that has just come back takes the first free place in his side's car. */
export function crewCarOnRespawn(g: Game, p: Soldier) {
  if (!crewed(g) || p.hp <= 0 || !free(g, p) || sectionOf(g, p.id)) return;
  const b = g.sidecars.list.find((o) => o.team === p.team && wantsCrew(g, o)),
    seat = b && nextSeat(g, b, p);
  if (seat) board(g, b, p, seat);
}

/** Once a tick: the cars' homes move with the attack, and men standing by one get in. */
export function advanceGunCars(g: Game) {
  if (!crewed(g)) return;
  for (const b of g.sidecars.list) {
    const { x, z, yaw } = shedAt(g, b.shed);
    if (b.home.x !== x || b.home.z !== z) b.home = { x, z, yaw };
    if (b.state !== "ready") continue;
    const d = driveOf(g, b);
    // The driver has been hit: the gunner takes the wheel, unless a player is aboard to do it.
    if (b.seats.driver !== undefined || !aboard(g, b).length || playerAboard(g, b)) d.noDriver = undefined;
    else if ((d.noDriver ??= g.tick) + gunCarRules.wheelTicks < g.tick) {
      board(g, b, aboard(g, b)[0], "driver");
      d.noDriver = undefined;
    }
    // Nowhere to be got to from here: everybody out, and the car is fetched home.
    if (g.tick - d.bestAt > gunCarRules.lostTicks && b.seats.driver !== undefined && Math.abs(b.speed) < 1 && !playerAboard(g, b)) {
      for (const q of aboard(g, b)) leave(g, q);
      drives.delete(b);
      continue;
    }
    if (g.tick % 10 || !wantsCrew(g, b)) continue;
    const fit = (q: Soldier) => q.team === b.team && free(g, q) && !sectionOf(g, q.id);
    // As the battle opens the last men of the side have it, as they have the tank.
    const first = g.tick < 60,
      near = first
        ? [...g.players].reverse().find(fit)
        : g.players.filter((q) => fit(q) && dist(q, b) < gunCarRules.near).sort((a, c) => dist(a, b) - dist(c, b) || a.id - c.id)[0],
      seat = near && nextSeat(g, b, near);
    if (seat) board(g, b, near, seat);
  }
}

/** The flag to drive for: one being fought over, near by, and not the one it has just been to. */
function flagFor(g: Game, b: Sidecar, last: number | undefined) {
  let best: number | undefined,
    cost = Infinity;
  g.sectors.forEach((s, i) => {
    if (!objectiveOpen(g, s) || (s.owner === b.team && !s.contested && b.team === g.offensive!.attacker)) return;
    const c = dist(s, b) + (i === last ? 80 : 0) - (s.contested ? 40 : 0);
    if (c < cost) {
      cost = c;
      best = i;
    }
  });
  return best;
}

/** Along the plan in hand, and on with the next one when the goal has changed. */
function route(g: Game, b: Sidecar, d: Drive, goal: Vec, standoff: number) {
  if (!d.goal || dist(d.goal, goal) > 4) {
    d.goal = { x: goal.x, z: goal.z };
    d.points = [];
    d.plan = startTankPlan(b, goal, g.tick, standoff);
    d.best = Infinity;
    d.bestAt = g.tick;
  }
  if (!d.plan) return;
  let checks = 0;
  const done = continueTankPlan(
    g.sidecars,
    d.plan,
    g.tick,
    (x, z, yaw) => (checks++, carGround(g, x, z, yaw, gunCarRules.spare)),
    gunCarRules.checks,
  );
  g.scheduler.charge(g.tick, "tankRoute", checks * botWorkRules.unitsPerTankCheck);
  if (!done) return;
  d.plan = undefined;
  // The planner ends on the goal itself; the car stops where it was let off.
  d.points = done.complete ? done.points.slice(0, standoff ? -1 : undefined) : done.points;
}

/** Follows the route. True once the car stands at its end. */
function follow(g: Game, b: Sidecar, d: Drive, c: Command) {
  const R = gunCarRules,
    pts = d.points;
  if (g.tick < d.reverseUntil) {
    c.drive = { throttle: -1, turn: d.turn };
    return false;
  }
  while (pts.length > 1 && dist(b, pts[0]) < R.reach) pts.shift();
  const next = pts[0];
  if (d.plan || !next || dist(b, next) < R.reach) {
    c.drive = { throttle: Math.abs(b.speed) > 0.4 ? -Math.sign(b.speed) : 0, turn: 0 };
    d.slowSince = d.bestAt = g.tick;
    return !d.plan;
  }
  const heading = Math.atan2(next.x - b.x, b.z - next.z),
    off = angleDelta(b.yaw, heading),
    far = dist(b, next),
    after = pts[1],
    bend = after ? Math.abs(angleDelta(heading, Math.atan2(after.x - next.x, next.z - after.z))) : Math.PI;
  // Slow enough at the next bend, and stopped at the end.
  const there = pts.length === 1 ? 1 : bend > 0.3 ? R.bend : R.cruise,
    most = Math.min(R.cruise, Math.abs(off) > 0.35 ? R.bend : Infinity, Math.sqrt(there ** 2 + sidecarRules.brake * far));
  c.drive = { throttle: b.speed > most + 1 ? -1 : b.speed > most ? 0 : 1, turn: Math.max(-1, Math.min(1, off * 2.2)) };
  let left = far;
  for (let i = 1; i < pts.length; i++) left += dist(pts[i - 1], pts[i]);
  if (left < d.best - 2) {
    d.best = left;
    d.bestAt = g.tick;
  }
  if (Math.abs(b.speed) > 1) d.slowSince = g.tick;
  else if (g.tick - d.slowSince > R.stuckTicks) {
    // Back off, close the step it stuck on, and look for another way.
    d.reverseUntil = d.slowSince = g.tick + R.reverseTicks;
    d.turn = off > 0 ? -1 : 1;
    blockRouteNear(g.sidecars, toWorld(b, sidecarRules.front + routeRules.cell / 2, 0), g.tick);
    d.plan = startTankPlan(b, d.goal!, g.tick, d.flag === undefined ? 0 : gunCarRules.stand);
  }
  return false;
}

/** The man at the wheel. */
function driver(g: Game, p: Soldier, b: Sidecar, c: Command) {
  const R = gunCarRules,
    d = driveOf(g, b),
    led = ridesWithLeader(g, p),
    whistle = g.offensive!.zeroHour?.at ?? 0;
  const stop = (why: string) => {
    c.drive = { throttle: Math.abs(b.speed) > 0.4 ? -Math.sign(b.speed) : 0, turn: 0 };
    d.slowSince = d.bestAt = g.tick;
    p.mode = why;
    return c;
  };
  if (led === false) return stop("Pulling up");
  if (led && waitsForParty(g, p)) return stop("Waiting for the section");
  // Neither side drives into the opening bombardment.
  if (g.tick < whistle) return stop("Waiting for the whistle");
  const gunner = b.seats.gunner !== undefined || playerAboard(g, b);
  if (!gunner) {
    d.flag = d.arrived = undefined;
    // Home, for a man at the gun. Once there he waits for one.
    p.mode = "Back for a crew";
    if (dist(b, b.home) < R.home / 2) return stop("Waiting for a crew");
    route(g, b, d, b.home, 0);
    follow(g, b, d, c);
    return c;
  }
  if (d.flag !== undefined && (!objectiveOpen(g, g.sectors[d.flag]) || (d.arrived !== undefined && g.tick - d.arrived > R.stayTicks))) {
    d.last = d.flag;
    d.flag = d.arrived = undefined;
  }
  d.flag ??= flagFor(g, b, d.last);
  if (d.flag === undefined) return stop("Waiting for orders");
  const flag = g.sectors[d.flag];
  route(g, b, d, flag, R.stand);
  p.mode = `Driving for ${flag.id}`;
  if (follow(g, b, d, c)) {
    if (Math.abs(b.speed) < 1) d.arrived ??= g.tick;
    p.mode = `Covering ${flag.id}`;
  }
  return c;
}

/** Everything a bot in a gun car does; undefined for one who is not in one. */
export function gunCarBotCommand(g: Game, p: Soldier): Command | undefined {
  const ride = p.sidecar !== undefined && crewed(g) ? rideOf(g, p) : undefined;
  if (!ride) return undefined;
  const { bike: b, seat } = ride,
    c = { ...idle(), yaw: p.yaw, pitch: p.pitch };
  if (seat === "driver") {
    c.yaw = b.yaw;
    c.pitch = 0;
    return driver(g, p, b, c);
  }
  riderGunnery(g, p, b, seat, c);
  // The passenger gets out where the car stops for a flag. A player's man stays with him.
  if (seat === "pillion" && ridesWithLeader(g, p) === undefined && !playerAboard(g, b) && drives.get(b)?.arrived !== undefined)
    c.interact = !p.commandInteractHeld;
  return c;
}
