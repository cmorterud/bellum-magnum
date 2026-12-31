// Bots on the sidecar motorcycle (src/sidecar.ts), on capture-the-flag
// orders (src/ctf.ts rideRoles). A raiding party of up to three climbs on at
// the shed. The driver takes them along the road to the enemy's blockhouse
// and stops short of it; the passengers jump off and go in for the flag. The
// driver waits there as the getaway. When a teammate comes out carrying the
// flag he drives to him, the carrier climbs on (src/sidecar.ts lets a carrier
// ride a passenger seat), and the driver runs him home to his own blockhouse,
// where the carrier gets off and walks the last metres to the stand.
//
// The gunner and the passenger keep shooting on the way. The foot soldier's
// aiming waits for its own sight picture to settle, which a bouncing car
// never gives, so riders have their own: the nearest enemy in clear sight,
// the gun or rifle swung onto him at a turning rate, an aim error that
// grows with the car's speed, and bursts from the pedestal gun.
import { fogSight } from "./morning-fog";
import { smokeHides } from "./smoke";
import { angleDelta, turnToward } from "./awareness";
import { eyeHeightOf } from "./crouch";
import { carriedFlag, flagPosition, rideRoleRules } from "./ctf";
import { dist } from "./map";
import type { Vec } from "./engine/vec";
import type { Game } from "./simulation";
import { botAimOffset } from "./bot-aim";
import { botEngagementCap } from "./bot-settings";
import { pathfind } from "./navigation";
import { slideTowards } from "./timber-slides";
import { ridesWithLeader, waitsForParty } from "./section-ride";
import type { Soldier } from "./sim-types";
import type { Command } from "./command";
import { gunAt, rideOf, seatAt, sidecarRules, type SeatName, type Sidecar } from "./sidecar";

export const botSidecarRules = {
  // The motorcycle stops this far from its shed, doesn't stop for the man it
  // is after, and waits for him at the foot of a slide until he is this near it.
  parked: 3,
  ram: 20,
  ambush: 15,
  // The driver stops this far from the enemy's flag and lets his party off.
  dropOff: 24,
  // ... and this far from his own stand with a carrier aboard.
  homeOff: 9,
  // He pulls up this close to a carrier he has come to fetch.
  fetch: 3,
  // ... or to the foot of the slide he is coming down.
  meet: 7,
  // A route is planned again this often, ticks.
  replan: 30,
  // Looking this far along the route for the waypoint to steer at.
  lookahead: 6,
  // Stuck: barely moving with the throttle open this long, he backs off.
  stuckTicks: 45,
  reverseTicks: 30,
  // Metres right of the road's middle.
  keepRight: 1.3,
  // The pedestal gun reaches this far; the passenger's rifle the side's usual range.
  gunRange: 90,
  // Turning onto a target, radians a tick: the gun on its pedestal, a rifle.
  gunTurn: 0.09,
  rifleTurn: 0.075,
  // On target within this, radians, the rider fires.
  onTarget: 0.12,
  // The pedestal gun fires bursts this long out of every this many ticks.
  burst: 15,
  burstPeriod: 30,
  // Aim error grows by this share per m/s of the car's speed.
  speedError: 0.12,
};

// Who each rider has in his sights, and since when.
const riderTargets = new WeakMap<Soldier, { id: number; since: number }>();

/** A rider's own shooting from a moving car. */
export function riderGunnery(g: Game, p: Soldier, b: Sidecar, seat: SeatName, c: Command) {
  const gun = seat === "gunner",
    settings = g.settingsOf(p.team);
  const eye = gun ? gunAt(b) : { x: p.x, y: p.y + eyeHeightOf(p), z: p.z };
  let best: { q: Soldier; at: { x: number; y: number; z: number } } | undefined;
  // From a moving car a rider fires only at the close reach.
  let reach = Math.min(
    gun ? botSidecarRules.gunRange : Math.min(botEngagementCap, settings.engagementRange),
    fogSight(g.map, g.tick, undefined, g.mission?.fog),
  );
  const held = riderTargets.get(p);
  for (const q of g.players) {
    if (q.team === p.team || q.hp <= 0 || q.coat || q.tank !== undefined) continue;
    const d = dist(eye, q);
    // The man already in the sights keeps a little preference.
    const score = held?.id === q.id ? d * 0.8 : d;
    if (score >= reach) continue;
    const at = { x: q.x, y: q.y + (q.prone || q.downed ? 0.25 : q.crouched ? 0.9 : 1.25), z: q.z };
    if (smokeHides(g, eye, at) || g.collision.ray(eye, at) < 0.98) continue;
    best = { q, at };
    reach = score;
  }
  if (!best) {
    riderTargets.delete(p);
    return;
  }
  const since = held?.id === best.q.id ? held.since : g.tick;
  riderTargets.set(p, { id: best.q.id, since });
  const dx = best.at.x - eye.x,
    dz = best.at.z - eye.z;
  const yaw = Math.atan2(dx, -dz),
    pitch = Math.atan2(best.at.y - eye.y, Math.hypot(dx, dz));
  const error = botAimOffset(
    p,
    g.tick,
    settings.aimError * (gun ? 1.35 : 1) * (1 + Math.abs(b.speed) * botSidecarRules.speedError + p.suppression),
  );
  c.yaw = turnToward(p.yaw, yaw + error.yaw, gun ? botSidecarRules.gunTurn : botSidecarRules.rifleTurn);
  c.pitch = p.pitch + Math.max(-0.05, Math.min(0.05, pitch + error.pitch - p.pitch));
  c.aim = !gun;
  const ready = g.tick - since >= settings.reactionTicks && Math.abs(angleDelta(c.yaw, yaw)) < botSidecarRules.onTarget;
  if (gun) {
    c.fire = ready && (g.tick - since) % botSidecarRules.burstPeriod < botSidecarRules.burst;
    p.mode = "Car gun: engaging";
  } else {
    c.reload = p.ammo <= 0 && !p.reloadAt;
    c.fire = ready && !p.triggerHeld && g.tick >= p.nextShot && !p.reloadAt && p.ammo > 0;
    p.mode = "Passenger: firing";
  }
}

interface Drive {
  path: Vec[];
  plannedAt: number;
  goal?: Vec;
  slowSince: number;
  reverseUntil: number;
  turn: number;
  swerveUntil?: number;
}
const drives = new WeakMap<Soldier, Drive>();
// When a passenger found nobody at the bars.
const waiting = new WeakMap<Soldier, number>();

/** The enemy flag a teammate is carrying, and the carrier. */
function teamCarrier(g: Game, team: Soldier["team"]) {
  for (const f of g.ctf?.flags ?? []) {
    if (f.state !== "carried" || f.carrier === null || f.team === team) continue;
    const q = g.players[f.carrier];
    if (q && q.team === team && q.hp > 0) return q;
  }
  return undefined;
}

/** The motorcycle runs down whoever has our flag, or is there when he comes off a slide; then it goes back to its shed. */
function chase(g: Game, b: Sidecar) {
  const ctf = g.ctf!,
    r = botSidecarRules,
    lost = ctf.flags.find((f) => f.team === b.team && (f.state === "carried" || f.state === "dropped"));
  if (!lost) return { at: b.home, stop: r.parked, why: "Back to the shed" };
  if (lost.state === "dropped") return { at: lost.at!, stop: r.fetch, why: "After our flag" };
  const thief = g.players[lost.carrier!];
  const slide = thief.slide?.id;
  if (slide !== undefined && dist(thief, g.map.slides![slide].points.at(-1)!) > r.ambush)
    return { at: g.map.slides![slide].points.at(-1)!, stop: r.meet, why: "To the foot of the slide" };
  return { at: thief, stop: -r.ram, why: "Running the thief down" };
}
/** Whether a man on the motorcycle does better on his feet: the chase is over, or it can get no closer. */
function doneChasing(g: Game, p: Soldier, b: Sidecar, goal: { at: Vec; stop: number; why: string }) {
  if (Math.abs(b.speed) > 1) return false;
  if (goal.why === "Back to the shed" || goal.why === "After our flag") return dist(b, goal.at) < goal.stop + 4;
  const drive = drives.get(p);
  return goal.stop < 0 && dist(b, goal.at) < 25 && !!drive && g.tick < drive.reverseUntil;
}

/** Where a bot driver is taking his machine, and how close he means to get. */
export function driveGoal(g: Game, b: Sidecar): { at: Vec; stop: number; why: string; turnTo?: Vec } | undefined {
  const ctf = g.ctf;
  if (!ctf) return undefined;
  const aboard = (Object.values(b.seats) as number[]).map((id) => g.players[id]);
  const carrier = aboard.find((q) => carriedFlag(g, q));
  if (carrier) return { at: ctf.drops[b.team], stop: botSidecarRules.homeOff, why: "Running the flag home" };
  // With a player behind him he raids, unless our own flag is out.
  const led = b.solo && b.seats.driver !== undefined && ridesWithLeader(g, g.players[b.seats.driver]);
  if (b.solo && !(led && ctf.flags.every((f) => f.team !== b.team || f.state === "home"))) return chase(g, b);
  const fetch = teamCarrier(g, b.team);
  // One who comes home by a slide (src/timber-slides.ts) is met where it ends.
  const slide = fetch && (fetch.slide?.id ?? slideTowards(g.map, fetch, ctf.drops[b.team]));
  if (slide !== undefined) return { at: g.map.slides![slide].points.at(-1)!, stop: botSidecarRules.meet, why: "To the foot of the slide" };
  if (fetch) return { at: fetch, stop: botSidecarRules.fetch, why: "Fetching the carrier" };
  const target = ctf.flags.find((f) => f.team !== b.team && f.state !== "carried");
  const at = target && flagPosition(g, target);
  if (!at) return undefined;
  // With passengers aboard, to the drop-off; empty, wait there as the getaway.
  return { at, stop: botSidecarRules.dropOff, why: "Driving the raid", turnTo: ctf.drops[b.team] };
}

function steer(g: Game, p: Soldier, b: Sidecar, c: Command, goal: { at: Vec; stop: number; turnTo?: Vec }) {
  const r = botSidecarRules;
  let d = drives.get(p);
  if (!d) drives.set(p, (d = { path: [], plannedAt: -1000, slowSince: g.tick, reverseUntil: 0, turn: 1 }));
  const far = dist(b, goal.at);
  // Brake in time: the distance it takes to stop from this speed.
  const braking = (b.speed * b.speed) / (2 * sidecarRules.brake) + 1.5;
  if (far <= goal.stop || (b.speed > 0 && far - goal.stop < braking)) {
    if (Math.abs(b.speed) > 0.4) c.drive = { throttle: -Math.sign(b.speed), turn: 0 };
    else if (goal.turnTo) {
      // Waiting as the getaway: swing round to face the way home, ready to go.
      const off = angleDelta(b.yaw, Math.atan2(goal.turnTo.x - b.x, -(goal.turnTo.z - b.z)));
      c.drive = Math.abs(off) > 0.5 ? { throttle: 0.35, turn: Math.sign(off) } : { throttle: 0, turn: 0 };
    } else c.drive = { throttle: 0, turn: 0 };
    d.slowSince = g.tick;
    return true;
  }
  if (g.tick - d.plannedAt >= r.replan || !d.goal || dist(d.goal, goal.at) > 4) {
    d.plannedAt = g.tick;
    d.goal = { x: goal.at.x, z: goal.at.z };
    d.path = roadRoute(g, b, goal.at) ?? pathfind(b, goal.at, g.map);
  }
  while (d.path.length > 1 && dist(b, d.path[0]) < r.lookahead) d.path.shift();
  const next = d.path[0] && dist(b, d.path[0]) >= 2 ? d.path[0] : goal.at;
  const want = Math.atan2(next.x - b.x, -(next.z - b.z));
  const off = angleDelta(b.yaw, want);
  // Backing off something it ran into: reverse with the bars the other way.
  if (g.tick < d.reverseUntil) {
    c.drive = { throttle: -1, turn: -d.turn };
    return false;
  }
  // ... then pulls away round it, bars held over, before steering for the route again.
  if (g.tick < (d.swerveUntil ?? 0)) {
    c.drive = { throttle: 0.6, turn: d.turn };
    return false;
  }
  const slowing = far < goal.stop + 12;
  // Off the throttle into a bend at speed, or while the tail is out, so the
  // slide (src/sidecar.ts) doesn't carry him into the scenery.
  const bend = (Math.abs(off) > 0.5 && b.speed > 7) || Math.abs(b.slip ?? 0) > 2;
  const throttle = Math.abs(off) > 1.2 ? 0.35 : bend || (slowing && b.speed > 6) ? 0 : 1;
  c.drive = { throttle, turn: Math.max(-1, Math.min(1, off * 2.2)) };
  if (Math.abs(b.speed) > 1.2) d.slowSince = g.tick;
  else if (g.tick - d.slowSince > r.stuckTicks) {
    d.reverseUntil = g.tick + r.reverseTicks;
    // Swing the other way from last time if that didn't clear it.
    d.turn = (d.swerveUntil ?? -1000) > g.tick - 120 ? -d.turn : off >= 0 ? 1 : -1;
    d.swerveUntil = d.reverseUntil + 25;
    d.slowSince = d.swerveUntil;
  }
  return false;
}

// Along the map's road where it has one: from the road point nearest the
// machine to the one nearest the goal, a waypoint every couple of metres.
function roadRoute(g: Game, from: Vec, to: Vec): Vec[] | undefined {
  let best: Vec[] | undefined,
    cost = Infinity;
  for (const street of g.map.streets ?? []) {
    const pts: Vec[] = [];
    for (let i = 1; i < street.points.length; i++) {
      const a = street.points[i - 1],
        c = street.points[i],
        n = Math.max(1, Math.ceil(dist(a, c) / 2));
      for (let k = i === 1 ? 0 : 1; k <= n; k++) pts.push({ x: a.x + (c.x - a.x) * (k / n), z: a.z + (c.z - a.z) * (k / n) });
    }
    const nearest = (p: Vec) => pts.reduce((bi, q, i) => (dist(q, p) < dist(pts[bi], p) ? i : bi), 0);
    const i = nearest(from),
      j = nearest(to);
    const total = dist(from, pts[i]) + dist(to, pts[j]);
    // Only worth it when the road actually goes the way.
    if (total > dist(from, to) * 0.8 || total >= cost) continue;
    cost = total;
    const step = j >= i ? 1 : -1,
      route: Vec[] = [];
    // Keep to the right of the crown, so two machines pass on the bridge.
    for (let k = i; k !== j + step; k += step) {
      const a = pts[Math.max(0, Math.min(pts.length - 1, k - step))],
        c = pts[Math.max(0, Math.min(pts.length - 1, k + step))];
      const len = Math.max(0.01, dist(a, c)),
        fx = (c.x - a.x) / len,
        fz = (c.z - a.z) / len;
      route.push({ x: pts[k].x - fz * botSidecarRules.keepRight, z: pts[k].z + fx * botSidecarRules.keepRight });
    }
    best = route;
  }
  return best;
}

export function sidecarBotCommand(g: Game, p: Soldier, c: Command): Command {
  if (p.hp <= 0 || g.humanPlayerIds.includes(p.id)) return c;
  const ride = rideOf(g, p);
  if (!ride) {
    waiting.delete(p);
    // Sent to a seat: the last steps to it, then Interact.
    const role = g.ctf?.roles[p.id];
    if (role?.kind !== "ride" || role.seat === undefined) return c;
    const b = g.sidecars.list.find((o) => o.id === role.bike && o.state === "ready");
    // Only at the shed: a raider let off at the enemy's door doesn't climb back on.
    if (!b || b.seats[role.seat] !== undefined || dist(b, b.home) > rideRoleRules.shed) return c;
    const at = seatAt(b, role.seat),
      d = dist(p, at);
    if (d < sidecarRules.boardRange - 0.6) {
      Object.assign(c, { x: 0, z: 0, sprint: false });
      c.interact = !p.commandInteractHeld;
    } else if (d < 5) Object.assign(c, { x: (at.x - p.x) / d, z: (at.z - p.z) / d, sprint: true });
    p.mode = "To the motorcycle";
    return c;
  }
  const { bike: b, seat } = ride;
  if (b.seats.driver !== undefined || seat === "driver") waiting.delete(p);
  else if (!waiting.has(p)) waiting.set(p, g.tick);
  const goal = driveGoal(g, b),
    led = ridesWithLeader(g, p);
  if (seat === "driver") {
    c.fire = false;
    c.interact = false;
    // His player has got out, or wants him elsewhere: he pulls up (src/section-ride.ts lets him off).
    if (led === false || (led && waitsForParty(g, p))) {
      c.drive = { throttle: Math.abs(b.speed) > 0.4 ? -Math.sign(b.speed) : 0, turn: 0 };
      p.mode = led ? "Waiting for the section" : "Pulling up";
      return c;
    }
    if (!goal) {
      c.drive = { throttle: 0, turn: 0 };
      return c;
    }
    p.mode = goal.why;
    steer(g, p, b, c, goal);
    if (b.solo && !led && doneChasing(g, p, b, goal)) c.interact = !p.commandInteractHeld;
    return c;
  }
  // Passengers shoot from the car (a carrier's hands are full of flag).
  if (!carriedFlag(g, p)) riderGunnery(g, p, b, seat, c);
  // One of a player's men gets in and out with him (src/section-ride.ts).
  if (led !== undefined) {
    c.interact = false;
    return c;
  }
  // Passengers. A carrier gets off once the machine has stopped by his stand;
  // a raider once it has stopped at the drop-off.
  const stopped = Math.abs(b.speed) < 1;
  const carrying = carriedFlag(g, p);
  const home = g.ctf?.drops[p.team];
  if (carrying && home && stopped && dist(b, home) < botSidecarRules.homeOff + 4) c.interact = !p.commandInteractHeld;
  else if (!carrying && goal?.why === "Driving the raid" && stopped && dist(b, goal.at) < goal.stop + 4)
    c.interact = !p.commandInteractHeld;
  // No driver for a while: off and on foot.
  else if (b.seats.driver === undefined && stopped && g.tick - (waiting.get(p) ?? g.tick) > 8 * 30) c.interact = !p.commandInteractHeld;
  else c.interact = false;
  return c;
}
