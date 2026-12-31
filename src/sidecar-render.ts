// The patrol car's model and per-frame pose (src/sidecar.ts holds the
// simulation). A Model T light patrol car in field paint, built as merged,
// vertex-coloured meshes (src/car-geometry.ts): the body, four wooden
// artillery wheels, the steering wheel and the pedestal Lewis gun, so a car
// is a handful of draw calls. Wheels turn with the distance travelled, the
// front wheels and the steering wheel with the steering, the body rolls a
// touch into turns and shakes with the engine; the exhaust puffs at the
// engine's beat, the rear wheels throw dust or mud and press tyre tracks.
// A wreck is charred and sits low on burst tyres. Local -Z is forward, +X
// to the right.
import type { RenderScene } from "./render/scene";
import { vehicleUv1 } from "./vehicle-surfaces";
import * as pc from "playcanvas";
import { angleDelta } from "./awareness";
import type { BattleFxCore } from "./battle-fx";
import { poseMounted, type MountedParts } from "./render/mounted-gun";
import {
  carBodyGeometry,
  carGunGeometry,
  carGunHandle,
  carGunHandleGeometry,
  carGunPan,
  carGunPanGeometry,
  carSteeringWheelGeometry,
  carWheelGeometry,
  carWheelRadius,
  steeringGrips,
} from "./car-geometry";
import type { Work } from "./engine/sliced-work";
import type { GlbPart } from "./glb-read";
import { blenderCar } from "./render/blender-car";
import { undustedMaterial } from "./render/blender-tank";
import { vehicleModel } from "./render/vehicle-models";
import { MotorcycleView } from "./motorcycle-render";
import { gunAt, gunPivot, sidecarRules, type Sidecar } from "./sidecar";
import type { TankMeshData } from "./tank-geometry";

type Cube = (
  name: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  c: string,
  solid?: boolean,
  parent?: pc.Entity,
) => pc.Entity;
type Material = (c: string) => pc.StandardMaterial;

const wheelRadius = carWheelRadius;
const gunTurn = new pc.Quat(),
  gunLay = new pc.Quat(),
  steerTilt = new pc.Quat(),
  steerSpin = new pc.Quat();
const postFoot = new pc.Vec3(),
  postFootWorld = new pc.Vec3(),
  postTop = new pc.Vec3(),
  postSpan = new pc.Vec3(),
  postMid = new pc.Vec3(),
  postTurn = new pc.Quat();
const postYoke = new pc.Vec3(0, -0.12, 0);
// The steering wheel's hub, and the tilt of its axle back toward the driver.
const steeringHub = new pc.Vec3(-0.36, 1.18, -0.28),
  steeringRake = 31;
// The steering wheel turns this many times the front wheels' lock.
const steeringRatio = 1.6;
// The tail pipe's end, and the rear wheels' contact points (frame space).
const tailPipe: [number, number, number] = [0.3, 0.36, sidecarRules.back + 0.08];

export interface SidecarViewOptions {
  // The merged, vertex-coloured material the meshes draw with.
  meshMaterial: () => pc.Material;
  fx?: () => BattleFxCore | undefined;
  ground?: (x: number, z: number) => number;
  // Mud: clods and wet tracks instead of dust.
  wet?: () => boolean;
}

interface CarMesh {
  root: pc.Entity;
  frame: pc.Entity;
  // The front wheels' steering knuckles.
  steerers: pc.Entity[];
  wheels: pc.Entity[];
  steering: pc.Entity;
  // The pedestal head, riding the body; the gun turns on it level with the world.
  head: pc.Entity;
  // The pedestal post, stretched each frame from its foot on the bed to the head.
  post: pc.Entity;
  gun: pc.Entity;
  // The gun's pan and handle, moved by a reload.
  mounted: MountedParts;
  wrecked: boolean;
  // Swapped for the burnt car of the Blender trial, which has its own lie on the ground.
  burst?: boolean;
  lean: number;
  // Effects: time to the next exhaust puff and dust cloud, travel at the last tyre print.
  exhaust: number;
  dust: number;
  print: number;
  effort: number;
}

export class SidecarView {
  private meshes = new Map<number, CarMesh>();
  // Baked meshes, shared by every car.
  private baked = new Map<string, pc.Mesh>();
  private charred?: pc.Material;
  private solo: MotorcycleView;
  private lastTime = -1;
  constructor(
    private app: pc.Application,
    private cube: Cube,
    private material: Material,
    private options?: SidecarViewOptions,
  ) {
    this.solo = new MotorcycleView(app, (name, parent, key, shape, x, y, z) =>
      this.meshEntity(name, parent, this.bake(key, shape), x, y, z),
    );
  }

  reset() {
    for (const m of this.meshes.values()) m.root.destroy();
    this.meshes.clear();
    this.solo.reset();
    this.lastTime = -1;
  }

  private cylinder(
    name: string,
    parent: pc.Entity,
    x: number,
    y: number,
    z: number,
    radius: number,
    length: number,
    c: string,
    axis: "x" | "y" | "z",
  ) {
    const e = new pc.Entity(name);
    e.addComponent("render", { type: "cylinder", material: this.material(c), castShadows: true, receiveShadows: true });
    e.setLocalPosition(x, y, z);
    e.setLocalScale(radius * 2, length, radius * 2);
    if (axis === "x") e.setLocalEulerAngles(0, 0, 90);
    if (axis === "z") e.setLocalEulerAngles(90, 0, 0);
    parent.addChild(e);
    return e;
  }

  private bake(key: string, make: () => TankMeshData | GlbPart) {
    let mesh = this.baked.get(key);
    if (!mesh) {
      const data = make();
      mesh = new pc.Mesh(this.app.graphicsDevice);
      mesh.setPositions(data.positions);
      mesh.setNormals(data.normals);
      mesh.setUvs(0, data.uvs);
      mesh.setUvs(1, vehicleUv1(data.positions, data.normals));
      mesh.setColors(data.colors);
      mesh.setIndices(data.indices);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      mesh.incRefCount();
      this.baked.set(key, mesh);
    }
    return mesh;
  }
  private meshEntity(name: string, parent: pc.Entity, mesh: pc.Mesh, x = 0, y = 0, z = 0) {
    const e = new pc.Entity(name);
    parent.addChild(e);
    e.setLocalPosition(x, y, z);
    const material = this.options?.meshMaterial() ?? this.material("#ffffff");
    e.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, material)], castShadows: true, receiveShadows: true });
    return e;
  }

  /** The wrecks made in Blender, before the first is needed. */
  *warmWrecks(list: readonly Pick<Sidecar, "solo">[]): Work {
    for (const [solo, name] of [
      [false, "patrol_car"],
      [true, "motorcycle"],
    ] as const) {
      const own = list.some((b) => !!b.solo === solo) && vehicleModel(name);
      if (!own) continue;
      this.bake(solo ? "solo wreck" : "wreck", () => own.wreck);
      yield "patrol cars";
    }
  }

  // Burst and burnt in the whole car's place. False where the whole one was made in code.
  private burstOpen(m: CarMesh) {
    const own = vehicleModel("patrol_car");
    if (!own) return false;
    for (const child of [...m.frame.children]) child.enabled = false;
    m.head.enabled = m.post.enabled = false;
    const e = this.meshEntity(
      "burnt car",
      m.frame,
      this.bake("wreck", () => own.wreck),
    );
    e.render!.meshInstances[0].material = undustedMaterial(e.render!.meshInstances[0].material!);
    return true;
  }

  // A wooden-spoked artillery wheel, hub at (x, wheelRadius, z) in its parent;
  // side -1 on the car's left, its hub cap facing out.
  private wheel(parent: pc.Entity, x: number, z: number, side: -1 | 1, own: ReturnType<typeof blenderCar>) {
    return this.meshEntity(
      "wheel",
      parent,
      this.bake(`${own ? "own " : ""}wheel:${side}`, () => own?.wheel(side) ?? carWheelGeometry(side)),
      x,
      wheelRadius,
      z,
    );
  }

  private build(b: Sidecar): CarMesh {
    const own = blenderCar(),
      made = own ? "own " : "";
    const root = new pc.Entity("patrol car");
    this.app.root.addChild(root);
    const frame = new pc.Entity("frame");
    root.addChild(frame);
    const r = sidecarRules,
      axle = r.wheelbase / 2,
      track = r.track;
    this.meshEntity(
      "body",
      frame,
      this.bake(`${made}body:${b.team}`, () => own?.body(b.team) ?? carBodyGeometry(b.team)),
    );
    // Rear wheels on the frame; front wheels on knuckles that steer.
    const wheels = [this.wheel(frame, -track, axle, -1, own), this.wheel(frame, track, axle, 1, own)];
    const steerers: pc.Entity[] = [];
    for (const side of [-1, 1] as const) {
      const knuckle = new pc.Entity("knuckle");
      knuckle.setLocalPosition(side * track, 0, -axle);
      frame.addChild(knuckle);
      wheels.push(this.wheel(knuckle, 0, 0, side, own));
      steerers.push(knuckle);
    }
    const steering = this.meshEntity(
      "steering wheel",
      frame,
      this.bake(`${made}steering`, () => own?.steering ?? carSteeringWheelGeometry()),
      steeringHub.x,
      steeringHub.y,
      steeringHub.z,
    );
    steering.setLocalEulerAngles(steeringRake, 0, 0);
    const post = this.cylinder("pedestal", root, 0, 0, 0, 0.05, 1, "#3b3c39", "y");
    // The gun turns on the pedestal head. The head is placed in the world each
    // frame where the simulation puts the gun (gunAt), as the gunner's eye is,
    // so the two keep together over bumps.
    const head = new pc.Entity("pedestal head");
    root.addChild(head);
    this.cylinder("gun yoke", head, 0, -0.07, 0, 0.06, 0.1, "#3b3c39", "y");
    const gun = this.meshEntity(
      "pedestal gun",
      head,
      this.bake(`${made}gun`, () => own?.gun ?? carGunGeometry()),
    );
    const pan = this.meshEntity(
      "gun pan",
      gun,
      this.bake(`${made}gunPan`, () => own?.pan ?? carGunPanGeometry()),
      ...carGunPan,
    );
    const handle = this.meshEntity(
      "gun handle",
      gun,
      this.bake(`${made}gunHandle`, () => own?.handle ?? carGunHandleGeometry()),
      ...carGunHandle,
    );
    const mounted: MountedParts = {
      style: "pan",
      frame: gun,
      feed: pan,
      feedAt: new pc.Vec3(...carGunPan),
      crank: { joint: handle, at: new pc.Vec3(...carGunHandle), knob: [0.045, 0, 0], turn: 0, draw: 0.1 },
      grips: [
        [-0.09, -0.03, 0.42],
        [0.09, -0.03, 0.42],
      ],
      upright: true,
    };
    return {
      root,
      frame,
      mounted,
      steerers,
      wheels,
      steering,
      head,
      post,
      gun,
      wrecked: false,
      lean: 0,
      exhaust: 0,
      dust: 0,
      print: b.travel,
      effort: b.effort,
    };
  }

  /**
   * Where a rider's hands go, in the world, as last drawn: the driver's on
   * the steering wheel's rim, the gunner's on the gun's spade grips (left
   * hand first). Undefined for the passenger, who keeps his rifle.
   */
  handHolds(id: number, seat: string): [pc.Vec3, pc.Vec3] | undefined {
    const m = this.meshes.get(id);
    if (!m) return this.solo.handHolds(id, seat);
    if (seat === "driver") {
      const t = m.steering.getWorldTransform();
      return [t.transformPoint(new pc.Vec3(...steeringGrips[0])), t.transformPoint(new pc.Vec3(...steeringGrips[1]))];
    }
    if (seat === "gunner") {
      const t = m.gun.getWorldTransform();
      return [t.transformPoint(new pc.Vec3(-0.09, -0.03, 0.42)), t.transformPoint(new pc.Vec3(0.09, -0.03, 0.42))];
    }
    return undefined;
  }

  /** The car's gun as last drawn, for the gunner's own hands. */
  gunOf(id: number): MountedParts | undefined {
    const m = this.meshes.get(id);
    return m?.wrecked ? undefined : m?.mounted;
  }

  /**
   * look: the local soldier's own view this frame. When he works a car's gun
   * the gun follows that view, not the last tick's lay, so it stays still
   * in his sights while the car bucks under it.
   */
  draw(g: RenderScene, alpha: number, look?: { id: number; yaw: number; pitch: number }) {
    const list = g.sidecars?.list ?? [];
    const time = (g.tick + alpha) / 30,
      dt = this.lastTime < 0 ? 0 : Math.max(0, Math.min(0.1, time - this.lastTime));
    this.lastTime = time;
    for (const [id, m] of this.meshes)
      if (!list.some((b) => b.id === id)) {
        m.root.destroy();
        this.meshes.delete(id);
      }
    this.solo.draw(list, g.tick, alpha);
    for (const b of list) {
      if (b.solo) continue;
      let m = this.meshes.get(b.id);
      if (!m) this.meshes.set(b.id, (m = this.build(b)));
      const p = b.previous,
        lerp = (a: number, c: number) => a + (c - a) * alpha;
      const yaw = p.yaw + angleDelta(p.yaw, b.yaw) * alpha;
      const wreck = b.state === "wreck",
        sunk = wreck && !m.burst;
      // A touch of body roll out of turns; an engine shake while it runs.
      const want = wreck ? 0 : b.steer * Math.min(1, Math.abs(b.speed) / 10) * 0.06 - (b.slip ?? 0) * 0.012;
      m.lean += (want - m.lean) * 0.2;
      // The engine shake, but not under the local soldier's own eye.
      const aboard = look !== undefined && Object.values(b.seats).includes(look.id);
      const shake = wreck || aboard ? 0 : Math.sin((g.tick + alpha) * 2.7 + b.id) * (0.004 + 0.006 * b.effort);
      m.root.setPosition(lerp(p.x, b.x), lerp(p.y, b.y) + shake - (sunk ? 0.15 : 0), lerp(p.z, b.z));
      m.root.setEulerAngles(0, (-yaw * 180) / Math.PI, 0);
      m.frame.setLocalEulerAngles(
        (lerp(p.pitch, b.pitch) * 180) / Math.PI,
        0,
        ((-lerp(p.roll, b.roll) + m.lean + (sunk ? 0.08 : 0)) * 180) / Math.PI,
      );
      for (const k of m.steerers) k.setLocalEulerAngles(0, (-b.steer * 180) / Math.PI, 0);
      m.steering.setLocalRotation(
        steerTilt
          .setFromEulerAngles(steeringRake, 0, 0)
          .mul(steerSpin.setFromEulerAngles(0, (-b.steer * steeringRatio * 180) / Math.PI, 0)),
      );
      const spin = ((b.travel - (b.speed / 30) * (1 - alpha)) / wheelRadius) * (180 / Math.PI);
      for (const w of m.wheels) w.setLocalEulerAngles(-spin, 0, 0);
      // The gun is laid in the world (yaw, then pitch) whatever the body's
      // pitch and roll over the ground; the local gunner's gun follows his view.
      const mine = look !== undefined && b.seats.gunner === look.id;
      const was = gunAt({ ...b, ...p }),
        now = gunAt(b);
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
      m.gun.setRotation(
        gunTurn.setFromEulerAngles(0, (-aimYaw * 180) / Math.PI, 0).mul(gunLay.setFromEulerAngles((aimPitch * 180) / Math.PI, 0, 0)),
      );
      const { reloadAt } = b.gun;
      poseMounted(m.mounted, reloadAt && !wreck ? Math.max(0, 1 - (reloadAt - g.tick - alpha) / sidecarRules.gunReloadTicks) : undefined);
      if (wreck && !m.wrecked) {
        m.wrecked = true;
        this.charred ??= this.charredMaterial();
        const merged = this.options?.meshMaterial();
        for (const render of m.root.findComponents("render") as pc.RenderComponent[])
          for (const mi of render.meshInstances) mi.material = merged && mi.material === merged ? this.charred : this.material("#2b2723");
        m.burst = this.burstOpen(m);
      }
      if (!wreck && dt > 0) this.exhaustAndEarth(b, m, dt, yaw);
    }
  }

  private charredMaterial() {
    const base = this.options?.meshMaterial();
    if (!(base instanceof pc.StandardMaterial)) return this.material("#2b2723");
    const m = base.clone();
    m.diffuse = new pc.Color(0.16, 0.14, 0.12);
    m.gloss = 0.15;
    m.update();
    return m;
  }

  // Exhaust from the tail pipe, dust or mud off the rear wheels, tyre prints.
  private exhaustAndEarth(b: Sidecar, m: CarMesh, dt: number, yaw: number) {
    const fx = this.options?.fx?.();
    if (!fx) return;
    const xf = m.frame.getWorldTransform(),
      v = new pc.Vec3();
    const world = (x: number, y: number, z: number) => {
      xf.transformPoint(v.set(x, y, z), v);
      return { x: v.x, y: v.y, z: v.z };
    };
    const fw = { x: Math.sin(yaw), z: -Math.cos(yaw) };
    const vel = { x: fw.x * b.speed, y: 0, z: fw.z * b.speed };
    const seed = b.id * 53.1 + b.travel * 3.7;
    // Puffs at the engine's beat, faster and darker under load; a dark cough
    // as the throttle opens.
    const cough = b.effort - m.effort > 0.4;
    m.effort += (b.effort - m.effort) * Math.min(1, dt * 3);
    m.exhaust += dt * (4 + b.effort * 10);
    if (cough) {
      fx.exhaust(world(...tailPipe), vel, 0.8, seed + 7, true);
      m.effort = b.effort;
    }
    if (m.exhaust >= 1) {
      m.exhaust = 0;
      fx.exhaust(world(...tailPipe), vel, b.effort * 0.7, seed);
    }
    const speed = Math.abs(b.speed),
      airborne = b.y > (this.options?.ground?.(b.x, b.z) ?? b.y) + 0.25;
    if (speed < 0.5 || airborne) {
      m.print = b.travel;
      return;
    }
    const r = sidecarRules,
      axle = r.wheelbase / 2,
      wet = !!this.options?.wet?.();
    const back = { x: -fw.x * Math.sign(b.speed), y: 0, z: -fw.z * Math.sign(b.speed) };
    // Dust from about walking pace, building with speed.
    const slide = Math.abs(b.slip ?? 0);
    m.dust += dt * (Math.max(0, speed - 2) * (wet ? 1.2 : 0.8) + slide * 3);
    while (m.dust >= 1) {
      m.dust--;
      for (const side of [-1, 1])
        fx.trackDust(
          world(side * r.track, 0.02, axle + wheelRadius * Math.sign(b.speed)),
          back,
          Math.min(1, speed / r.road + slide * 0.15),
          seed + side * 11,
          wet,
        );
    }
    const ground = this.options?.ground;
    if (!ground || Math.abs(b.travel - m.print) < 0.8) return;
    m.print = b.travel;
    for (const side of [-1, 1]) {
      const at = world(side * r.track, 0, axle),
        floor = ground(at.x, at.z);
      if (Math.abs(floor - at.y) < 0.3)
        fx.rut({ x: at.x, y: floor, z: at.z }, fw, 0.1, 1.05, seed + side, wet, { pitch: b.pitch, roll: b.roll });
    }
  }
}
