// The two-seater a gunner rides over a mission's battlefield (src/missions/eye/plane.ts):
// the same Bristol Fighter as the Dawn Patrol's, his eye and gun at its ring,
// the smoke when she is hit, and the one that has come down between the lines.
import * as pc from "playcanvas";
import type { BattleFxCore } from "../battle-fx";
import { airman, brisfit, brisfitBody, brisfitElevator, brisfitRudder, propeller } from "../flight/aircraft";
import { gunnerEye } from "../flight/ring-gun";
import { attitude } from "../flight/pose";
import { RingGunView } from "../flight/ring-gun-view";
import { bomb } from "../flight/scenery";
import { Shape, tint } from "../flight/shape";
import type { MissionState, Plane } from "../missions/types";

type Look = { yaw: number; pitch: number };
/** Where she is at `tick`, carried on from when she was last flown a step. */
export function planeAt(p: Plane, tick: number) {
  const late = Math.max(-6, Math.min(6, tick - p.at));
  return {
    x: p.x + p.vx * late,
    y: p.y + p.vy * late,
    z: p.z + p.vz * late,
    yaw: p.yaw + p.turn * late,
    pitch: p.pitch + (p.nod ?? 0) * late,
    roll: p.roll + (p.lean ?? 0) * late,
  };
}

export class EyePlaneView {
  readonly root = new pc.Entity("the two-seater");
  private solid = new pc.StandardMaterial();
  private blurred = new pc.StandardMaterial();
  private glow = new pc.StandardMaterial();
  private meshes = new Map<string, pc.Mesh>();
  private body: pc.Entity;
  private wreck: pc.Entity;
  private blur: pc.Entity;
  private prop: pc.Entity;
  private rudder: pc.Entity;
  private elevator: pc.Entity;
  private gunner: pc.Entity;
  private racks: pc.Entity[];
  private gun: RingGunView;
  private eye = new pc.Vec3();
  private turn = new pc.Quat();
  private smoke = 0;
  private puff = 1;
  constructor(
    private app: pc.AppBase,
    parent: pc.Entity,
  ) {
    parent.addChild(this.root);
    const s = this.solid;
    s.diffuseVertexColor = true;
    s.gloss = 0.28;
    s.cull = pc.CULLFACE_NONE;
    s.update();
    const b = this.blurred;
    b.diffuseVertexColor = true;
    b.opacityVertexColor = true;
    b.opacityVertexColorChannel = "a";
    b.blendType = pc.BLEND_NORMAL;
    b.depthWrite = false;
    b.cull = pc.CULLFACE_NONE;
    b.update();
    const f = this.glow;
    f.diffuse = new pc.Color(0, 0, 0);
    f.emissive = new pc.Color(1, 1, 1);
    f.emissiveVertexColor = true;
    f.emissiveIntensity = 3;
    f.useLighting = false;
    f.useFog = false;
    f.blendType = pc.BLEND_ADDITIVEALPHA;
    f.depthWrite = false;
    f.cull = pc.CULLFACE_NONE;
    f.update();

    this.body = this.hang("aeroplane", () => brisfitBody(), { x: 0, y: 0, z: 0 }, this.root);
    const on = (name: string, make: () => Shape, at: { x: number; y: number; z: number }, e = this.body, glow = false) =>
      this.hang(name, make, at, e, glow ? this.glow : this.solid);
    this.prop = on("propeller", () => propeller(), brisfit.prop);
    this.prop.enabled = false;
    this.blur = this.hang(
      "propeller blur",
      () => {
        const disc = new Shape();
        disc.disc([0, 0, 0], [0, 0, 1], 1.46, tint("#8a7a5c"), 28);
        for (let i = 0; i < disc.colors.length; i += 4) disc.colors[i + 3] = i === 0 ? 0.02 : 0.17;
        return disc;
      },
      brisfit.prop,
      this.body,
      this.blurred,
    );
    this.rudder = on("rudder", brisfitRudder, brisfit.rudder);
    this.elevator = on("elevator", () => brisfitElevator(), brisfit.elevator);
    on("pilot", () => airman(), brisfit.pilotEye);
    this.gunner = on("observer", () => airman(true), brisfit.gunnerEye);
    this.racks = Array.from({ length: 8 }, (_, i) =>
      on("bomb", bomb, { x: (i % 2 ? 1 : -1) * (0.75 + Math.floor(i / 2) * 0.33), y: -1.12, z: -0.95 }),
    );
    this.gun = new RingGunView(on);
    // Down on her nose, with the propeller stopped where it broke.
    this.wreck = this.hang("wrecked aeroplane", () => brisfitBody(), { x: 0, y: 0, z: 0 }, this.root);
    on("rudder", brisfitRudder, brisfit.rudder, this.wreck).setLocalEulerAngles(0, 18, 0);
    on("elevator", () => brisfitElevator(), brisfit.elevator, this.wreck).setLocalEulerAngles(14, 0, 0);
    on("propeller", () => propeller(), brisfit.prop, this.wreck).setLocalEulerAngles(0, 0, 63);
    this.body.enabled = this.wreck.enabled = false;
  }
  private hang(name: string, make: () => Shape, at: { x: number; y: number; z: number }, on: pc.Entity, material = this.solid) {
    let m = this.meshes.get(name);
    if (!m) {
      const s = make();
      m = new pc.Mesh(this.app.graphicsDevice);
      m.setPositions(s.positions);
      m.setNormals(s.normals);
      m.setColors(s.colors);
      m.setIndices(s.indices);
      m.update(pc.PRIMITIVE_TRIANGLES);
      m.incRefCount();
      this.meshes.set(name, m);
    }
    const e = new pc.Entity(name),
      lit = material === this.solid;
    e.addComponent("render", { meshInstances: [new pc.MeshInstance(m, material, e)], castShadows: lit, receiveShadows: lit });
    on.addChild(e);
    e.setLocalPosition(at.x, at.y, at.z);
    return e;
  }

  /** What the player's hands are on, while he has the gun. */
  get rearGun() {
    return this.gun.manned;
  }
  shot() {
    this.gun.shot();
  }

  /** Puts the camera at the gunner's eye. */
  look(camera: pc.Entity, m: MissionState | null | undefined, look: Look, tick: number, shake: boolean) {
    const own = m?.planes?.find((p) => p.side === "ours");
    if (!own) return;
    const pose = planeAt(own, tick),
      seat = gunnerEye(pose, look),
      t = tick / 30,
      // She shivers, and more when she dives or burns.
      rough = (0.25 + (m!.eye?.way === "pass" ? 0.35 : 0) + (m!.eye?.fire ? 0.5 : 0)) * (shake ? 1 : 0.2);
    this.eye.set(
      seat.x + (Math.sin(t * 47) * 0.6 + Math.sin(t * 31.3) * 0.4) * rough * 0.007,
      seat.y + (Math.sin(t * 58 + 1) * 0.6 + Math.sin(t * 23.7) * 0.4) * rough * 0.011,
      seat.z,
    );
    attitude(pose, this.turn).transformVector(this.eye, this.eye);
    this.eye.x += pose.x;
    this.eye.y += pose.y;
    this.eye.z += pose.z;
    camera.setPosition(this.eye);
    const c = Math.cos(look.pitch);
    camera.lookAt(
      this.eye.x + Math.sin(look.yaw) * c * 20,
      this.eye.y + Math.sin(look.pitch) * 20,
      this.eye.z - Math.cos(look.yaw) * c * 20,
    );
    // The horizon tips with her, less than she does, and the other way round when he looks aft.
    camera.rotateLocal(0, 0, (-pose.roll * 0.45 * Math.cos(look.yaw - pose.yaw) * 180) / Math.PI);
  }

  draw(o: {
    mission: MissionState | null | undefined;
    core: BattleFxCore;
    tick: number;
    dt: number;
    /** Where the gunner looks, how far he is through changing the drum, and the camera when it is his eye. */
    look: Look;
    drum?: number;
    eye?: pc.Entity;
  }) {
    const { mission: m, core, tick, dt } = o,
      own = m?.planes?.find((p) => p.side === "ours"),
      down = m?.planes?.find((p) => p.side === "wreck");
    this.wreck.enabled = !!down;
    if (down) {
      this.wreck.setPosition(down.x, down.y, down.z);
      this.wreck.setRotation(attitude(down, this.turn));
    }
    this.body.enabled = !!own;
    this.gun.manned = undefined;
    if (!m || !own) return;
    const pose = planeAt(own, tick);
    this.body.setPosition(pose.x, pose.y, pose.z);
    this.body.setRotation(attitude(pose, this.turn));
    this.blur.setLocalEulerAngles(0, 0, (tick * 23) % 360);
    this.rudder.setLocalEulerAngles(0, Math.max(-24, Math.min(24, own.turn * 900)), 0);
    this.elevator.setLocalEulerAngles(Math.max(-20, Math.min(20, -(own.nod ?? 0) * 700)), 0, 0);
    this.gunner.enabled = !o.eye;
    this.gunner.setLocalEulerAngles(0, (-(o.look.yaw - pose.yaw) * 180) / Math.PI, 0);
    this.racks.forEach((e, i) => (e.enabled = i < m.tally.bombs));
    this.gun.draw(pose, o.look, tick, o.drum, o.eye);
    // Trouble shows behind her: smoke, then fire out of the cowling.
    const way = { x: own.vx * 30, y: own.vy * 30, z: own.vz * 30 },
      fire = m.eye?.fire ?? 0,
      at = this.body.getWorldTransform().transformPoint(new pc.Vec3(0.1, 0.45, -2));
    if (fire > 0) core.skyFire(8002, at, 0.3 + 0.7 * fire, dt, 0.075, { x: way.x * 0.93, y: way.y * 0.93, z: way.z * 0.93 });
    this.smoke -= dt;
    if ((m.tally.plane < 45 || fire > 0) && this.smoke <= 0) {
      this.smoke = m.tally.plane < 25 ? 0.05 : 0.1;
      const tail = this.body.getWorldTransform().transformPoint(new pc.Vec3(0, 0.3, 1.2));
      core.exhaust(tail, { x: way.x * 0.25, y: way.y * 0.25, z: way.z * 0.25 }, 0.2, this.puff++, fire > 0 || m.tally.plane < 25);
    }
  }
  destroy() {
    this.root.destroy();
    for (const m of this.meshes.values()) m.destroy();
    for (const m of [this.solid, this.blurred, this.glow]) m.destroy();
  }
}
