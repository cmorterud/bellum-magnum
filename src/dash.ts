import { boundaryRules } from "./boundary";
import type { Command } from "./command";
import { inWire } from "./map";
import type { Dash, Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { swimming } from "./swimming";

// Slides and dives, for players only. Crouch at a sprint and the soldier goes
// down on one hip and slides, low and still able to shoot; lie down at a
// sprint and he throws himself forward, flat in the air, and lands on his
// belly. Space during a slide springs out of it into a hop or a climb.
//
// The room and a co-op page's prediction (src/coop/prediction.ts) run the
// same sums from the same inputs, so nothing here may read more of the game
// than Movement has. A dash is replaced, never changed in place: the page
// walks copies of the snapshot's soldier.
export const dashRules = {
  // Moving at least this fast (m/s) along the way he is going.
  minSpeed: 5.5,
  // A slide: this fast at first, easing to `slideEnd` over slideTicks (about 4.5 m).
  slideSpeed: 8.4,
  slideEnd: 2.6,
  slideTicks: 24,
  // Turning the keys bends a slide's path by at most this much a tick (radians).
  steer: 0.025,
  // A dive: thrown forward at this speed, up at `diveLift` (about 0.4 m), then
  // a short skid on the belly.
  diveSpeed: 7.6,
  diveLift: 3.5,
  skidTicks: 9,
  skidEnd: 0.9,
  // Stopped short of this share of a tick's distance, he has run into something.
  blocked: 0.35,
  // Ticks after one dash before the next may start.
  rest: 24,
};

// Dash.until of a dive that has not landed yet.
const airborneDive = -1;

type Ground = Pick<Game, "tick" | "map" | "collision" | "rain" | "rainSince"> & { dt?: number };

/** Whether this tick's stance press, at this pace, throws him into a slide or a dive. */
export function dashWanted(g: Ground, p: Soldier, c: Command): Dash["kind"] | null {
  if (!c.crouch && !c.prone) return null;
  if (!c.sprint || c.aim || c.mantle || p.crouched || p.prone || p.dash) return null;
  if (p.mantle || p.hop || p.fall || p.melee || p.downed || p.tending || p.carrying) return null;
  if (g.tick < (p.nextDash ?? 0) || g.tick < p.staggerUntil || g.tick < p.throwUntil) return null;
  const len = Math.hypot(c.x, c.z);
  if (len < 0.1 || (p.vx * c.x + p.vz * c.z) / len < dashRules.minSpeed) return null;
  if (swimming(g.map, p) || inWire(p.x, p.z, g.map, p.team)) return null;
  return c.prone ? "dive" : "slide";
}

/**
 * Starts, keeps or ends a dash, before the tick's stance is settled. Returns
 * the kind on the tick one starts.
 */
export function updateDash(g: Ground, p: Soldier, c: Command): Dash["kind"] | undefined {
  const d = p.dash;
  if (d) {
    const over =
      p.hp <= 0 ||
      !!p.downed ||
      !!p.mantle ||
      !!p.melee ||
      g.tick < p.staggerUntil ||
      (d.kind === "slide"
        ? !c.crouch || !!c.prone || !!c.mantle || g.tick >= d.until
        : d.until !== airborneDive && !p.fall && g.tick >= d.until);
    if (over) endDash(g, p);
    return;
  }
  const kind = dashWanted(g, p, c);
  if (!kind) return;
  const speed = Math.hypot(p.vx, p.vz);
  const dash: Dash = { kind, startTick: g.tick, until: g.tick + dashRules.slideTicks, x: p.vx / speed, z: p.vz / speed };
  if (kind === "dive") {
    // No room to leave the ground under a low beam: he slides instead.
    if (g.collision.ray({ x: p.x, y: p.y + 1.9, z: p.z }, { x: p.x, y: p.y + 2.05, z: p.z }) < 0.99) dash.kind = "slide";
    else {
      dash.until = airborneDive;
      p.hop = { startTick: g.tick, height: 0, velocity: dashRules.diveLift, originY: p.y };
      p.crouched = p.prone = true;
      p.proneAt = g.tick;
    }
  }
  if (dash.kind === "slide") p.crouched = true;
  p.dash = dash;
  return dash.kind;
}

export function endDash(g: Pick<Game, "tick">, p: Soldier) {
  if (!p.dash) return;
  p.dash = undefined;
  p.nextDash = g.tick + dashRules.rest;
}

/** The dash's own velocity this tick, or null when his legs carry him. Bends a slide toward the keys. */
export function dashVelocity(g: Ground, p: Soldier, c: Command): { x: number; z: number } | null {
  let d = p.dash;
  if (!d) return null;
  let speed: number;
  if (d.kind === "slide") {
    const t = Math.min(1, (g.tick - d.startTick) / dashRules.slideTicks);
    speed = dashRules.slideSpeed + (dashRules.slideEnd - dashRules.slideSpeed) * t * t;
    if (Math.hypot(c.x, c.z) > 0.1) {
      const turn = Math.atan2(d.x * c.z - d.z * c.x, d.x * c.x + d.z * c.z);
      const most = dashRules.steer * (g.dt ?? 1),
        a = Math.max(-most, Math.min(most, turn));
      d = p.dash = { ...d, x: d.x * Math.cos(a) - d.z * Math.sin(a), z: d.x * Math.sin(a) + d.z * Math.cos(a) };
    }
  } else {
    const airborne = !!p.hop || !!p.fall;
    // Down: the belly skids to a stop.
    if (!airborne && d.until === airborneDive) d = p.dash = { ...d, until: g.tick + dashRules.skidTicks };
    const t = airborne ? 0 : 1 - Math.max(0, Math.min(1, (d.until - g.tick) / dashRules.skidTicks));
    speed = dashRules.diveSpeed + (dashRules.skidEnd - dashRules.diveSpeed) * (airborne ? 0 : 0.35 + 0.65 * t);
  }
  if (inWire(p.x, p.z, g.map, p.team)) speed = Math.min(speed, boundaryRules.wireSpeed);
  return { x: d.x * speed, z: d.z * speed };
}

/** Run into something: a slide stops there; a dive keeps falling but goes no farther. */
export function dashBlocked(g: Ground, p: Soldier, moved: number, wanted: number) {
  if (p.dash && moved < wanted * dashRules.blocked && !p.hop && !p.fall) endDash(g, p);
}
