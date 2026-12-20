// Fire plans (artillery plan idea 6): barrages a soldier calls on a whole
// stretch of ground rather than one mark.
//
// - SOS: the defender's red Very light. Every front-line company had its SOS
//   line registered with the guns; the rocket brings a box of shells down on
//   no man's land in front of the line for 20 seconds, on the stretch the
//   caller stands behind.
// - Lifting barrage: the attacker's map call. From the line he picks, the guns
//   walk a band of shells toward the enemy 8 m every 5 seconds, as zero hour's
//   creeping barrage does (src/zero-hour.ts), and his side's bots keep 15 m
//   behind it and never pass it.
//
// Both spend the side's artillery charge and count as its one strike in the
// air. Every shell is a pure function of the plan and its index, as zero
// hour's are, so the batteries (src/artillery-battery.ts) fire ahead of each
// hand-off and every peer plays the same barrage. Map-agnostic: the line and
// the direction of the enemy come from the spawns and the trench lines.
import { artilleryRules, launchShell, teamHasHuman } from "./artillery";
import { beyondPlayArea, dist, playArea } from "./map";
import { teamSpawn } from "./offensive";
import { spawnLineDistance } from "./spawn-front";
import { spawnClearanceOf } from "./zero-hour";
import { auditArtilleryCall } from "./artillery-audit";
import type { Command } from "./command";
import { planLaunchTick, planShells, type FirePlan, type FirePlanKind } from "./fire-plan-shells";
export type { FirePlan, FirePlanKind } from "./fire-plan-shells";
import type { Vec } from "./engine/vec";
import type { Game } from "./simulation";
import type { Soldier, Team } from "./sim-types";

export const firePlanRules = {
  sos: {
    seconds: 20,
    interval: 20,
    // The box: this far in front of the line, this deep, this wide.
    ahead: 14,
    depth: 22,
    half: 26,
  },
  lift: {
    liftMetres: 8,
    liftTicks: 5 * 30,
    lifts: 6,
    // It stands on its last line this long.
    hold: 3 * 30,
    interval: 24,
    depth: 12,
    half: 15,
    // How far behind it the caller's bots keep, and how far either side of
    // its lane they count as following it.
    followGap: 15,
    lane: 10,
  },
  // A side's bots fire their SOS when this many enemies are out in the box.
  botCrowd: 4,
};

const other = (t: Team): Team => (t === "blue" ? "red" : "blue");

// Toward the enemy, from this side's deployment to theirs.
function forward(g: Pick<Game, "map" | "offensive">, team: Team): Vec {
  const a = teamSpawn(g, team),
    b = teamSpawn(g, other(team)),
    l = dist(a, b) || 1;
  return { x: (b.x - a.x) / l, z: (b.z - a.z) / l };
}

// How far along `dir` from the side's spawn its own front line runs (its front
// trench where it has one), or null on open ground.
function frontLine(g: Pick<Game, "map" | "offensive">, team: Team, dir: Vec): number | null {
  const s = teamSpawn(g, team);
  const front = (g.map.terrain?.trenchLines ?? []).filter((l) => l.team === team && l.role === "front").flatMap((l) => l.sections);
  if (!front.length) return null;
  return front.reduce((t, q) => t + ((q.x - s.x) * dir.x + (q.z - s.z) * dir.z) * q.length, 0) / front.reduce((t, q) => t + q.length, 0);
}

// The SOS box a soldier would bring down now: in front of his side's line
// (or of him, out in the open), across the stretch he stands behind.
export function sosFrame(g: Pick<Game, "map" | "offensive">, p: Pick<Soldier, "x" | "z" | "team">) {
  const R = firePlanRules.sos,
    dir = forward(g, p.team),
    s = teamSpawn(g, p.team);
  const mine = (p.x - s.x) * dir.x + (p.z - s.z) * dir.z;
  const line = Math.max(mine, frontLine(g, p.team, dir) ?? mine);
  const along = line + R.ahead - mine;
  return { origin: { x: p.x + dir.x * along, z: p.z + dir.z * along }, dir, half: R.half, depth: R.depth };
}

// The near edge of a plan's band at a tick (metres along from its origin).
export function planBand(plan: FirePlan, tick: number) {
  const lifts = Math.max(0, Math.min(plan.lifts, Math.floor((tick - plan.start) / plan.liftTicks)));
  const near = lifts * plan.liftMetres;
  return { near, far: near + plan.depth };
}

function unit(seed: number, k: number, salt: number) {
  let h = (seed ^ Math.imul(k + 1, 0x9e3779b1) ^ Math.imul(salt, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Where shell k falls, or null where it would fall on a spawn line or off the
// play area (that shell is not fired).
export function planTarget(g: Pick<Game, "map" | "offensive">, plan: FirePlan, k: number): Vec | null {
  const band = planBand(plan, planLaunchTick(plan, k));
  const u = band.near + unit(plan.seed, k, 1) * plan.depth,
    s = (unit(plan.seed, k, 2) - 0.5) * 2 * plan.half;
  const target = {
    x: plan.origin.x + plan.dir.x * u - plan.dir.z * s,
    z: plan.origin.z + plan.dir.z * u + plan.dir.x * s,
  };
  if (beyondPlayArea(target.x, target.z, g.map) > -4) return null;
  for (const team of ["blue", "red"] as const)
    if (spawnLineDistance(g.map, team, target, teamSpawn(g, team)) < spawnClearanceOf(g.map)) return null;
  return target;
}

// Why a fire plan can't be called now, or null.
export function firePlanReason(g: Game, p: Soldier, kind: FirePlanKind, at?: Vec): string | null {
  if (!g.artillery.enabled || g.phase !== "playing" || g.map.artillery === false) return "Artillery unavailable";
  if (teamHasHuman(g, p) && !g.humanPlayerIds.includes(p.id)) return "Artillery is reserved for your team's human player";
  if (p.hp <= 0) return "Redeploy before calling artillery";
  if (kind === "lift" && (!at || !Number.isFinite(at.x) || !Number.isFinite(at.z))) return "Choose where the barrage starts";
  if (kind === "lift" && at) {
    const area = playArea(g.map);
    if (Math.abs(at.x) > area.width / 2 || Math.abs(at.z) > area.depth / 2) return "Choose a sector on the map";
    if (dist(p, at) > artilleryRules.maxRange) return `Start it within ${artilleryRules.maxRange} m of you`;
  }
  if (g.tick < g.artillery.readyAt[p.team]) return "Artillery is reloading";
  if (
    g.artillery.missions.some((m) => m.team === p.team) ||
    g.gas.clouds.some((c) => c.team === p.team && g.tick < c.landAt) ||
    (g.artillery.plans ?? []).some((pl) => pl.team === p.team && g.tick < pl.end)
  )
    return "Fire mission already active";
  return null;
}

// Fire an SOS (at the caller's line) or start a lifting barrage at `at`.
export function requestFirePlan(g: Game, p: Soldier, kind: FirePlanKind, at?: Vec): boolean {
  if (firePlanReason(g, p, kind, at)) return false;
  const flight = artilleryRules.warning - artilleryRules.flightTicks;
  const id = ++g.artillery.missionSequence,
    seed = (g.seed ^ Math.imul(id, 0x2c1b3c6d) ^ g.tick) >>> 0;
  let plan: FirePlan;
  if (kind === "sos") {
    const R = firePlanRules.sos,
      frame = sosFrame(g, p);
    plan = {
      id,
      kind,
      team: p.team,
      actor: p.id,
      calledAt: g.tick,
      start: g.tick + flight,
      end: g.tick + flight + R.seconds * 30,
      interval: R.interval,
      seed,
      fired: 0,
      ...frame,
      liftMetres: 0,
      liftTicks: 1,
      lifts: 0,
      targets: [],
    };
  } else {
    const R = firePlanRules.lift;
    plan = {
      id,
      kind,
      team: p.team,
      actor: p.id,
      calledAt: g.tick,
      start: g.tick + flight,
      end: g.tick + flight + R.lifts * R.liftTicks + R.hold,
      interval: R.interval,
      seed,
      fired: 0,
      origin: { x: at!.x, z: at!.z },
      dir: forward(g, p.team),
      half: R.half,
      depth: R.depth,
      liftMetres: R.liftMetres,
      liftTicks: R.liftTicks,
      lifts: R.lifts,
      targets: [],
    };
  }
  // Every shell's ground, worked out once at the call (so the batteries can
  // read them without the rules that place them).
  plan.targets = Array.from({ length: planShells(plan) }, (_, k) => {
    const t = planTarget(g, plan, k);
    return t ? { x: Math.round(t.x * 10) / 10, z: Math.round(t.z * 10) / 10 } : null;
  });
  (g.artillery.plans ??= []).push(plan);
  g.artillery.readyAt[p.team] = g.tick + artilleryRules.cooldown;
  g.emit({ type: "firePlan", phase: "call", plan: id, kind, actor: p.id, team: p.team, at: { x: p.x, y: p.y, z: p.z }, start: plan.start });
  auditArtilleryCall(g, p.team, { x: plan.origin.x, z: plan.origin.z });
  return true;
}

// Once a tick, before the artillery: hands each plan's shells over on time.
export function advanceFirePlans(g: Game) {
  const plans = g.artillery.plans;
  if (!plans?.length || g.phase !== "playing") return;
  for (const plan of plans) {
    const count = planShells(plan);
    while (plan.fired < count && planLaunchTick(plan, plan.fired) <= g.tick) {
      const target = plan.targets[plan.fired++];
      if (target) launchShell(g, target, plan.id, plan.actor, plan.team, false, false, undefined, plan.kind === "sos" ? "box" : "creep");
    }
  }
  g.artillery.plans = plans.filter((plan) => {
    if (plan.fired < planShells(plan) || g.tick < plan.end + 20) return true;
    g.emit({ type: "firePlan", phase: "end", plan: plan.id, kind: plan.kind, team: plan.team });
    return false;
  });
}

// Where along a lifting barrage a soldier stands: metres along its line from
// the band's near edge now (negative behind it), and whether he is in its lane.
function besideLift(plan: FirePlan, tick: number, at: Vec) {
  const dx = at.x - plan.origin.x,
    dz = at.z - plan.origin.z;
  const u = dx * plan.dir.x + dz * plan.dir.z,
    s = -dx * plan.dir.z + dz * plan.dir.x;
  return { ahead: u - planBand(plan, tick).near, lane: Math.abs(s) <= plan.half + firePlanRules.lift.lane };
}

// Applied to every bot's chosen command: in the lane of his side's lifting
// barrage a bot keeps followGap behind its band and never passes it.
export function liftBotCommand(g: Game, p: Soldier, c: Command): Command {
  const plans = g.artillery.plans;
  if (!plans?.length || p.tank !== undefined) return c;
  for (const plan of plans) {
    if (plan.kind !== "lift" || plan.team !== p.team || g.tick >= plan.end) continue;
    const at = besideLift(plan, g.tick, p);
    if (!at.lane || at.ahead > plan.depth + 4 || at.ahead < -firePlanRules.lift.followGap - 40) continue;
    const limit = -firePlanRules.lift.followGap;
    const forwardMove = c.x * plan.dir.x + c.z * plan.dir.z;
    if (at.ahead > limit + 2) {
      // Ahead of the line he may stand on: back behind it.
      c.x = -plan.dir.x;
      c.z = -plan.dir.z;
      c.sprint = true;
      p.mode = "Falling back behind the barrage";
    } else if (at.ahead >= limit - 0.5 && forwardMove > 0) {
      c.x = 0;
      c.z = 0;
      c.sprint = false;
      c.crouch = true;
      p.mode = "Following the barrage";
    }
    return c;
  }
  return c;
}

// A bot defender's SOS: with no human on his side, a bot near his own line
// fires the Very light when enough of the enemy are out in the box in front.
export function botSosCall(g: Game, p: Soldier): boolean {
  if (!g.artillery.enabled || g.tick < g.artillery.readyAt[p.team] || g.tick % 30 !== (p.id + 15) % 30 || teamHasHuman(g, p)) return false;
  if (p.hp <= 0 || p.downed || p.tank !== undefined || g.map.artillery === false) return false;
  const frame = sosFrame(g, p);
  // He fires it from his own line, not from out in front of it.
  if (dist(p, frame.origin) > firePlanRules.sos.ahead + 8) return false;
  let crowd = 0;
  for (const q of g.players) {
    if (q.hp <= 0 || q.team === p.team || q.tank !== undefined || g.tick < q.protectedUntil) continue;
    const dx = q.x - frame.origin.x,
      dz = q.z - frame.origin.z;
    const u = dx * frame.dir.x + dz * frame.dir.z,
      s = -dx * frame.dir.z + dz * frame.dir.x;
    if (u >= -2 && u <= frame.depth + 2 && Math.abs(s) <= frame.half) crowd++;
  }
  return crowd >= firePlanRules.botCrowd && !firePlanReason(g, p, "sos");
}
