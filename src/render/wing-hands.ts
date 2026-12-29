// Lying on the wing on the way in to the airship (src/missions/airship-ride.ts):
// the player's rifle is on his back and both his hands hold the wing's front
// edge, until he fires. Then they let go and the rifle comes up.
import * as pc from "playcanvas";
import { machine, onMachine, rideTime } from "../missions/airship-ride";
import type { Renderer } from "../rendering";
import type { Soldier } from "../sim-types";
import type { FirstPersonRig } from "./shared";
import type { ViewHandPose } from "../view-hand";

/** Puts a hand on a point of the view, off the gun (src/render/first-person.ts, handed in so that this file is fetched with the airship). */
export type HoldFree = (self: Renderer, rig: FirstPersonRig, index: 0 | 1, pose: ViewHandPose, at: pc.Vec3, rotation: pc.Quat) => void;
/** What the renderer keeps once the airship is fetched: whether his hands are on the wing, how far the gun is lowered, and how much higher it is held. */
export type WingHands = (rig: FirstPersonRig, p: Soldier, tick: number, holdFree: HoldFree) => { on: boolean; lower: number; over: number };

// Ticks after his last shot before he takes hold again, and seconds to get the gun up and to put it away.
const letGo = 75,
  raise = 0.15,
  stow = 0.6;
// The wing's front edge beside him, right, up and back from the machine's middle (src/flight/aircraft.ts).
const edge = { x: 1.35, y: -0.82, z: -1.47 };
// How far off his hands are drawn, metres: as far as his arms reach.
const reach = 0.52;
// How much higher he holds his gun, clear of the wing he lies on.
const over = 0.1;
// How far he has taken hold, 0 to 1, and the tick he was last drawn at.
const held = new WeakMap<FirstPersonRig, { at: number; tick: number }>();
const smooth = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

/** Whether he needs his gun in his hands. */
export const gunWanted = (p: Pick<Soldier, "triggerHeld" | "triggerPressed" | "reloadAt" | "lastShotAt">, tick: number) =>
  p.triggerHeld || p.triggerPressed || !!p.reloadAt || tick - p.lastShotAt < letGo;

/** Draws his hands on the wing (`on`), or says how far the gun has gone down out of sight (`lower`, 0 to 1) and how much higher it is held. */
export function wingHands(
  self: Renderer,
  rig: FirstPersonRig,
  p: Soldier,
  tick: number,
  holdFree: HoldFree,
): { on: boolean; lower: number; over: number } {
  const m = self.activeGame?.mission,
    lying = m?.stage === "ride" && m.tally[`off${p.id}`] === undefined && p.hp > 0;
  if (!m || !lying) {
    held.delete(rig);
    return { on: false, lower: 0, over: 0 };
  }
  // He starts the ride holding on.
  const to = gunWanted(p, tick) ? 0 : 1,
    was = held.get(rig) ?? { at: 1, tick },
    step = Math.max(0, tick - was.tick) / 30,
    now = was.at + Math.max(-step / raise, Math.min(step / stow, to - was.at));
  held.set(rig, { at: now, tick });
  if (now <= 0.5) return { on: false, lower: smooth(now * 2), over };
  const place = p.teamIndex % self.map.mission!.seats,
    // The machines are drawn a tick on (drawZeppelinRaid).
    plane = machine(place, rideTime(m, tick + 1)),
    grip = smooth(now * 2 - 1),
    into = rig.root.getWorldTransform().clone().invert(),
    at = (x: number) => {
      const v = onMachine(plane, { ...edge, x: edge.x + x });
      const seen = into.transformPoint(new pc.Vec3(v.x, v.y, v.z));
      // On the line from his eye to the edge, however far below him she carries it.
      return seen.mulScalar(reach / Math.max(reach, seen.length()));
    },
    ends = [at(-0.21), at(0.21)];
  rig.grenade.enabled = false;
  rig.pullback = 0;
  // No clip in his fingers; the gun's own pose gives it back (drawFirstPerson).
  rig.reloadMagazine.setLocalScale(0, 0, 0);
  // Out of view, not scaled away (keeps the meshes in their batches).
  rig.rifle.setLocalPosition(0, -4, 0);
  // Fingers over the edge the way the machine flies, whichever way he looks.
  const nose = into.transformVector(new pc.Vec3(Math.sin(plane.yaw), 0, -Math.cos(plane.yaw))),
    turn = rig.root
      .getRotation()
      .clone()
      .mul(new pc.Quat().setFromEulerAngles(-8, (-Math.atan2(nose.x, -nose.z) * 180) / Math.PI, 0));
  for (const i of [0, 1] as const) {
    const side = i ? 1 : -1;
    rig.arms[i].shoulder.setLocalPosition(side * 0.26, -0.44, 0.06);
    const rest = new pc.Vec3(side * 0.3, -0.62, -0.2);
    // Looking away from the nose, the hands stay on the wing and leave the picture.
    holdFree(self, rig, i, "plant", rest.lerp(rest, ends[i], grip), turn);
  }
  return { on: true, lower: 1, over };
}
