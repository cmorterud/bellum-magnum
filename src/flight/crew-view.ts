// A machine the players fly in the Dawn Patrol, drawn with all that shows from
// close by: her crew and what each has his hands on, the gun on its ring, the
// bombs, the dials, and the trouble she is in. One for each crew of players;
// src/flight/view.ts draws the machine itself and puts the camera in her.
import * as pc from "playcanvas";
import type { BattleFxCore as BattleFx } from "../battle-fx";
import type { V3 } from "../engine/vec";
import { patrolRules } from "../missions/dawn/rules";
import type { FlightCrew, MissionState, Plane } from "../missions/types";
import { poseMounted, type MountedParts } from "../render/mounted-gun";
import {
  airman,
  brisfit,
  brisfitElevator,
  brisfitRudder,
  gunFlash,
  ringDrum,
  ringFeet,
  ringGun,
  ringGunParts,
  ringHandle,
  ringLeg,
  ringMount,
} from "./aircraft";
import { aerodrome } from "./land";
import { attitude, type Pose } from "./pose";
import { gunnerEye, ringGunRules, wingEye } from "./ring-gun";
import { bomb } from "./scenery";
import { Shape, tint } from "./shape";
import { mechanic, type Stage } from "./squadron-view";

const deg = 180 / Math.PI;
const q3 = new pc.Quat(),
  at1 = new pc.Vec3(),
  at2 = new pc.Vec3();
/** What a player's screen makes of one machine: which seat of hers he is in, and what the man on her gun is doing. */
export interface CrewSeen {
  flies: boolean;
  mans: boolean;
  /** Seen from outside, whoever is in her. */
  outside: boolean;
  look: { yaw: number; pitch: number };
  gunner?: { yaw: number; pitch: number; drum?: number };
  camera: pc.Entity;
  core: BattleFx;
}
export type Tracer = { x: number; y: number; z: number; vx: number; vy: number; vz: number; at: number };

/** Smoke or petrol left behind her, a puff every so often. */
export class Trail {
  private carry = 0;
  private seed = 1;
  puff(core: BattleFx, at: V3, tail: V3, v: V3, load: number, cough: boolean, dt: number, every: number) {
    this.carry += dt;
    if (this.carry < every) return;
    this.carry = 0;
    core.exhaust(
      { x: at.x + tail.x * 3, y: at.y + tail.y * 3, z: at.z + tail.z * 3 },
      { x: v.x * 0.25, y: v.y * 0.25, z: v.z * 0.25 },
      load,
      this.seed++,
      cough,
    );
  }
}

export class CrewView {
  private rudder: pc.Entity;
  private elevator: pc.Entity;
  private racks: pc.Entity[] = [];
  private pilot: pc.Entity;
  private gunner: pc.Entity;
  private gun!: pc.Entity;
  private mount!: pc.Entity;
  private legs: pc.Entity[] = [];
  private flash!: pc.Entity;
  private noseFlash!: pc.Entity;
  private hands: pc.Entity[] = [];
  /** The rear gun and what hands work on it. */
  lewis!: MountedParts;
  /** The player at this screen has it. */
  manned = false;
  /** Rounds it has fired since it was last drawn. */
  fired = 0;
  private firedAt = -100;
  private climber?: pc.Entity;
  private spray = 0;
  private seed = 1;
  private trail = new Trail();
  private turn = new pc.Quat();
  constructor(
    private stage: Stage,
    private root: pc.Entity,
    glow: pc.StandardMaterial,
  ) {
    const hinge = (name: string, make: () => Shape, o: V3) => {
      const e = stage.place(name, stage.shape(name, make), root);
      e.setLocalPosition(o.x, o.y, o.z);
      return e;
    };
    this.rudder = hinge("rudder", brisfitRudder, brisfit.rudder);
    this.elevator = hinge("elevator", () => brisfitElevator(), brisfit.elevator);
    this.pilot = hinge("pilot", () => airman(), brisfit.pilotEye);
    this.gunner = hinge("observer", () => airman(true), brisfit.gunnerEye);
    this.buildGun(hinge, glow);
    this.hands = brisfit.dials.map((d) =>
      hinge(
        "dial hand",
        () => {
          const s = new Shape();
          s.box(0, 0.026, 0, 0.007, 0.06, 0.003, tint("#f0e6c8"));
          return s;
        },
        { x: d.x, y: d.y, z: brisfit.dash + 0.018 },
      ),
    );
    this.racks = Array.from({ length: 10 }, (_, i) =>
      hinge("bomb", bomb, { x: (i % 2 ? 1 : -1) * (0.75 + Math.floor(i / 2) * 0.33), y: -1.12 + Math.floor(i / 2) * 0.01, z: -0.95 }),
    );
  }
  private buildGun(hinge: (name: string, make: () => Shape, o: V3) => pc.Entity, glow: pc.StandardMaterial) {
    this.gun = hinge("ring gun", ringGun, brisfit.ring);
    this.mount = hinge("gun ring", ringMount, brisfit.ring);
    this.legs = ringFeet.map(() => hinge("gun bow", ringLeg, brisfit.ring));
    const part = (name: string, make: () => Shape, at: readonly [number, number, number]) => {
      const e = this.stage.place(name, this.stage.shape(name, make), this.gun);
      e.setLocalPosition(...at);
      return e;
    };
    const drum = part("drum", ringDrum, ringGunParts.drum),
      handle = part("cocking handle", ringHandle, ringGunParts.handle);
    this.lewis = {
      style: "pan",
      frame: this.gun,
      feed: drum,
      feedAt: new pc.Vec3(...ringGunParts.drum),
      crank: { joint: handle, at: new pc.Vec3(...ringGunParts.handle), knob: [0.045, 0, 0], turn: 0, draw: 0.1 },
      grips: ringGunParts.grips,
      upright: true,
    };
    const flash = (parent: pc.Entity) => {
      const e = this.stage.place("gun flash", this.stage.shape("gun flash", gunFlash), parent, false, glow);
      e.enabled = false;
      return e;
    };
    this.flash = flash(this.gun);
    this.flash.setLocalPosition(0, 0.012, -ringGunRules.muzzle);
    this.noseFlash = flash(this.root);
    this.noseFlash.setLocalPosition(0, 0.45, -2.75);
  }
  /** Everything about her for this frame; `engine` is how hard it runs, 0 to 1. Returns the rounds that have just left the gun at this screen. */
  draw(o: CrewSeen, p: Plane, c: FlightCrew, m: MissionState, pose: Pose, engine: number, tick: number, dt: number, tail: V3): Tracer[] {
    const v = { x: p.vx * 30, y: p.vy * 30, z: p.vz * 30 };
    attitude(pose, this.turn);
    this.rudder.setLocalEulerAngles(0, Math.max(-24, Math.min(24, p.turn * 900)), 0);
    this.elevator.setLocalEulerAngles(Math.max(-20, Math.min(20, -(p.nod ?? 0) * 700)), 0, 0);
    // Trouble shows behind her: petrol streaming from the tank, then smoke, then fire.
    if (c.leak !== undefined) this.trail.puff(o.core, pose, tail, v, 0.95, false, dt, 0.05);
    if (c.hp < 45) this.trail.puff(o.core, pose, tail, v, 0.2, c.hp < 25, dt, c.hp < 25 ? 0.05 : 0.1);
    if (c.hp <= 0) o.core.skyFire(8400 + p.id, pose, 0.35, dt);
    this.pilot.enabled = !o.flies || o.outside;
    this.gunner.enabled = (!o.mans || o.outside) && !c.fire?.out;
    this.drawFire(c, o.core, v, o.mans && !o.outside, tick, dt);
    this.racks.forEach((e, i) => (e.enabled = i < c.bombs));
    const tracers = this.drawGun(o, pose, o.mans && !o.outside && !c.fire?.out, tick, v);
    const vickers = tick - c.firedAt;
    this.noseFlash.enabled = vickers >= 0 && vickers < 1;
    if (this.noseFlash.enabled) this.noseFlash.setLocalEulerAngles(0, 0, (c.firedAt * 47) % 360);
    // His dials: air speed, height, revolutions and petrol.
    const left = m.deadline ? Math.max(0, Math.min(1, (m.deadline - tick) / 24000)) : 1,
      reads = [c.speed / 70, (pose.y - aerodrome.y) / 620, engine + Math.sin((tick / 30) * 31) * 0.01, left];
    this.hands.forEach((e, i) => e.setLocalEulerAngles(0, 0, 135 - 270 * Math.max(0, Math.min(1, reads[i]))));
    return tracers;
  }
  /** Flames out of the cowling, and the gunner on the wing with his extinguisher on them. */
  private drawFire(a: FlightCrew, core: BattleFx, v: V3, mans: boolean, tick: number, dt: number) {
    const out = a.fire?.out ?? 0,
      left = a.fire?.left ?? 0,
      root = this.root.getWorldTransform();
    if (left > 0)
      core.skyFire(8420 + a.id, root.transformPoint(at1.set(0.1, 0.45, -2)), 0.25 + 0.75 * left, dt, 0.075, {
        x: v.x * 0.93,
        y: v.y * 0.93,
        z: v.z * 0.93,
      });
    if (out > 0 && !this.climber) {
      this.climber = this.stage.place(
        "man on the wing",
        this.stage.shape("man on the wing", () => mechanic("#4a3222", "#38261a")),
        this.root,
      );
    }
    if (this.climber) this.climber.enabled = out > 0 && !mans;
    if (!out) return;
    const e = wingEye(out);
    this.climber!.setLocalPosition(e.x, e.y - 1.5, e.z);
    // Down on one knee to the wind, facing the engine.
    this.climber!.setLocalEulerAngles(-12, 25 + Math.sin(tick / 7) * 4, 0);
    this.spray -= dt;
    if (out < 1 || left <= 0 || this.spray > 0) return;
    this.spray = 0.05;
    core.steam(root.transformPoint(at1.set(0.45, 0.45, -1.8 - Math.random() * 0.4)), this.seed++, 2.2);
  }
  // The gun lies along the observer's look, on the side of the ring he has pulled it to.
  private drawGun(o: CrewSeen, pose: Pose, mans: boolean, tick: number, own: V3): Tracer[] {
    const G = ringGunRules,
      looks = mans ? o.look : (o.gunner ?? { yaw: pose.yaw + Math.PI, pitch: 0.1 }),
      rel = looks.yaw - pose.yaw;
    if (this.fired) this.firedAt = tick;
    if (this.firedAt > tick) this.firedAt = -100;
    const since = tick - this.firedAt,
      kick = Math.max(0, 1 - since / 2.5) * 0.028;
    if (mans) {
      // Under his own eye, wherever the machine and her shaking have put it.
      this.gun.setRotation(o.camera.getRotation());
      this.gun.setPosition(o.camera.getWorldTransform().transformPoint(at1.set(0, -G.below, -(G.reach - kick))));
    } else {
      const roll = pose.roll * 0.55 * Math.cos(rel);
      this.gun.setRotation(attitude({ yaw: looks.yaw, pitch: looks.pitch, roll }, q3));
      const e = gunnerEye(pose, looks);
      this.turn.transformVector(at1.set(e.x, e.y, e.z), at1);
      q3.transformVector(at2.set(0, -G.below, -(G.reach - kick)), at2);
      this.gun.setPosition(pose.x + at1.x + at2.x, pose.y + at1.y + at2.y, pose.z + at1.z + at2.z);
    }
    this.manned = mans;
    poseMounted(this.lewis, o.gunner?.drum);
    this.gunner.setLocalEulerAngles(0, -rel * deg, 0);
    this.mount.setLocalEulerAngles(0, -rel * deg, 0);
    // The bow reaches from the ring to the gun, however he holds it.
    const c = ringGunParts.cradle,
      cradle = this.gun.getWorldTransform().transformPoint(at1.set(c.x, c.y, c.z)),
      ring = this.mount.getWorldTransform();
    this.legs.forEach((leg, i) => {
      const f = ringFeet[i],
        foot = ring.transformPoint(at2.set(f.x, f.y, f.z));
      leg.setPosition(foot);
      leg.lookAt(cradle);
      leg.setLocalScale(1, 1, foot.distance(cradle));
    });
    this.flash.enabled = since < 0.8;
    if (this.flash.enabled) this.flash.setLocalEulerAngles(0, 0, (Math.floor(this.firedAt * 2) * 47) % 360);
    const fired = this.fired,
      tracers: Tracer[] = [];
    this.fired = 0;
    if (!mans) return tracers;
    // His rounds leave the barrel he sees, across his line of sight at the range the sights are set for.
    const eye = o.camera.getPosition(),
      n = o.camera.forward;
    for (let i = 0; i < fired; i++) {
      const from = this.gun.getWorldTransform().transformPoint(at1.set(0, 0.012, -G.muzzle)),
        d = at2.set(eye.x + n.x * G.zero - from.x, eye.y + n.y * G.zero - from.y, eye.z + n.z * G.zero - from.z).normalize();
      tracers.push({
        x: from.x,
        y: from.y,
        z: from.z,
        vx: d.x * patrolRules.muzzle + own.x,
        vy: d.y * patrolRules.muzzle + own.y,
        vz: d.z * patrolRules.muzzle + own.z,
        at: tick,
      });
    }
    return tracers;
  }
}
