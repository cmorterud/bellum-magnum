// The observer's Lewis on its ring: where his eye is, where the gun hangs under
// it and where its muzzle comes. The mission fires from here and the screen
// draws the gun here, so a round leaves the barrel the gunner sees. Free of
// the renderer.
import type { V3 } from "../engine/vec";
import { brisfit } from "./aircraft";

type Turned = { yaw: number; pitch: number; roll: number };
type Look = { yaw: number; pitch: number };

export const ringGunRules = {
  // The gun from his eye: this far out along his look, and this far under it. The sights stand as high as it hangs low.
  reach: 0.88,
  below: 0.2,
  // From the gun's middle to the end of its barrel.
  muzzle: 0.86,
  // The sights are set so that rounds cross the line of sight at this range.
  zero: 200,
  // How far he leans out over the side to shoot straight down.
  lean: 0.3,
};
const R = ringGunRules;

/** A direction or offset in the machine's own frame (right, up, back), as the world has it. */
export function aboard(p: Turned, v: V3): V3 {
  const cr = Math.cos(p.roll),
    sr = Math.sin(p.roll),
    cp = Math.cos(p.pitch),
    sp = Math.sin(p.pitch),
    cy = Math.cos(p.yaw),
    sy = Math.sin(p.yaw);
  const x = v.x * cr + v.y * sr,
    y = v.y * cr - v.x * sr,
    up = y * cp - v.z * sp,
    back = y * sp + v.z * cp;
  return { x: x * cy - back * sy, y: up, z: x * sy + back * cy };
}
/** The observer's eye in the machine's own frame: he leans out over the side to shoot down past it. */
export function gunnerEye(p: Turned, look: Look): V3 {
  const out = R.lean * Math.max(0, Math.min(1, -look.pitch / 0.9)),
    rel = look.yaw - p.yaw,
    e = brisfit.gunnerEye;
  return { x: e.x + Math.sin(rel) * out, y: e.y, z: e.z - Math.cos(rel) * out };
}
/** How fast something at `to` from his eye goes by, and up or down, when it moves so beside him: radians a second. */
export function passing(to: V3, v: V3): Look {
  const flat = Math.max(1, Math.hypot(to.x, to.z)),
    out = (to.x * v.x + to.z * v.z) / flat;
  return { yaw: (to.x * v.z - to.z * v.x) / (flat * flat), pitch: (flat * v.y - to.y * out) / (flat * flat + to.y * to.y) };
}
/**
 * The air sways a gun on its ring by so much (radians), over so many seconds; how fast it goes just now. Two slow
 * swings that never fall in step, so it wanders and pulls to neither side.
 */
export function airSway(seconds: number, { sway, over }: { sway: number; over: number }): Look {
  const swing = (t: number) => ((sway * 2 * Math.PI) / t) * Math.cos((seconds * 2 * Math.PI) / t);
  return { yaw: swing(over), pitch: 0.6 * swing(over * 0.63) };
}
/** The way along the wing to the engine: his eye there, from the gun at 0 to beside it at 1. */
export function wingEye(out: number): V3 {
  const k = out * out * (3 - 2 * out),
    from = brisfit.gunnerEye,
    to = brisfit.wing,
    // Over the side first, then forward.
    side = Math.min(1, k * 1.8);
  return { x: from.x + (to.x - from.x) * side, y: from.y + (to.y + 1.5 - from.y) * side, z: from.z + (to.z - from.z) * k };
}
/** From the middle of the machine to the muzzle, and the way a round leaves it to cross his line of sight. */
export function ringMuzzle(p: Turned, look: Look): { from: V3; way: Look } {
  const eye = aboard(p, gunnerEye(p, look)),
    c = Math.cos(look.pitch),
    s = Math.sin(look.pitch),
    n = { x: Math.sin(look.yaw) * c, y: s, z: -Math.cos(look.yaw) * c },
    up = { x: -Math.sin(look.yaw) * s, y: c, z: Math.cos(look.yaw) * s },
    out = R.reach + R.muzzle;
  return {
    from: {
      x: eye.x + n.x * out - up.x * R.below,
      y: eye.y + n.y * out - up.y * R.below,
      z: eye.z + n.z * out - up.z * R.below,
    },
    way: { yaw: look.yaw, pitch: look.pitch + Math.atan2(R.below, R.zero - out) },
  };
}
