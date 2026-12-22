import type { RigPose, Vec3 } from "./downed-pose";
import { pronePose } from "./prone-pose";
import type { Soldier } from "./sim-types";
import { dashRules } from "./dash";
import { weaponMount } from "./weapons";

// Presentation only: a soldier sliding on one hip, a boot out in front and
// the other leg folded under him, or thrown forward in a dive (src/dash.ts).
const ease = (v: number) => {
  v = Math.max(0, Math.min(1, v));
  return v * v * (3 - 2 * v);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mount: Vec3 = { x: weaponMount.x, y: weaponMount.y, z: weaponMount.z };

/** Between two poses that both hold the weapon. */
function blend(a: RigPose, b: RigPose, t: number): RigPose {
  const at = a.weaponAt ?? mount,
    bt = b.weaponAt ?? mount;
  const leg = (i: 0 | 1) => ({
    hip: mix(a.legs[i].hip, b.legs[i].hip, t),
    knee: mix(a.legs[i].knee, b.legs[i].knee, t),
    ankle: mix(a.legs[i].ankle, b.legs[i].ankle, t),
  });
  return {
    bodyY: mix(a.bodyY, b.bodyY, t),
    bodyZ: mix(a.bodyZ ?? 0, b.bodyZ ?? 0, t),
    bodyPitch: mix(a.bodyPitch, b.bodyPitch, t),
    bodyRoll: mix(a.bodyRoll, b.bodyRoll, t),
    hipsPitch: 0,
    upperPitch: mix(a.upperPitch, b.upperPitch, t),
    upperTwist: mix(a.upperTwist, b.upperTwist, t),
    legs: [leg(0), leg(1)],
    hands: [null, null],
    weapon: "aim",
    weaponAt: { x: mix(at.x, bt.x, t), y: mix(at.y, bt.y, t), z: mix(at.z, bt.z, t) },
    weaponPitch: mix(a.weaponPitch, b.weaponPitch, t),
    support: true,
  };
}
const held = (bodyY: number, bodyPitch: number, upperPitch: number, legs: RigPose["legs"], pitch: number, bodyRoll = 0): RigPose => ({
  bodyY,
  bodyPitch,
  bodyRoll,
  hipsPitch: 0,
  upperPitch,
  upperTwist: 0,
  legs,
  hands: [null, null],
  weapon: "aim",
  weaponAt: mount,
  weaponPitch: pitch - bodyPitch - upperPitch,
  support: true,
});
const running = (pitch: number) =>
  held(
    0.9,
    -14,
    4,
    [
      { hip: 40, knee: -45, ankle: 5 },
      { hip: -20, knee: -30, ankle: 10 },
    ],
    pitch,
  );
// The crouch the slide ends in: hips 0.55 m down, as animateSoldier folds the legs.
const crouched = (pitch: number) =>
  held(
    0.39,
    -8,
    0,
    [
      { hip: 79, knee: -142, ankle: 71 },
      { hip: 79, knee: -142, ankle: 71 },
    ],
    pitch,
  );
const sliding = (pitch: number) =>
  held(
    0.25,
    26,
    -12,
    [
      { hip: 58, knee: -10, ankle: -16 },
      { hip: 72, knee: -118, ankle: 20 },
    ],
    pitch,
    7,
  );

/** The pose of a slide or dive under way, or null. `tick` may carry a fraction. */
export function dashPose(p: Pick<Soldier, "dash" | "pitch" | "id" | "mountedGun">, tick: number): RigPose | null {
  const d = p.dash;
  if (!d || p.mountedGun !== undefined) return null;
  const pitch = (p.pitch * 180) / Math.PI,
    age = tick - d.startTick;
  if (d.kind === "slide") {
    const out = ease((age - (dashRules.slideTicks - 6)) / 6);
    return blend(blend(running(pitch), sliding(pitch), ease(age / 5)), crouched(pitch), out);
  }
  const flat = pronePose({ prone: true, proneAt: -1e6, pitch: p.pitch, vx: 0, vz: 0, id: p.id }, tick, 0)!;
  return blend(running(pitch), flat, ease(age / 7));
}

/** How far into a slide's low ride the eye is, 0..1: the first-person view leans with it. */
export function slideLean(p: Pick<Soldier, "dash">, tick: number) {
  if (p.dash?.kind !== "slide") return 0;
  const age = tick - p.dash.startTick;
  return ease(age / 5) * (1 - ease((age - (dashRules.slideTicks - 7)) / 7));
}
