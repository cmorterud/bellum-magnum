// The patrol car's model and per-frame pose (src/sidecar.ts holds the
// simulation). Built from boxes and cylinders like the props: a light open
// car on a Model T style chassis in field paint, a brass radiator and lamps,
// two front seats, a slatted bed behind with a pedestal machine gun that
// turns all the way round, a spare tyre and cans on the tail. Wheels turn
// with the distance travelled, the front wheels turn with the steering, the
// body rolls a touch into turns and shakes with the engine. A wreck is
// charred and sits low on burst tyres. Local -Z is forward, +X to the right.
import * as pc from "playcanvas";
import { angleDelta } from "./awareness";
import type { Game } from "./simulation";
import { gunAt, gunPivot, sidecarRules, type Sidecar } from "./sidecar";

type Cube = (name: string, x: number, y: number, z: number, w: number, h: number, d: number, c: string, solid?: boolean, parent?: pc.Entity) => pc.Entity;
type Material = (c: string) => pc.StandardMaterial;

const wheelRadius = 0.4;
const gunTurn = new pc.Quat(), gunLay = new pc.Quat();
const postFoot = new pc.Vec3(), postFootWorld = new pc.Vec3(), postTop = new pc.Vec3(), postSpan = new pc.Vec3(), postMid = new pc.Vec3(), postTurn = new pc.Quat();
const postYoke = new pc.Vec3(0, -0.12, 0);
const palette = {
  blue: { paint: "#4f5a4a", trim: "#34392f" },
  red: { paint: "#555447", trim: "#3a382f" },
  steel: "#2c2d2c",
  tyre: "#1d1c1b",
  leather: "#4a3424",
  brass: "#8a7240",
  timber: "#6b5236",
  canvas: "#77705a",
};

interface CarMesh {
  root: pc.Entity;
  frame: pc.Entity;
  // The front wheels' steering knuckles.
  steerers: pc.Entity[];
  wheels: pc.Entity[];
  // The pedestal head, riding the body; the gun turns on it level with the world.
  head: pc.Entity;
  // The pedestal post, stretched each frame from its foot on the bed to the head.
  post: pc.Entity;
  gun: pc.Entity;
  wrecked: boolean;
  lean: number;
}

export class SidecarView {
  private meshes = new Map<number, CarMesh>();
  constructor(private app: pc.Application, private cube: Cube, private material: Material) {}

  reset() {
    for (const m of this.meshes.values()) m.root.destroy();
    this.meshes.clear();
  }

  private cylinder(name: string, parent: pc.Entity, x: number, y: number, z: number, radius: number, length: number, c: string, axis: "x" | "y" | "z") {
    const e = new pc.Entity(name);
    e.addComponent("render", { type: "cylinder", material: this.material(c), castShadows: true, receiveShadows: true });
    e.setLocalPosition(x, y, z);
    e.setLocalScale(radius * 2, length, radius * 2);
    if (axis === "x") e.setLocalEulerAngles(0, 0, 90);
    if (axis === "z") e.setLocalEulerAngles(90, 0, 0);
    parent.addChild(e);
    return e;
  }

  // A wooden-spoked artillery wheel, hub at (x, wheelRadius, z) in its parent.
  private wheel(parent: pc.Entity, x: number, z: number) {
    const hub = new pc.Entity("wheel");
    hub.setLocalPosition(x, wheelRadius, z);
    parent.addChild(hub);
    this.cylinder("tyre", hub, 0, 0, 0, wheelRadius, 0.12, palette.tyre, "x");
    // The dark between the spokes, the spokes standing proud of it.
    this.cylinder("rim", hub, 0, 0, 0, wheelRadius * 0.8, 0.125, palette.steel, "x");
    this.cylinder("gap", hub, 0, 0, 0, wheelRadius * 0.74, 0.13, "#1f1e1c", "x");
    for (let i = 0; i < 6; i++) {
      const s = this.cube("spoke", 0, 0, 0, 0.15, wheelRadius * 1.48, 0.045, palette.timber, false, hub);
      s.setLocalEulerAngles(i * 30, 0, 0);
    }
    this.cylinder("hub cap", hub, 0, 0, 0, 0.07, 0.17, palette.brass, "x");
    return hub;
  }

  private build(b: Sidecar): CarMesh {
    const root = new pc.Entity("patrol car");
    this.app.root.addChild(root);
    const frame = new pc.Entity("frame");
    root.addChild(frame);
    const paint = palette[b.team].paint, trim = palette[b.team].trim;
    const r = sidecarRules, axle = r.wheelbase / 2, track = r.track;
    // Rear wheels on the frame; front wheels on knuckles that steer.
    const wheels = [this.wheel(frame, -track, axle), this.wheel(frame, track, axle)];
    const steerers: pc.Entity[] = [];
    for (const x of [-track, track]) {
      const knuckle = new pc.Entity("knuckle");
      knuckle.setLocalPosition(x, 0, -axle);
      frame.addChild(knuckle);
      wheels.push(this.wheel(knuckle, 0, 0));
      steerers.push(knuckle);
    }
    // Chassis rails, axles and the transverse springs.
    for (const x of [-0.4, 0.4]) this.cube("rail", x, 0.5, 0, 0.07, 0.12, 3.3, trim, false, frame);
    this.cube("front axle", 0, wheelRadius, -axle, track * 2, 0.07, 0.07, palette.steel, false, frame);
    this.cube("rear axle", 0, wheelRadius, axle, track * 2, 0.09, 0.09, palette.steel, false, frame);
    this.cube("front spring", 0, 0.62, -axle, 0.9, 0.06, 0.08, palette.steel, false, frame);
    this.cube("rear spring", 0, 0.62, axle, 0.9, 0.06, 0.08, palette.steel, false, frame);
    // Bonnet, brass radiator and lamps.
    this.cube("bonnet", 0, 0.86, -1.22, 0.62, 0.4, 0.95, paint, false, frame);
    this.cube("bonnet ridge", 0, 1.07, -1.22, 0.08, 0.03, 0.95, trim, false, frame);
    this.cube("radiator", 0, 0.88, -1.74, 0.66, 0.66, 0.1, palette.brass, false, frame);
    this.cube("radiator core", 0, 0.86, -1.8, 0.5, 0.5, 0.02, "#2a2722", false, frame);
    this.cylinder("filler cap", frame, 0, 1.24, -1.74, 0.04, 0.06, palette.brass, "y");
    for (const x of [-0.5, 0.5]) {
      this.cylinder("lamp", frame, x, 1.0, -1.7, 0.09, 0.16, palette.brass, "z");
      this.cube("lamp bracket", x * 0.8, 0.92, -1.68, 0.2, 0.03, 0.03, palette.steel, false, frame);
    }
    // Mudguards and running boards.
    for (const x of [-track, track]) {
      this.cube("front guard", x, wheelRadius * 2 + 0.06, -axle - 0.05, 0.2, 0.03, 0.75, paint, false, frame);
      this.cube("front guard tail", x, wheelRadius * 2 - 0.12, -axle + 0.42, 0.2, 0.03, 0.4, paint, false, frame).setLocalEulerAngles(35, 0, 0);
      this.cube("rear guard", x, wheelRadius * 2 + 0.06, axle, 0.22, 0.03, 0.85, paint, false, frame);
      this.cube("running board", x * 1.03, 0.42, -0.05, 0.2, 0.03, 1.3, trim, false, frame);
    }
    // The front: scuttle, steering column and wheel, two seats and their back.
    this.cube("scuttle", 0, 0.98, -0.66, 1.25, 0.24, 0.16, paint, false, frame);
    for (const x of [-0.64, 0.64]) this.cube("body side", x, 0.78, -0.08, 0.04, 0.42, 1.0, paint, false, frame);
    this.cube("floor", 0, 0.55, -0.1, 1.24, 0.04, 1.1, palette.timber, false, frame);
    this.cube("seat", 0, 0.68, 0.12, 1.2, 0.12, 0.5, palette.leather, false, frame);
    this.cube("seat back", 0, 0.98, 0.42, 1.24, 0.55, 0.1, palette.leather, false, frame);
    const column = this.cylinder("steering column", frame, -0.36, 0.95, -0.45, 0.025, 0.6, palette.steel, "z");
    column.setLocalEulerAngles(55, 0, 0);
    const wheel = this.cylinder("steering wheel", frame, -0.36, 1.18, -0.28, 0.17, 0.025, palette.timber, "z");
    wheel.setLocalEulerAngles(35, 0, 0);
    // The bed: slatted sides, tailboard, the pedestal and its stores.
    const bedFront = 0.5, bedBack = r.back - 0.02, bedMid = (bedFront + bedBack) / 2, bedLength = bedBack - bedFront;
    this.cube("bed floor", 0, 0.7, bedMid, 1.34, 0.05, bedLength, palette.timber, false, frame);
    for (const x of [-0.66, 0.66]) {
      this.cube("bed side low", x, 0.82, bedMid, 0.04, 0.12, bedLength, palette.timber, false, frame);
      this.cube("bed side high", x, 0.98, bedMid, 0.04, 0.08, bedLength, palette.timber, false, frame);
    }
    this.cube("tailboard", 0, 0.88, bedBack, 1.34, 0.32, 0.04, palette.timber, false, frame);
    this.cylinder("spare tyre", frame, 0, 0.95, bedBack + 0.1, wheelRadius * 0.95, 0.12, palette.tyre, "z");
    this.cube("fuel can left", -0.48, 0.88, bedBack - 0.2, 0.14, 0.3, 0.22, "#4c513f", false, frame);
    this.cube("fuel can right", 0.48, 0.88, bedBack - 0.2, 0.14, 0.3, 0.22, "#4c513f", false, frame);
    this.cube("ammunition box", 0.45, 0.82, bedFront + 0.22, 0.32, 0.2, 0.22, "#3f4a35", false, frame);
    this.cube("rolled tarpaulin", -0.42, 0.8, bedFront + 0.15, 0.42, 0.16, 0.18, palette.canvas, false, frame);
    const pz = -gunPivot.f;
    this.cube("pedestal foot", gunPivot.s, 0.75, pz, 0.34, 0.05, 0.34, palette.steel, false, frame);
    const post = this.cylinder("pedestal", root, 0, 0, 0, 0.05, 1, palette.steel, "y");
    for (const [x, z] of [[-0.15, 0], [0.15, 0], [0, -0.15], [0, 0.15]] as const)
      this.cube("pedestal stay", gunPivot.s + x / 2, 0.95, pz + z / 2, 0.03, 0.42, 0.03, palette.steel, false, frame).setLocalEulerAngles(z ? (z > 0 ? -20 : 20) : 0, 0, x ? (x > 0 ? 20 : -20) : 0);
    // The gun turns on the pedestal head: a cooling shroud, a pan magazine, stock and spade grips.
    // The head is placed in the world each frame where the simulation puts the
    // gun (gunAt), as the gunner's eye is, so the two keep together over bumps.
    const head = new pc.Entity("pedestal head");
    root.addChild(head);
    const gun = new pc.Entity("pedestal gun");
    head.addChild(gun);
    this.cylinder("gun yoke", head, 0, -0.07, 0, 0.06, 0.1, palette.steel, "y");
    this.cube("gun body", 0, 0, 0.08, 0.1, 0.13, 0.5, "#2f302d", false, gun);
    this.cylinder("gun shroud", gun, 0, 0.0, -0.45, 0.065, 0.62, "#3a3b37", "z");
    this.cylinder("gun muzzle", gun, 0, 0.0, -0.82, 0.03, 0.14, "#2a2a28", "z");
    this.cylinder("gun pan", gun, 0, 0.11, -0.02, 0.16, 0.05, "#3a3b37", "y");
    this.cube("gun stock", 0, -0.04, 0.45, 0.07, 0.11, 0.28, "#5b3f28", false, gun);
    this.cube("gun grip", 0, -0.12, 0.26, 0.04, 0.12, 0.04, "#5b3f28", false, gun);
    return { root, frame, steerers, wheels, head, post, gun, wrecked: false, lean: 0 };
  }

  /**
   * Where a rider's hands go, in the world, as last drawn: the driver's on
   * the steering wheel's rim, the gunner's on the gun's spade grips (left
   * hand first). Undefined for the passenger, who keeps his rifle.
   */
  handHolds(id: number, seat: string): [pc.Vec3, pc.Vec3] | undefined {
    const m = this.meshes.get(id);
    if (!m) return undefined;
    if (seat === "driver") {
      const t = m.frame.getWorldTransform();
      return [t.transformPoint(new pc.Vec3(-0.5, 1.2, -0.3)), t.transformPoint(new pc.Vec3(-0.22, 1.2, -0.3))];
    }
    if (seat === "gunner") {
      const t = m.gun.getWorldTransform();
      return [t.transformPoint(new pc.Vec3(-0.09, -0.03, 0.42)), t.transformPoint(new pc.Vec3(0.09, -0.03, 0.42))];
    }
    return undefined;
  }

  /**
   * look: the local soldier's own view this frame. When he works a car's gun
   * the gun follows that view, not the last tick's lay, so it stays still
   * in his sights while the car bucks under it.
   */
  draw(g: Game, alpha: number, look?: { id: number; yaw: number; pitch: number }) {
    const list = g.sidecars?.list ?? [];
    for (const [id, m] of this.meshes)
      if (!list.some((b) => b.id === id)) { m.root.destroy(); this.meshes.delete(id); }
    for (const b of list) {
      let m = this.meshes.get(b.id);
      if (!m) this.meshes.set(b.id, (m = this.build(b)));
      const p = b.previous, lerp = (a: number, c: number) => a + (c - a) * alpha;
      const yaw = p.yaw + angleDelta(p.yaw, b.yaw) * alpha;
      const wreck = b.state === "wreck";
      // A touch of body roll out of turns; an engine shake while it runs.
      const want = wreck ? 0 : b.steer * Math.min(1, Math.abs(b.speed) / 10) * 0.06;
      m.lean += (want - m.lean) * 0.2;
      // The engine shake, but not under the local soldier's own eye.
      const aboard = look !== undefined && Object.values(b.seats).includes(look.id);
      const shake = wreck || aboard ? 0 : Math.sin((g.tick + alpha) * 2.7 + b.id) * (0.004 + 0.006 * b.effort);
      m.root.setPosition(lerp(p.x, b.x), lerp(p.y, b.y) + shake - (wreck ? 0.15 : 0), lerp(p.z, b.z));
      m.root.setEulerAngles(0, (-yaw * 180) / Math.PI, 0);
      m.frame.setLocalEulerAngles((lerp(p.pitch, b.pitch) * 180) / Math.PI, 0, ((-lerp(p.roll, b.roll) + m.lean + (wreck ? 0.08 : 0)) * 180) / Math.PI);
      for (const k of m.steerers) k.setLocalEulerAngles(0, (-b.steer * 180) / Math.PI, 0);
      const spin = ((b.travel - (b.speed / 30) * (1 - alpha)) / wheelRadius) * (180 / Math.PI);
      for (const w of m.wheels) w.setLocalEulerAngles(-spin, 0, 0);
      // The gun is laid in the world (yaw, then pitch) whatever the body's
      // pitch and roll over the ground; the local gunner's gun follows his view.
      const mine = look !== undefined && b.seats.gunner === look.id;
      const was = gunAt({ ...b, ...p }), now = gunAt(b);
      m.head.setPosition(lerp(was.x, now.x), lerp(was.y, now.y) - (wreck ? 0.15 : 0), lerp(was.z, now.z));
      // The post runs from its foot on the bed (riding the body) up into the
      // head (where the gun is laid), so the gun always sits on its stand.
      const foot = m.frame.getWorldTransform().transformPoint(postFoot.set(gunPivot.s, 0.75, -gunPivot.f), postFootWorld);
      const top = postTop.copy(m.head.getPosition()).add(postYoke);
      postSpan.sub2(top, foot);
      const length = Math.max(0.1, postSpan.length());
      m.post.setPosition(postMid.add2(foot, top).mulScalar(0.5));
      m.post.setRotation(postTurn.setFromDirections(pc.Vec3.UP, postSpan.normalize()));
      m.post.setLocalScale(0.1, length, 0.1);
      const aimYaw = mine ? look.yaw : b.aimYaw;
      const aimPitch = mine ? Math.max(-sidecarRules.gunDepress, Math.min(sidecarRules.gunElevate, look.pitch)) : b.aimPitch;
      m.gun.setRotation(gunTurn.setFromEulerAngles(0, (-aimYaw * 180) / Math.PI, 0).mul(gunLay.setFromEulerAngles((aimPitch * 180) / Math.PI, 0, 0)));
      if (wreck && !m.wrecked) {
        m.wrecked = true;
        for (const render of m.root.findComponents("render") as pc.RenderComponent[])
          for (const mi of render.meshInstances) mi.material = this.material("#2b2723");
      }
    }
  }
}
