// A machine the players fly in the Dawn Patrol, drawn with all that shows from
// close by: her crew and what each has his hands on, the gun on its ring, the
// bombs, the dials, and the trouble she is in. One for each crew of players;
// src/flight/view.ts draws the machine itself and puts the camera in her.
import * as pc from "playcanvas";
import type { BattleFxCore as BattleFx } from "../battle-fx";
import type { V3 } from "../engine/vec";
import { patrolRules } from "../missions/dawn/rules";
import type { FlightCrew, MissionState, Plane } from "../missions/types";
import { airman, brisfitElevator, brisfitRudder, gunFlash } from "./aircraft";
import { brisfit } from "./brisfit";
import { aerodrome } from "./land";
import { attitude, type Pose } from "./pose";
import { ringGunRules, wingEye } from "./ring-gun";
import { RingGunView } from "./ring-gun-view";
import { bomb } from "./scenery";
import { Shape, type Solid, tint } from "./shape";
import { mechanic, type Stage } from "./squadron-view";

const deg = 180 / Math.PI;
const at1 = new pc.Vec3(),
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
  private gun: RingGunView;
  private noseFlash: pc.Entity;
  private hands: pc.Entity[] = [];
  /** The rear gun and what hands work on it, while the player at this screen has it. */
  get manned() {
    return this.gun.manned;
  }
  /** She is a wreck: nobody has the gun any more. */
  leave() {
    this.gun.manned = undefined;
  }
  /** Rounds it has fired since it was last drawn. */
  fired = 0;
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
    const hinge = (name: string, make: () => Solid, o: V3) => {
      const e = stage.place(name, stage.shape(name, make), root);
      e.setLocalPosition(o.x, o.y, o.z);
      return e;
    };
    this.rudder = hinge("rudder", () => stage.made("rudder") ?? brisfitRudder(), brisfit.rudder);
    this.elevator = hinge("elevator", () => stage.made("elevator") ?? brisfitElevator(), brisfit.elevator);
    this.pilot = hinge("pilot", () => stage.made("pilot") ?? airman(), brisfit.pilotEye);
    this.gunner = hinge("observer", () => stage.made("observer") ?? airman(true), brisfit.gunnerEye);
    // In her shadow a man or a hinge makes no odds, and each would be drawn again for every ring of it.
    for (const e of [this.rudder, this.elevator, this.pilot, this.gunner]) e.render!.castShadows = false;
    this.gun = new RingGunView((name, make, o, on = root, lit) => {
      const e = stage.place(name, stage.shape(name, make), on, !lit, lit ? glow : undefined);
      e.setLocalPosition(o.x, o.y, o.z);
      return e;
    });
    this.noseFlash = stage.place("gun flash", stage.shape("gun flash", gunFlash), root, false, glow);
    this.noseFlash.enabled = false;
    this.noseFlash.setLocalPosition(0, 0.45, -2.75);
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
    const looks = mans ? o.look : (o.gunner ?? { yaw: pose.yaw + Math.PI, pitch: 0.1 });
    if (this.fired) this.gun.shot();
    this.gun.draw(pose, looks, tick, o.gunner?.drum, mans ? o.camera : undefined);
    this.gunner.setLocalEulerAngles(0, (pose.yaw - looks.yaw) * deg, 0);
    const fired = this.fired,
      tracers: Tracer[] = [];
    this.fired = 0;
    if (!mans) return tracers;
    // His rounds leave the barrel he sees, across his line of sight at the range the sights are set for.
    const eye = o.camera.getPosition(),
      n = o.camera.forward;
    for (let i = 0; i < fired; i++) {
      const from = this.gun.muzzle(at1),
        d = at2
          .set(eye.x + n.x * ringGunRules.zero - from.x, eye.y + n.y * ringGunRules.zero - from.y, eye.z + n.z * ringGunRules.zero - from.z)
          .normalize();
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
