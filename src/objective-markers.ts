// Attack and defend: which flags are the active objectives and how the HUD
// points at them. The open phase's flags get a verb (ATTACK, DEFEND, ...) and
// an arrow pinned to the screen edge when they are off screen; later or taken
// flags stay quiet. Strings and geometry only, no DOM.
import { flagStatus } from "./offensive";
import { type OrdersVerb, ordersVerb } from "./orders-hud";
import type { Game } from "./simulation";
import type { Sector, Team } from "./sim-types";
import { viewerOf } from "./team-colors";

export type ObjectiveVerb = "ATTACK" | "HOLD" | "DEFEND" | "RETAKE" | OrdersVerb;

type Viewed = Pick<Game, "offensive" | "orders" | "sectors" | "localPlayer">;

// True for a flag of the open phase on attack and defend, and for the one
// Changing Orders is fought at; never in other modes.
export const activeObjective = (g: Pick<Game, "offensive" | "orders" | "sectors">, s: Sector | number) =>
  !!(g.offensive || g.orders) && flagStatus(g, s) === "open";

// What the viewer's side has to do at an open flag.
export function objectiveVerb(g: Viewed, s: Sector, viewer: Team = viewerOf(g)): ObjectiveVerb | undefined {
  const o = g.offensive;
  if (g.orders && activeObjective(g, s)) return ordersVerb(g, viewer);
  if (!o || !activeObjective(g, s)) return undefined;
  const ours = s.owner === viewer;
  return viewer === o.attacker ? (ours ? "HOLD" : "ATTACK") : ours ? "DEFEND" : "RETAKE";
}

// The order the side has right now: "ATTACK G · H · I" or "DEFEND G · H · I".
export function objectiveOrder(g: Viewed, viewer: Team = viewerOf(g)) {
  const o = g.offensive;
  if (!o) return "";
  const open = g.sectors.filter((s) => activeObjective(g, s)).map((s) => s.id);
  if (!open.length) return "";
  return `${viewer === o.attacker ? "ATTACK" : "DEFEND"} ${open.join(" · ")}`;
}

// Where an objective's marker sits when it is off screen: on the edge of the
// box `inset` from the screen, in the direction of its bearing. `bearing` is
// radians from straight ahead, clockwise (right) positive, so a flag behind
// the viewer points down. `angle` turns the marker's arrow the same way.
export interface Inset {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
export function edgePoint(bearing: number, width: number, height: number, inset: Inset) {
  const left = inset.left,
    right = width - inset.right,
    top = inset.top,
    bottom = height - inset.bottom;
  const cx = (left + right) / 2,
    cy = (top + bottom) / 2;
  const dx = Math.sin(bearing),
    dy = -Math.cos(bearing);
  const sx = dx ? (dx > 0 ? right - cx : left - cx) / dx : Infinity,
    sy = dy ? (dy > 0 ? bottom - cy : top - cy) / dy : Infinity;
  const k = Math.min(sx, sy);
  return { x: cx + dx * k, y: cy + dy * k, angle: bearing };
}

// Markers pinned to the edge in nearly the same direction would stand on each
// other: each later one is moved along until it has `gap` pixels to itself,
// across the screen when it is pinned to the top or bottom, down it at a side.
export function clearOfOthers<P extends { x: number; y: number }>(
  at: P,
  taken: { x: number; y: number }[],
  width: number,
  inset: Inset,
  gap = 72,
): P {
  const side = at.x <= inset.left + 1 || at.x >= width - inset.right - 1;
  const free = (x: number, y: number) => !taken.some((o) => Math.hypot(o.x - x, o.y - y) < gap);
  let place = { x: at.x, y: at.y };
  for (let step = 1; step <= 2 * taken.length + 1 && !free(place.x, place.y); step++) {
    const move = Math.ceil(step / 2) * gap * (step % 2 ? 1 : -1);
    place = side ? { x: at.x, y: at.y + move } : { x: Math.max(inset.left, Math.min(width - inset.right, at.x + move)), y: at.y };
  }
  taken.push(place);
  return { ...at, ...place };
}

// The bearing of a point from a camera at `eye` looking along `forward` (only
// its ground direction counts), clockwise positive.
export function bearingTo(eye: { x: number; z: number }, forward: { x: number; z: number }, point: { x: number; z: number }) {
  const fx = forward.x,
    fz = forward.z,
    size = Math.hypot(fx, fz) || 1;
  const dx = point.x - eye.x,
    dz = point.z - eye.z;
  // Right of a ground direction (fx, fz) is (-fz, fx) with z pointing south.
  const ahead = (dx * fx + dz * fz) / size,
    side = (dx * -fz + dz * fx) / size;
  return Math.atan2(side, ahead);
}

// Whether a projected marker is off the usable part of the screen (or behind).
export const offScreen = (v: { x: number; y: number; z: number }, width: number, height: number, inset: Inset) =>
  v.z <= 0 || v.x < inset.left || v.x > width - inset.right || v.y < inset.top || v.y > height - inset.bottom;
