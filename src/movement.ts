import { boundaryRules } from "./boundary";
import type { Command } from "./command";
import { dashBlocked, dashVelocity } from "./dash";
import { changingStance, proneRules, crouchRules } from "./crouch";
import { downedRules } from "./downed";
import { monotoneCubic, smooth, type V3, wrapAngle } from "./engine/vec";
import { lmgStride } from "./lmg-rules";
import { groundHeight, inWire, mantleRoute, supportHeight } from "./map";
import type { CollisionWorld, Mantle, Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { heldFitting } from "./weapons";
import { stretcherRules } from "./stretcher";
import { armoured, ironRules } from "./iron-rules";
import { shoveVelocity } from "./shove";
import { swimming, swimRules } from "./swimming";
import { rainPace, floodAt, floodPace } from "./weather";

// The crossing part of a vault, and the tucked body's height above its root.
export const vaultTuck = { from: 0.25, to: 0.85, height: 1.3 };
export const hopGravity = 16;
// Apex of a Space hop above its takeoff, in meters: 50% above the original 0.45 m.
export const hopHeight = 0.68;
export const hopSpeed = Math.sqrt(2 * hopGravity * hopHeight);
export const mantleProgress = (m: Mantle, tick: number) => Math.max(0, Math.min(1, (tick - m.startTick) / (m.endTick - m.startTick)));
// Root height represents a standing base. Tucked legs lift the actual feet while crossing.
export function mantleFootLift(m: Mantle, tick: number): number {
  const t = mantleProgress(m, tick);
  if (m.vault) return 0.45 * smooth((t - 0.16) / 0.22) * (1 - smooth((t - 0.78) / 0.22));
  return m.to.y > m.from.y
    ? 0.45 * smooth((t - 0.34) / 0.28) * (1 - smooth((t - 0.82) / 0.18))
    : 0.45 * smooth(t / 0.2) * (1 - smooth((t - 0.45) / 0.37));
}
export function mantlePosition(m: Mantle, tick: number): V3 {
  const t = mantleProgress(m, tick);
  const length = Math.hypot(m.to.x - m.from.x, m.to.z - m.from.z);
  const dx = (m.to.x - m.from.x) / Math.max(length, 0.001);
  const dz = (m.to.z - m.from.z) / Math.max(length, 0.001);
  const up = m.to.y > m.from.y;
  const approach = { x: m.edge.x - dx * 0.34, z: m.edge.z - dz * 0.34 };
  const points: { t: number; p: V3 }[] = m.vault
    ? [
        { t: 0, p: m.from },
        { t: 0.18, p: { x: m.edge.x - dx * 0.65, z: m.edge.z - dz * 0.65, y: m.from.y } },
        { t: 0.4, p: { x: m.edge.x - dx * 0.65, z: m.edge.z - dz * 0.65, y: Math.max(m.from.y, m.edge.y - 0.2) } },
        { t: 0.78, p: { ...m.to, y: Math.max(m.to.y, m.edge.y - 0.2) } },
        { t: 1, p: m.to },
      ]
    : up
      ? [
          { t: 0, p: m.from },
          { t: 0.16, p: { ...approach, y: m.from.y } },
          {
            t: 0.34,
            p: {
              ...approach,
              y: m.from.y + Math.min(0.55, (m.to.y - m.from.y) * 0.45),
            },
          },
          {
            t: 0.62,
            p: {
              x: m.edge.x - dx * 0.18,
              z: m.edge.z - dz * 0.18,
              y: m.to.y - 0.25,
            },
          },
          {
            t: 0.82,
            p: {
              x: m.edge.x + dx * 0.5,
              z: m.edge.z + dz * 0.5,
              y: m.to.y - 0.25,
            },
          },
          { t: 1, p: m.to },
        ]
      : [
          { t: 0, p: m.from },
          { t: 0.2, p: { ...approach, y: m.from.y - 0.2 } },
          {
            t: 0.45,
            p: {
              x: m.edge.x + dx * 0.5,
              z: m.edge.z + dz * 0.5,
              y: m.from.y - 0.25,
            },
          },
          { t: 0.82, p: { ...m.to, y: m.to.y + 0.06 } },
          { t: 1, p: m.to },
        ];
  // One smooth curve through the keyframes (monotone cubic per axis): the body
  // keeps moving through each one instead of easing to a stop at every key, and
  // never overshoots past a key into the wall it is climbing.
  const seconds = (m.endTick - m.startTick) / 30;
  const start = { x: (m.entry?.x ?? 0) * seconds, y: 0, z: (m.entry?.z ?? 0) * seconds };
  const end = { x: (m.exit?.x ?? 0) * seconds, y: 0, z: (m.exit?.z ?? 0) * seconds };
  // Height stays strictly monotone between keys (never dips under the ground or
  // rises past the lip); ground position flows through the corners, so the body
  // is always going somewhere rather than parking at a key.
  const axis = (k: "x" | "y" | "z") =>
    monotoneCubic(
      points.map((q) => q.t),
      points.map((q) => q.p[k]),
      start[k],
      end[k],
      t,
      k === "y",
    );
  return t >= 1 ? { ...m.to } : { x: axis("x"), y: axis("y"), z: axis("z") };
}
// How long a climb, vault or drop takes, in ticks: quick, a little longer for a
// tall bank (a 2.4 m trench wall takes about 0.75 s, not the old 1.2 s).
export function mantleTicks(from: V3, to: V3, vault?: boolean): number {
  if (vault) return 17;
  const rise = to.y - from.y;
  return rise > 0 ? Math.round(Math.max(16, Math.min(23, 16 + rise * 3))) : 15;
}
// How far either side of the climb's heading the eye may look while climbing.
export const mantleLookLimit = 1.3;
// The look yaw, held within mantleLookLimit of the climb's heading (keeps winding).
export function mantleLook(m: Pick<Mantle, "yaw">, yaw: number): number {
  const d = wrapAngle(yaw - m.yaw);
  return yaw - d + Math.max(-mantleLookLimit, Math.min(mantleLookLimit, d));
}
// Speed carried onto the landing: walking pace or the run-up's, whichever is
// more, capped below a sprint.
// The body faces the climb while the hands are on the ledge, turning from
// and back to where the soldier looks at either end, so it never snaps round.
export function mantleBodyYaw(m: Mantle, look: number, tick: number): number {
  const t = mantleProgress(m, tick);
  const onLedge = smooth(t / 0.2) * (1 - smooth((t - 0.65) / 0.35));
  return look - wrapAngle(look - m.yaw) * onLedge;
}
export const mantleExitSpeed = (entrySpeed: number) => Math.min(5.5, Math.max(3.2, entrySpeed));
// Shared by the authoritative step and the client replay of grounded input.
// How close to the muzzle cover may stop a round the sights see over.
export const sightLiftReach = 1.5;
/**
 * Where a round should start when the barrel's line to the aim point meets
 * cover within sightLiftReach of the muzzle but the eye's line clears it: on
 * the eye's line, as far from the eye as the muzzle is. Undefined when the
 * barrel's line is clear, the cover is further off, or the eye is blocked too.
 */
export function sightLine(collision: Pick<CollisionWorld, "ray">, eye: V3, muzzle: V3, aim: V3): V3 | undefined {
  const barrel = Math.hypot(aim.x - muzzle.x, aim.y - muzzle.y, aim.z - muzzle.z);
  if (barrel < 1e-3) return;
  const near = collision.ray(muzzle, aim) * barrel;
  if (near >= barrel - 0.05 || near > sightLiftReach) return;
  const sight = Math.hypot(aim.x - eye.x, aim.y - eye.y, aim.z - eye.z);
  if (sight < 1e-3) return;
  const reach = Math.min(sight, Math.hypot(muzzle.x - eye.x, muzzle.y - eye.y, muzzle.z - eye.z));
  // The eye's line must carry well past where the barrel's stopped.
  const clear = collision.ray(eye, aim) * sight;
  if (clear < Math.min(sight - 0.05, reach + near + 0.5)) return;
  const k = reach / sight;
  return { x: eye.x + (aim.x - eye.x) * k, y: eye.y + (aim.y - eye.y) * k, z: eye.z + (aim.z - eye.z) * k };
}
/**
 * Whether a soldier goes on his own feet with nothing in hand but his weapon:
 * a player like this moves, turns and fires on half steps too (Game.halfStep).
 * Riding, at a mounted gun, down, tending a comrade, under a parachute or lunging, he waits for
 * the whole tick.
 */
export const afoot = (p: Soldier) =>
  p.hp > 0 &&
  !p.melee &&
  p.mountedGun === undefined &&
  p.tank === undefined &&
  p.sidecar === undefined &&
  !p.slide &&
  !p.downed &&
  !p.tending &&
  p.chute === undefined &&
  !p.aloft &&
  !p.horse &&
  p.behind === undefined &&
  p.thrown === undefined;
// Metres a second on foot, standing (the map guide quotes these).
export const strideRules = { walk: 4.5, sprint: 7 };
/** How much slower a man goes with another on his back (src/missions/eye-in-the-sky.ts). */
export const burdenedPace = 0.68;
/** With a man on his back he walks upright and has one hand for a pistol: no running, crawling, throwing or lunging. */
export function burdenedCommand(p: Soldier, c: Command) {
  if (p.burdened) c.sprint = c.prone = c.grenade = c.smoke = c.melee = false;
}
/** Share of the way a soldier's pace closes on the one his legs want, each tick. */
const paceGain = 0.24;
export function advanceSoldierStride(
  g: Pick<Game, "tick" | "map" | "collision" | "rain" | "rainSince"> & { dt?: number },
  p: Soldier,
  c: Command,
  meleeSpeed?: number,
) {
  const len = Math.max(1, Math.hypot(c.x, c.z)),
    dt = g.dt ?? 1;
  const stride = p.downed
    ? downedRules.crawlSpeed
    : p.tending?.dragging
      ? downedRules.dragSpeed
      : p.carrying
        ? stretcherRules.carrySpeed
        : g.tick < p.staggerUntil
          ? 1.2
          : (meleeSpeed ??
            (changingStance(p, g.tick)
              ? proneRules.changeSpeed
              : p.prone
                ? proneRules.speed
                : p.crouched
                  ? crouchRules.speed
                  : c.sprint && !c.aim
                    ? strideRules.sprint
                    : strideRules.walk));
  // A light machine gun is three or four rifles' weight.
  const laden = p.weapon === "machineGun" && !meleeSpeed ? lmgStride(stride, c.sprint && !c.aim, !!c.aim) : stride;
  const strapped = c.sprint && !c.aim && p.fitting && !meleeSpeed ? laden * (heldFitting(p)?.run ?? 1) : laden;
  const muddy = g.rain
    ? strapped * rainPace(p, g.map, floodAt(g.tick - g.rainSince))
    : g.map.flood
      ? strapped * floodPace(p, g.map)
      : strapped;
  const wired = inWire(p.x, p.z, g.map, p.team) ? Math.min(muddy, boundaryRules.wireSpeed) : muddy;
  const afoot = armoured(p) ? Math.min(wired, ironRules.walk) : wired;
  const loaded = p.burdened ? afoot * burdenedPace : afoot;
  const speed = swimming(g.map, p) ? Math.min(loaded, swimRules.speed) : loaded;
  const thrown = shoveVelocity(g, p) ?? (meleeSpeed === undefined ? dashVelocity(g, p, c) : null);
  if (thrown) {
    p.vx = thrown.x;
    p.vz = thrown.z;
  } else {
    const gain = dt === 1 ? paceGain : 1 - (1 - paceGain) ** dt;
    p.vx += ((c.x / len) * speed - p.vx) * gain;
    p.vz += ((c.z / len) * speed - p.vz) * gain;
  }
  const pos = g.collision.move(p, { x: (p.vx / 30) * dt, z: (p.vz / 30) * dt });
  if (thrown) dashBlocked(g, p, Math.hypot(pos.x - p.x, pos.z - p.z), (Math.hypot(p.vx, p.vz) / 30) * dt);
  p.x = pos.x;
  p.z = pos.z;
  if (pos.y !== undefined && !p.hop && !p.fall) p.y = pos.y;
}
/**
 * One tick of a hop under way: up, over and down again, stopped by anything
 * overhead. Returns true on the tick it lands. Shared by the game and a
 * co-op page's prediction (src/coop/prediction.ts), so both fly the same arc.
 */
export function hopStep(g: Pick<Game, "tick" | "map" | "collision"> & { dt?: number }, p: Soldier) {
  const h = p.hop!,
    dt = g.dt ?? 1;
  const next = p.y + (h.velocity / 30) * dt - (hopGravity / (2 * 30 * 30)) * dt * dt;
  h.velocity -= (hopGravity / 30) * dt;
  const ground = supportHeight(p.x, p.z, g.map, p.y + 0.23, 0.45);
  let height = Math.max(ground, next);
  if (height > p.y) {
    const from = { x: p.x, y: p.y + 1.9, z: p.z };
    const to = { ...from, y: height + 1.9 };
    const fraction = g.collision.ray(from, to);
    if (fraction < 1) {
      height = Math.max(p.y, p.y + (height - p.y) * fraction - 0.01);
      h.velocity = Math.min(0, h.velocity);
    }
  }
  h.height = Math.max(0, height - h.originY);
  p.y = height;
  p.mode = "Hop";
  if (next <= ground && h.velocity < 0) {
    p.hop = null;
    p.nextHop = g.tick + 8;
    p.landedAt = g.tick;
    return true;
  }
  return false;
}
/** One tick of a fall under way; true on the tick it lands. Shared as hopStep is. */
export function fallStep(g: Pick<Game, "tick" | "map"> & { dt?: number }, p: Soldier) {
  const fall = p.fall!,
    dt = g.dt ?? 1;
  const ground = supportHeight(p.x, p.z, g.map, p.y + 0.23, 0.45);
  p.y += (fall.velocity / 30) * dt - (hopGravity / (2 * 30 * 30)) * dt * dt;
  fall.velocity -= (hopGravity / 30) * dt;
  p.mode = "Falling";
  if (p.y <= ground) {
    p.y = ground;
    p.fall = null;
    p.landedAt = g.tick;
    p.mode = "Navigate";
    p.nextHop = g.tick + 8;
    return true;
  }
  return false;
}
export function planMantle(g: Pick<Game, "tick" | "map" | "collision">, p: Soldier, c: Command): Mantle | null {
  const direction = Math.hypot(c.x, c.z) > 0.1 ? c : { x: Math.sin(c.yaw), z: -Math.cos(c.yaw) };
  const route = mantleRoute(p, direction, g.map);
  if (!route) return null;
  const to = {
    ...route.landing,
    y: route.landing.y ?? groundHeight(route.landing.x, route.landing.z, g.map),
  };
  const from = { x: p.x, y: p.y, z: p.z },
    ticks = mantleTicks(from, to, route.vault);
  const run = Math.hypot(to.x - p.x, to.z - p.z) || 1,
    dirX = (to.x - p.x) / run,
    dirZ = (to.z - p.z) / run;
  // Only the run-up's pace toward the ledge carries in (never a sideways drift).
  const pace = Math.max(0, p.vx * dirX + p.vz * dirZ),
    out = mantleExitSpeed(pace);
  const m: Mantle = {
    from,
    to,
    edge: { ...route.edge, y: route.edge.y ?? Math.max(p.y, to.y) },
    ...(route.vault ? { vault: true } : {}),
    entry: { x: dirX * pace, z: dirZ * pace },
    exit: { x: dirX * out, z: dirZ * out },
    yaw: Math.atan2(to.x - p.x, -(to.z - p.z)),
    startTick: g.tick,
    endTick: g.tick + ticks,
  };
  let previous = m.from;
  let previousLift = 0;
  for (let i = 1; i <= ticks; i++) {
    const next = mantlePosition(m, g.tick + i);
    const lift = mantleFootLift(m, g.tick + i);
    const sideX = Math.cos(m.yaw) * 0.3,
      sideZ = Math.sin(m.yaw) * 0.3;
    // While crossing, a vaulting body is tucked low enough to dive through
    // a window opening; it stands fully at the run-up and the landing.
    const tucked = m.vault && i / ticks > vaultTuck.from && i / ticks < vaultTuck.to;
    for (const [ox, oz] of m.vault
      ? [
          [0, 0],
          [sideX, sideZ],
          [-sideX, -sideZ],
        ]
      : [[0, 0]])
      for (const height of tucked ? [0.1, 0.8, vaultTuck.height] : [0.1, 0.8, 1.8])
        if (
          g.collision.ray(
            {
              ...previous,
              x: previous.x + ox,
              z: previous.z + oz,
              y: previous.y + height + (height < 0.2 ? previousLift : 0),
            },
            { ...next, x: next.x + ox, z: next.z + oz, y: next.y + height + (height < 0.2 ? lift : 0) },
          ) < 0.99
        )
          return null;
    previous = next;
    previousLift = lift;
  }
  return m;
}
/**
 * Whether this tick's jump press may start a climb or a hop. Shared with a
 * co-op page's prediction (src/coop/prediction.ts), which starts the same
 * jump at the press instead of a round trip later.
 */
export function canJump(g: Pick<Game, "tick" | "map">, p: Soldier, c: Command) {
  return (
    !!c.mantle &&
    g.tick >= p.throwUntil &&
    !p.melee &&
    g.tick >= p.staggerUntil &&
    !p.crouched &&
    !p.mantle &&
    !p.hop &&
    !p.fall &&
    g.tick >= p.nextMantle &&
    g.tick >= p.nextHop &&
    !inWire(p.x, p.z, g.map, p.team)
  );
}
/** Starts a hop where there is headroom; false where something is overhead. */
export function startHop(g: Pick<Game, "tick" | "collision">, p: Soldier) {
  if (g.collision.ray({ x: p.x, y: p.y + 1.9, z: p.z }, { x: p.x, y: p.y + 2.05, z: p.z }) < 0.99) return false;
  p.hop = { startTick: g.tick, height: 0, velocity: hopSpeed, originY: p.y };
  p.mode = "Hop";
  return true;
}
/** Starts a climb where a route fits; false where none does. */
export function startClimb(g: Pick<Game, "tick" | "map" | "collision">, p: Soldier, c: Command) {
  const m = planMantle(g, p, c);
  if (!m) return false;
  p.mantle = m;
  p.nextMantle = m.endTick + 6;
  p.vx = p.vz = 0;
  return true;
}
/**
 * One tick of a climb under way, on the climb's own clock. Returns true on
 * the tick it lands (the climb is then over and its pace carried on).
 */
export function mantleStep(g: Pick<Game, "tick"> & { dt?: number }, p: Soldier, c: Command) {
  const m = p.mantle!;
  // The eye stays the player's own: free look within reach of the heading.
  p.yaw = mantleLook(m, c.yaw);
  const before = { x: p.x, z: p.z };
  Object.assign(p, mantlePosition(m, g.tick));
  const perSecond = 30 / (g.dt ?? 1);
  p.vx = (p.x - before.x) * perSecond;
  p.vz = (p.z - before.z) * perSecond;
  p.mode = "Mantle";
  if (g.tick < m.endTick) return false;
  const moving = Math.hypot(c.x, c.z) > 0.1;
  // Carry the climb's pace onto the landing; let go of the keys and it
  // dies away within a step.
  const keep = moving ? 1 : 0.35;
  p.vx = (m.exit?.x ?? 0) * keep;
  p.vz = (m.exit?.z ?? 0) * keep;
  p.mantle = null;
  p.landedAt = g.tick;
  return true;
}
