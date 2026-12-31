import { clamp } from "./engine/vec";
import { groundHeight } from "./map";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import type { Command } from "./command";

// Human input stays latched between key presses; bots still send desired stance.
// Prone latches the same way: crouch from prone kneels, prone from prone stands.
export class CrouchToggle {
  active = false;
  prone = false;
  press(repeat = false) {
    if (repeat) return;
    if (this.prone) this.active = true;
    else this.active = !this.active;
    this.prone = false;
  }
  pressProne(repeat = false) {
    if (repeat) return;
    this.prone = !this.prone;
    this.active = false;
  }
  // Hop / mantle from the belly gets up first.
  rise() {
    this.prone = this.active = false;
  }
  reset() {
    this.active = this.prone = false;
  }
}

export const crouchRules = {
  drop: 0.55,
  speed: 2.25,
  standingTop: 1.98,
  crouchingTop: 1.37,
  // How far ahead of his feet each hit sphere of a crouching man lies, low to
  // high, at rest and going forward: he bends over his knee, and further as he
  // goes. Upright spheres left the head of one creeping past out of reach.
  ahead: [0.06, 0.12, 0.16] as const,
  goingAhead: [0.06, 0.2, 0.3] as const,
};
// Prone: flat on the belly, chest and head on the root, legs trailing back.
// Going down or getting up takes changeTicks, slow and unable to fire.
export const proneRules = {
  drop: 1.3,
  speed: 0.9,
  changeSpeed: 0.3,
  changeTicks: 15,
  // Crown of the prone body: the support walk lets a prone soldier under
  // anything higher (src/map.ts moveAcrossSupports).
  top: 0.55,
  radius: 0.27,
  // Furthest a hit sphere's surface lies from the root.
  reach: 1.35,
  // Along the body from the root (+ ahead), the hit spheres' height above it.
  hits: [
    [0.3, 0.27],
    [-0.15, 0.22],
    [-0.6, 0.18],
    [-1.05, 0.14],
  ] as const,
};
// A downed soldier (src/downed.ts) lies propped on the ground.
type Stance = { crouched?: boolean; prone?: boolean; proneAt?: number; downed?: unknown };
export const downedDrop = 1.2;
export const stanceDrop = (p?: Stance) => (p?.prone ? proneRules.drop : p?.downed ? downedDrop : p?.crouched ? crouchRules.drop : 0);
export const eyeHeightOf = (p?: Stance) => 1.65 - stanceDrop(p);
export const cameraHeightOf = (p?: Stance) => 2.5 - stanceDrop(p);
const standingHits = [0.6, 1.1, 1.6] as const;
const crouchingHits = [0.32, 0.67, 1.05] as const;
const downedHits = [0.18, 0.3, 0.45] as const;
const proneHits = proneRules.hits.map(([, y]) => y);
export const hitHeights = (p: Stance): readonly number[] =>
  p.prone ? proneHits : p.downed ? downedHits : p.crouched ? crouchingHits : standingHits;
export const hitRadius = (p: Stance) => (p.prone ? proneRules.radius : p.crouched || p.downed ? 0.32 : 0.38);
type Placed = Stance & { x: number; y: number; z: number; yaw?: number; vx?: number; vz?: number };
/** The furthest a hit sphere's surface lies from the root of a man who is up, or crouching. */
export const hitReachOf = (p: Stance) =>
  p.prone ? proneRules.reach : p.crouched && !p.downed ? crouchRules.goingAhead[2] + hitRadius(p) : hitRadius(p);
/** World centres of a soldier's hit spheres: a column, bent forward in a crouch, or laid along a prone body. */
export function hitCentres(p: Placed): { x: number; y: number; z: number }[] {
  if (!p.prone && (!p.crouched || p.downed)) return hitHeights(p).map((y) => ({ x: p.x, y: p.y + y, z: p.z }));
  const fx = Math.sin(p.yaw ?? 0),
    fz = -Math.cos(p.yaw ?? 0);
  if (!p.prone) {
    const going = clamp(((p.vx ?? 0) * fx + (p.vz ?? 0) * fz) / crouchRules.speed, 0, 1);
    return crouchingHits.map((y, i) => {
      const ahead = crouchRules.ahead[i] + (crouchRules.goingAhead[i] - crouchRules.ahead[i]) * going;
      return { x: p.x + fx * ahead, y: p.y + y, z: p.z + fz * ahead };
    });
  }
  return proneRules.hits.map(([ahead, y]) => ({ x: p.x + fx * ahead, y: p.y + y, z: p.z + fz * ahead }));
}
/** 0 upright to 1 flat, eased through the change of stance (presentation and camera). */
export function proneAmount(p: Stance, tick: number) {
  const t = Math.max(0, Math.min(1, (tick - (p.proneAt ?? -1e9)) / proneRules.changeTicks));
  const eased = t * t * (3 - 2 * t);
  return p.prone ? eased : 1 - eased;
}
export const changingStance = (p: Stance, tick: number) => tick - (p.proneAt ?? -1e9) < proneRules.changeTicks;

export function canStand(g: Game, p: Soldier): boolean {
  return canRise(g, p, crouchRules.crouchingTop, crouchRules.standingTop);
}
// Room overhead to raise the body's crown from `fromTop` to `toTop`.
export function canRise(g: Game, p: Soldier, fromTop: number, toTop: number): boolean {
  // Check the crown and the horizontal footprint before raising the capsule.
  return [
    [0, 0],
    [0.3, 0],
    [-0.3, 0],
    [0, 0.3],
    [0, -0.3],
    [0.22, 0.22],
    [-0.22, 0.22],
    [0.22, -0.22],
    [-0.22, -0.22],
  ].every(([dx, dz]) => {
    const x = p.x + dx,
      z = p.z + dz;
    // Terrain walking admits a root right up to a bank edge. Raise probes
    // above adjacent earth so its side/top is not mistaken for a ceiling.
    // Neighbor samples cover the native collider's float/contact tolerance.
    const earth = Math.max(
      groundHeight(x, z, g.map),
      groundHeight(x - 0.025, z, g.map),
      groundHeight(x + 0.025, z, g.map),
      groundHeight(x, z - 0.025, g.map),
      groundHeight(x, z + 0.025, g.map),
    );
    const fromY = Math.max(p.y + fromTop + 0.01, earth + 0.04);
    const toY = p.y + toTop;
    return fromY >= toY || g.collision.ray({ x, y: fromY, z }, { x, y: toY, z }) >= 0.999;
  });
}
// Lying down needs both feet on the ground and the hands free.
export const canLieDown = (p: Soldier) =>
  !p.mantle &&
  !p.hop &&
  !p.fall &&
  !p.melee &&
  !p.downed &&
  !p.tending &&
  !p.carrying &&
  p.mountedGun === undefined &&
  p.tank === undefined;
export function updateCrouch(g: Game, p: Soldier, c: Command) {
  let crouched = p.crouched,
    prone = p.prone;
  const settled = !changingStance(p, g.tick);
  // A dive holds its shape until it has landed (src/dash.ts).
  if (p.dash?.kind === "dive") return;
  if (p.mantle || p.hop) crouched = prone = false;
  else {
    if (!prone && c.prone && !c.mantle && settled && canLieDown(p)) prone = true;
    // Up from the belly to the knees first; under low wire there's no room.
    else if (prone && !c.prone && settled && canRise(g, p, proneRules.top, crouchRules.crouchingTop)) prone = false;
    if (prone) crouched = true;
    else if (c.crouch && !c.mantle) crouched = true;
    else if (!p.crouched || canStand(g, p)) crouched = false;
  }
  if (crouched === p.crouched && prone === p.prone) return;
  if (prone !== p.prone) p.proneAt = g.tick;
  p.crouched = crouched;
  p.prone = prone;
  g.emit({ type: "stance", actor: p.id, crouched, prone });
}
