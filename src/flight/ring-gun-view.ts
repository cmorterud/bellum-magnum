// The observer's Lewis on its ring, drawn on the machine that carries it and
// worked by the hands of the player who has it (src/render/mounted-gun.ts).
import * as pc from "playcanvas";
import { poseMounted, type MountedParts } from "../render/mounted-gun";
import { brisfit, gunFlash, ringDrum, ringFeet, ringGun, ringGunParts, ringHandle, ringLeg, ringMount } from "./aircraft";
import { gunnerEye, ringGunRules as R } from "./ring-gun";
import type { Shape } from "./shape";

const deg = 180 / Math.PI;
type Pose = { x: number; y: number; z: number; yaw: number; pitch: number; roll: number };
type Look = { yaw: number; pitch: number };
export type Hang = (name: string, make: () => Shape, at: { x: number; y: number; z: number }, on?: pc.Entity, glow?: boolean) => pc.Entity;

const at1 = new pc.Vec3(),
  at2 = new pc.Vec3(),
  q1 = new pc.Quat(),
  q2 = new pc.Quat(),
  q3 = new pc.Quat();
/** How a machine lies in the air. */
export function attitude(p: Look & { roll: number }, out = new pc.Quat()) {
  out.setFromAxisAngle(pc.Vec3.UP, -p.yaw * deg);
  out.mul(q1.setFromAxisAngle(pc.Vec3.RIGHT, p.pitch * deg));
  return out.mul(q2.setFromAxisAngle(pc.Vec3.BACK, -p.roll * deg));
}

export class RingGunView {
  private gun: pc.Entity;
  private mount: pc.Entity;
  private legs: pc.Entity[];
  private flash: pc.Entity;
  private parts: MountedParts;
  private fired = false;
  private firedAt = -100;
  /** The gun and what his hands work on it, while the player at this screen has it. */
  manned?: MountedParts;
  constructor(hang: Hang) {
    this.gun = hang("ring gun", ringGun, brisfit.ring);
    this.mount = hang("gun ring", ringMount, brisfit.ring);
    this.legs = ringFeet.map(() => hang("gun bow", ringLeg, brisfit.ring));
    const part = (name: string, make: () => Shape, [x, y, z]: readonly [number, number, number]) => hang(name, make, { x, y, z }, this.gun);
    const drum = part("drum", ringDrum, ringGunParts.drum),
      handle = part("cocking handle", ringHandle, ringGunParts.handle);
    this.parts = {
      style: "pan",
      frame: this.gun,
      feed: drum,
      feedAt: new pc.Vec3(...ringGunParts.drum),
      crank: { joint: handle, at: new pc.Vec3(...ringGunParts.handle), knob: [0.045, 0, 0], turn: 0, draw: 0.1 },
      grips: ringGunParts.grips,
      upright: true,
    };
    this.flash = hang("gun flash", gunFlash, { x: 0, y: 0.012, z: -R.muzzle }, this.gun, true);
    this.flash.enabled = false;
  }
  shot() {
    this.fired = true;
  }
  /** `eye`: the camera, when it is at the gun. */
  draw(pose: Pose, looks: Look, tick: number, drum: number | undefined, eye?: pc.Entity) {
    if (this.fired) this.firedAt = tick;
    this.fired = false;
    if (this.firedAt > tick) this.firedAt = -100;
    const since = tick - this.firedAt,
      out = -(R.reach - Math.max(0, 1 - since / 2.5) * 0.028),
      rel = looks.yaw - pose.yaw;
    if (eye) {
      this.gun.setRotation(eye.getRotation());
      this.gun.setPosition(eye.getWorldTransform().transformPoint(at1.set(0, -R.below, out)));
    } else {
      attitude({ ...looks, roll: pose.roll * 0.55 * Math.cos(rel) }, q3);
      const e = gunnerEye(pose, looks);
      attitude(pose, q1.clone()).transformVector(at1.set(e.x, e.y, e.z), at1);
      q3.transformVector(at2.set(0, -R.below, out), at2);
      this.gun.setRotation(q3);
      this.gun.setPosition(pose.x + at1.x + at2.x, pose.y + at1.y + at2.y, pose.z + at1.z + at2.z);
    }
    this.manned = eye ? this.parts : undefined;
    poseMounted(this.parts, drum);
    this.mount.setLocalEulerAngles(0, -rel * deg, 0);
    // The bow reaches from the ring to the gun, however he holds it.
    const c = ringGunParts.cradle,
      cradle = this.gun.getWorldTransform().transformPoint(at1.set(c.x, c.y, c.z)),
      ring = this.mount.getWorldTransform();
    this.legs.forEach((leg, i) => {
      const foot = ring.transformPoint(at2.set(ringFeet[i].x, ringFeet[i].y, ringFeet[i].z));
      leg.setPosition(foot);
      leg.lookAt(cradle);
      leg.setLocalScale(1, 1, foot.distance(cradle));
    });
    this.flash.enabled = since < 0.8;
    if (this.flash.enabled) this.flash.setLocalEulerAngles(0, 0, (Math.floor(this.firedAt * 2) * 47) % 360);
  }
}
