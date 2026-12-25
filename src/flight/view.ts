// The Dawn Patrol on screen: the country and what stands on it, the clouds,
// the machines in the air and the cockpit the player looks out of. Reads the
// mission's state and never changes it. Pictures: src/flight/land-picture.ts,
// shapes: src/flight/aircraft.ts and src/flight/scenery.ts.
import * as pc from "playcanvas";
import type { BattleFxCore as BattleFx } from "../battle-fx";
import { FxQuads } from "../engine/render/fx-quads";
import type { V3 } from "../engine/vec";
import { homecoming, patrolRules, rails } from "../missions/dawn/rules";
import { carAt } from "../missions/dawn/state";
import { patrolSeconds } from "../missions/dawn/squadron";
import type { AirState, MissionState, Plane } from "../missions/types";
import type { Event } from "../sim-types";
import { puffPixels } from "../zeppelin-raid-view";
import { poseMounted, type MountedParts } from "../render/mounted-gun";
import {
  airman,
  balloonBody,
  brisfit,
  brisfitBody,
  brisfitElevator,
  brisfitRudder,
  gunFlash,
  propeller,
  ringDrum,
  ringFeet,
  ringGun,
  ringGunParts,
  ringHandle,
  ringLeg,
  ringMount,
  scoutBody,
} from "./aircraft";
import { aerodrome, frontAt, landHeight, landSize, scatter, villages } from "./land";
import { grainPixels, paintLand } from "./land-picture";
import { gunnerEye, ringGunRules, wingEye } from "./ring-gun";
import { bomb, gunWagon, scenery, wagon } from "./scenery";
import { Shape, tint } from "./shape";
import { mechanic, SquadronView } from "./squadron-view";

const deg = 180 / Math.PI;
type Machine = { root: pc.Entity; prop: pc.Entity; blur: pc.Entity; rudder?: pc.Entity; elevator?: pc.Entity; seen: number };
export interface Pose extends V3 {
  yaw: number;
  pitch: number;
  roll: number;
}
/** Where a machine is at `tick`, carried on from when it was last flown a step. */
export function poseAt(p: Plane, tick: number): Pose {
  // Co-op draws between copies two ticks apart, or more when one is late.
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
const axis = { x: new pc.Vec3(1, 0, 0), y: new pc.Vec3(0, 1, 0), z: new pc.Vec3(0, 0, 1) };
const q1 = new pc.Quat(),
  q2 = new pc.Quat(),
  q3 = new pc.Quat(),
  at1 = new pc.Vec3(),
  at2 = new pc.Vec3();
export function attitude(p: { yaw: number; pitch: number; roll: number }, out = new pc.Quat()) {
  out.setFromAxisAngle(axis.y, -p.yaw * deg);
  out.mul(q1.setFromAxisAngle(axis.x, p.pitch * deg));
  return out.mul(q2.setFromAxisAngle(axis.z, -p.roll * deg));
}
const mirror = (v: number, half: number) => {
  const w = half * 2;
  let k = (((v + half) % (w * 2)) + w * 2) % (w * 2);
  if (k > w) k = w * 2 - k;
  return k - half;
};

export class FlightView {
  readonly root = new pc.Entity("the air over Flanders");
  /** Seen from behind rather than from the cockpit; the player's own choice (src/main.ts). */
  chase = false;
  /** Where the mouse points, which the eye follows at once; without it, where the soldier looks. */
  mouse?: { yaw: number; pitch: number };
  private solid = new pc.StandardMaterial();
  private haze = new pc.StandardMaterial();
  private meshes: pc.Mesh[] = [];
  private textures: pc.Texture[] = [];
  private materials: pc.StandardMaterial[] = [this.solid, this.haze];
  private kinds = new Map<string, pc.Mesh>();
  private machines = new Map<number, Machine>();
  private balloons: { root: pc.Entity; cable: pc.Entity }[] = [];
  private wagons: pc.Entity[] = [];
  private puff = 0;
  private bombs: pc.Entity[] = [];
  private racks: pc.Entity[] = [];
  private pilot!: pc.Entity;
  private gunner!: pc.Entity;
  private gun!: pc.Entity;
  private mount!: pc.Entity;
  private legs: pc.Entity[] = [];
  private flash!: pc.Entity;
  private noseFlash!: pc.Entity;
  private lewis!: MountedParts;
  private manned = false;
  // Rounds the rear gun has fired since it was last drawn, and the player's own on their way.
  private fired = 0;
  private tracers: { x: number; y: number; z: number; vx: number; vy: number; vz: number; at: number }[] = [];
  private hands: pc.Entity[] = [];
  private quads = new FxQuads(900, 1, 1);
  private cloudMesh!: pc.Mesh;
  private clouds: { x: number; y: number; z: number; size: number; seed: number; d: number; smoke?: boolean }[] = [];
  private barrage = 0;
  private burst0 = 1;
  private sway = { x: 0, y: 0, roll: 0 };
  private eye = new pc.Vec3();
  private turn = new pc.Quat();
  private carry = 0;
  private squadron: SquadronView;
  constructor(
    private app: pc.AppBase,
    parent: pc.Entity,
    private quality: "low" | "medium" | "high",
    private light: { top: pc.Color; shade: pc.Color },
  ) {
    parent.addChild(this.root);
    const m = this.solid;
    m.diffuseVertexColor = true;
    m.gloss = 0.28;
    m.cull = pc.CULLFACE_NONE;
    m.update();
    this.squadron = new SquadronView(
      { shape: this.shape.bind(this), place: (name, mesh, on, shadows, material) => this.place(name, mesh, on, shadows, material) },
      this.materials,
    );
  }

  private mesh(s: Shape) {
    const m = new pc.Mesh(this.app.graphicsDevice);
    m.setPositions(s.positions);
    m.setNormals(s.normals);
    m.setColors(s.colors);
    m.setIndices(s.indices);
    m.update(pc.PRIMITIVE_TRIANGLES);
    // Held here: or it would go with the last thing drawn from it, and the next one would have nothing.
    m.incRefCount();
    this.meshes.push(m);
    return m;
  }
  private shape(kind: string, make: () => Shape) {
    let m = this.kinds.get(kind);
    if (!m) this.kinds.set(kind, (m = this.mesh(make())));
    return m;
  }
  private place(name: string, mesh: pc.Mesh, parent = this.root, shadows = true, material = this.solid) {
    const e = new pc.Entity(name);
    e.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, material, e)], castShadows: shadows, receiveShadows: shadows });
    parent.addChild(e);
    return e;
  }

  // ---- Laying it all out, in slices ----------------------------------------
  *build(): Generator<string, void> {
    yield* this.buildLand();
    for (const s of scenery(this.quality === "low" ? 0.45 : 1)) {
      this.place("country", this.mesh(s), this.root, false);
      yield "country";
    }
    const box = this.shape("wagon", () => wagon()),
      engine = this.shape("engine", () => wagon(true)),
      guns = this.shape("gun wagon", gunWagon);
    this.wagons = Array.from({ length: patrolRules.train.cars }, (_, i) =>
      this.place("ammunition train", i === 0 ? guns : i === patrolRules.train.cars - 1 ? engine : box),
    );
    const bag = this.shape("balloon", balloonBody),
      cable = this.shape("cable", () => {
        const s = new Shape();
        s.tube([0, 0, 0], [0, 1, 0], 0.09, tint("#33322c"), 4);
        return s;
      });
    this.balloons = [0, 1, 2].map(() => ({
      root: this.place("balloon", bag, this.root, false),
      cable: this.place("cable", cable, this.root, false),
    }));
    yield "balloons";
    // Three more of the squadron's machines on the grass.
    for (let i = 0; i < 3; i++) {
      const e = this.place(
          "parked",
          this.shape("brisfit", () => brisfitBody()),
        ),
        x = aerodrome.x - 130 + i * 48,
        z = aerodrome.z + 158;
      e.setPosition(x, landHeight(x, z) + 1.72, z);
      e.setEulerAngles(8, 0, 0);
      const p = this.place(
        "propeller",
        this.shape("propeller", () => propeller()),
        e,
      );
      p.setLocalPosition(brisfit.prop.x, brisfit.prop.y, brisfit.prop.z);
      p.setLocalEulerAngles(0, 0, 70 + i * 40);
    }
    yield "aeroplanes";
    for (const kind of ["albatros", "triplane"] as const) {
      this.shape(kind, () => scoutBody(kind));
      yield "aeroplanes";
    }
    const drop = this.shape("bomb", bomb);
    for (let i = 0; i < 12; i++) {
      const e = this.place("bomb", drop);
      e.enabled = false;
      this.bombs.push(e);
    }
    this.buildClouds();
    yield "clouds";
  }
  private *buildLand(): Generator<string, void> {
    const device = this.app.graphicsDevice,
      wide = Math.min(this.quality === "low" ? 2048 : 4096, device.maxTextureSize),
      high = (wide * 3) / 4;
    const canvas = document.createElement("canvas");
    canvas.width = wide;
    canvas.height = high;
    yield* paintLand(canvas.getContext("2d")!, wide, high);
    const picture = new pc.Texture(device, {
      name: "Flanders from the air",
      width: wide,
      height: high,
      format: pc.PIXELFORMAT_SRGBA8,
      mipmaps: true,
      minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR,
      magFilter: pc.FILTER_LINEAR,
      addressU: pc.ADDRESS_MIRRORED_REPEAT,
      addressV: pc.ADDRESS_MIRRORED_REPEAT,
      anisotropy: this.quality === "low" ? 2 : 8,
    });
    picture.setSource(canvas);
    const grain = new pc.Texture(device, {
      name: "grass and clods",
      width: 256,
      height: 256,
      format: pc.PIXELFORMAT_RGBA8,
      mipmaps: true,
      minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR,
      magFilter: pc.FILTER_LINEAR,
      addressU: pc.ADDRESS_REPEAT,
      addressV: pc.ADDRESS_REPEAT,
    });
    (grain.lock() as Uint8Array).set(grainPixels(256));
    grain.unlock();
    this.textures.push(picture, grain);
    yield "land picture";
    const m = new pc.StandardMaterial();
    this.materials.push(m);
    m.diffuseMap = picture;
    m.diffuseDetailMap = grain;
    m.diffuseDetailMapTiling = new pc.Vec2(landSize.width / 17, landSize.depth / 17);
    m.diffuseDetailMode = pc.DETAILMODE_OVERLAY;
    m.gloss = 0.08;
    m.update();
    // Fine tiles under the sky they fly in; beyond, the same picture mirrored, to the edge of sight.
    const halfX = landSize.width / 2,
      halfZ = landSize.depth / 2;
    const tile = (x0: number, z0: number, x1: number, z1: number, step: number) => {
      const nx = Math.round((x1 - x0) / step),
        nz = Math.round((z1 - z0) / step),
        positions: number[] = [],
        normals: number[] = [],
        uvs: number[] = [],
        indices: number[] = [];
      const h = (x: number, z: number) => landHeight(mirror(x, halfX), mirror(z, halfZ));
      for (let j = 0; j <= nz; j++)
        for (let i = 0; i <= nx; i++) {
          const x = x0 + ((x1 - x0) * i) / nx,
            z = z0 + ((z1 - z0) * j) / nz;
          // Dipped at a coarse tile's rim so that no gap shows along the join.
          positions.push(x, h(x, z), z);
          const a = h(x - 8, z) - h(x + 8, z),
            b = h(x, z - 8) - h(x, z + 8),
            l = Math.hypot(a, 16, b);
          normals.push(a / l, 16 / l, b / l);
          uvs.push((x + halfX) / landSize.width, (z + halfZ) / landSize.depth);
        }
      for (let j = 0; j < nz; j++)
        for (let i = 0; i < nx; i++) {
          const a = j * (nx + 1) + i,
            b = a + nx + 1;
          indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
      const mesh = new pc.Mesh(device);
      mesh.setPositions(positions);
      mesh.setNormals(normals);
      mesh.setUvs(0, uvs);
      mesh.setIndices(indices);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      this.meshes.push(mesh);
      const e = new pc.Entity("land");
      e.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, m, e)], castShadows: false, receiveShadows: true });
      this.root.addChild(e);
    };
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 4; j++) {
        tile(-halfX + i * 1000, -halfZ + j * 950, -halfX + (i + 1) * 1000, -halfZ + (j + 1) * 950, 25);
        yield "land";
      }
    const far = 3400;
    for (const [x0, z0, x1, z1] of [
      [-halfX - far, -halfZ - far, -halfX, halfZ + far],
      [halfX, -halfZ - far, halfX + far, halfZ + far],
      [-halfX, -halfZ - far, halfX, -halfZ],
      [-halfX, halfZ, halfX, halfZ + far],
    ] as const) {
      tile(x0, z0, x1, z1, 100);
      yield "land";
    }
  }
  private sky?: AirState["sky"];
  /** This flight's morning: clear and far, broken cloud, or low cloud with the far country gone in haze. */
  private setWeather(sky: AirState["sky"]) {
    this.sky = sky;
    const { fog } = this.app.scene;
    this.clear ??= { start: fog.start, end: fog.end };
    fog.start = this.clear.start * [1.35, 1, 0.6][sky];
    fog.end = this.clear.end * [1.1, 1, 0.68][sky];
    const front = this.clouds.filter((c) => c.smoke),
      r = scatter(88 + sky * 7);
    this.clouds.length = 0;
    // Heaps of morning cloud to dodge among, over the lines and the way there.
    for (let i = 0; i < [18, 46, 54][sky]; i++)
      this.clouds.push({
        x: (r() - 0.5) * 5600,
        y: [520, 390, 330][sky] + r() * [160, 270, 190][sky],
        z: (r() - 0.5) * 4200,
        size: (70 + r() * 110) * [0.8, 1, 1.15][sky],
        seed: 1 + i * 31,
        d: 0,
      });
    this.clouds.push(...front);
  }
  private clear?: { start: number; end: number };
  private buildClouds() {
    const r = scatter(88);
    // The front smokes.
    for (let i = 0; i < 9; i++) {
      const z = (i / 8 - 0.5) * 3300;
      this.clouds.push({ x: frontAt(z) + (r() - 0.5) * 320, y: 0, z, size: 26 + r() * 22, seed: 5000 + i * 37, d: 0, smoke: true });
    }
    for (const v of villages) if (v.ruin > 0.5) this.clouds.push({ x: v.x, y: 0, z: v.z, size: 30, seed: 7000 + v.x, d: 0, smoke: true });
    const device = this.app.graphicsDevice,
      puff = new pc.Texture(device, {
        name: "cloud",
        width: 128,
        height: 128,
        format: pc.PIXELFORMAT_RGBA8,
        mipmaps: true,
        minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR,
        magFilter: pc.FILTER_LINEAR,
        addressU: pc.ADDRESS_CLAMP_TO_EDGE,
        addressV: pc.ADDRESS_CLAMP_TO_EDGE,
      });
    (puff.lock() as Uint8Array).set(puffPixels(128));
    puff.unlock();
    this.textures.push(puff);
    const m = this.haze;
    m.diffuse = new pc.Color(0, 0, 0);
    m.emissive = new pc.Color(1, 1, 1);
    m.emissiveVertexColor = true;
    m.opacityMap = puff;
    m.opacityMapChannel = "a";
    m.opacityVertexColor = true;
    m.opacityVertexColorChannel = "a";
    m.blendType = pc.BLEND_NORMAL;
    m.depthWrite = false;
    m.cull = pc.CULLFACE_NONE;
    m.useLighting = false;
    m.update();
    const q = this.quads,
      mesh = (this.cloudMesh = new pc.Mesh(device));
    mesh.setPositions(q.positions);
    const normals = new Float32Array(q.capacity * 12);
    for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
    mesh.setNormals(normals);
    mesh.setUvs(0, q.uvs);
    mesh.setColors32(q.colors);
    mesh.setIndices(q.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    this.meshes.push(mesh);
    const e = this.place("clouds", mesh, this.root, false, m);
    e.render!.meshInstances[0].cull = false;
  }

  // ---- The machines ---------------------------------------------------------
  private machine(p: Plane): Machine {
    const own = p.side === "ours",
      kind = p.kind ?? "albatros";
    let m = this.machines.get(p.id);
    if (m) return m;
    const root = this.place(
      kind,
      this.shape(kind, () => (kind === "brisfit" ? brisfitBody() : scoutBody(kind))),
    );
    const at = kind === "brisfit" ? brisfit.prop : { x: 0, y: 0.02, z: kind === "triplane" ? -2.9 : -3.25 };
    const prop = this.place(
      "propeller",
      this.shape("propeller", () => propeller()),
      root,
    );
    prop.setLocalPosition(at.x, at.y, at.z);
    const blur = this.place(
      "propeller blur",
      this.shape("blur", () => {
        const s = new Shape();
        s.disc([0, 0, 0], [0, 0, 1], 1.46, tint("#8a7a5c"), 28);
        for (let i = 0; i < s.colors.length; i += 4) s.colors[i + 3] = i === 0 ? 0.02 : 0.17;
        return s;
      }),
      root,
      false,
      this.blurMaterial(),
    );
    blur.setLocalPosition(at.x, at.y, at.z);
    m = { root, prop, blur, seen: 0 };
    if (p.side === "friends") this.squadron.crew(p, root);
    if (own) {
      const hinge = (name: string, make: () => Shape, o: V3) => {
        const e = this.place(name, this.shape(name, make), root);
        e.setLocalPosition(o.x, o.y, o.z);
        return e;
      };
      m.rudder = hinge("rudder", brisfitRudder, brisfit.rudder);
      m.elevator = hinge("elevator", () => brisfitElevator(), brisfit.elevator);
      this.pilot = hinge("pilot", () => airman(), brisfit.pilotEye);
      this.gunner = hinge("observer", () => airman(true), brisfit.gunnerEye);
      this.buildGun(hinge);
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
    this.machines.set(p.id, m);
    return m;
  }
  private buildGun(hinge: (name: string, make: () => Shape, o: V3) => pc.Entity) {
    this.gun = hinge("ring gun", ringGun, brisfit.ring);
    this.mount = hinge("gun ring", ringMount, brisfit.ring);
    this.legs = ringFeet.map(() => hinge("gun bow", ringLeg, brisfit.ring));
    const part = (name: string, make: () => Shape, at: readonly [number, number, number]) => {
      const e = this.place(name, this.shape(name, make), this.gun);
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
    const m = new pc.StandardMaterial();
    this.materials.push(m);
    m.diffuse = new pc.Color(0, 0, 0);
    m.emissive = new pc.Color(1, 1, 1);
    m.emissiveVertexColor = true;
    m.emissiveIntensity = 3;
    m.useLighting = false;
    m.useFog = false;
    m.blendType = pc.BLEND_ADDITIVEALPHA;
    m.depthWrite = false;
    m.cull = pc.CULLFACE_NONE;
    m.update();
    const flash = (parent: pc.Entity) => {
      const e = this.place("gun flash", this.shape("gun flash", gunFlash), parent, false, m);
      e.enabled = false;
      return e;
    };
    this.flash = flash(this.gun);
    this.flash.setLocalPosition(0, 0.012, -ringGunRules.muzzle);
    this.noseFlash = flash(this.gun.parent as pc.Entity);
    this.noseFlash.setLocalPosition(0, 0.45, -2.75);
  }
  /** The rear gun has fired: seen at the trigger in co-op, before the room has answered (src/coop/fire-prediction.ts). */
  shot() {
    this.fired++;
  }
  /** The rear gun and what his hands work on it, while the player at this screen has it. */
  get rearGun(): MountedParts | undefined {
    return this.manned ? this.lewis : undefined;
  }
  private blurred?: pc.StandardMaterial;
  private blurMaterial() {
    if (this.blurred) return this.blurred;
    const m = (this.blurred = new pc.StandardMaterial());
    m.diffuseVertexColor = true;
    m.opacityVertexColor = true;
    m.opacityVertexColorChannel = "a";
    m.blendType = pc.BLEND_NORMAL;
    m.depthWrite = false;
    m.cull = pc.CULLFACE_NONE;
    m.update();
    this.materials.push(m);
    return m;
  }

  /** Puts the camera in the player's seat (or behind her), looking where he looks. Returns whether it did. */
  look(
    camera: pc.Entity,
    m: MissionState | null | undefined,
    id: number,
    look: { yaw: number; pitch: number },
    tick: number,
    shake: boolean,
  ) {
    const own = m?.planes?.find((p) => p.side === "ours"),
      a = m?.air;
    if (!own || !a) return false;
    const pose = poseAt(own, tick),
      flies = id === a.pilot,
      seat = flies ? brisfit.pilotEye : a.fire?.out ? wingEye(a.fire.out) : gunnerEye(pose, look),
      since = (tick - m.since) / 30;
    attitude(pose, this.turn);
    const s = this.sway;
    // The last of it is seen from the grass beside her: the rest of them coming in.
    this.watching = m.result === "won" && a.landed !== undefined && since >= homecoming.cut;
    if (this.watching) {
      const k = Math.min(1, (since - homecoming.cut) / 9),
        side = own.z > aerodrome.z ? -1 : 1;
      this.eye.set(own.x - 14, landHeight(own.x, own.z) + 2.1, own.z - side * 5);
      camera.setPosition(this.eye);
      camera.lookAt(own.x + 75 - 55 * k, this.eye.y + 15 - 9 * k, own.z + side * 42);
      return true;
    }
    if (this.chase && flies) {
      const n = { x: Math.sin(look.yaw) * Math.cos(look.pitch), y: Math.sin(look.pitch), z: -Math.cos(look.yaw) * Math.cos(look.pitch) };
      this.eye.set(pose.x - n.x * 15, pose.y - n.y * 15 + 3.4, pose.z - n.z * 15);
      this.eye.y = Math.max(this.eye.y, landHeight(this.eye.x, this.eye.z) + 1.2);
    } else {
      this.eye.set(seat.x + s.x, seat.y + s.y, seat.z);
      this.turn.transformVector(this.eye, this.eye);
      this.eye.x += pose.x;
      this.eye.y += pose.y;
      this.eye.z += pose.z;
    }
    camera.setPosition(this.eye);
    const c = Math.cos(look.pitch);
    camera.lookAt(
      this.eye.x + Math.sin(look.yaw) * c * 20,
      this.eye.y + Math.sin(look.pitch) * 20,
      this.eye.z - Math.cos(look.yaw) * c * 20,
    );
    // The horizon tips with her, less than she does, and the other way round when he looks aft.
    const facing = Math.cos(look.yaw - pose.yaw);
    camera.rotateLocal(0, 0, -(pose.roll * (this.chase && flies ? 0.25 : 0.55) * facing + (shake ? s.roll : 0)) * deg);
    return true;
  }

  draw(o: {
    /** The tick the state is of: what is drawn may be a little before it. */
    now: number;
    /** 0..1 through a change of drum on the rear gun. */
    drum?: number;
    mission: MissionState | null | undefined;
    projectiles: readonly {
      id: number;
      actor: number;
      weaponId?: string;
      x: number;
      y: number;
      z: number;
      vx: number;
      vy: number;
      vz: number;
      bornAt: number;
    }[];
    camera: pc.Entity;
    core: BattleFx;
    tick: number;
    dt: number;
    local: number;
    look: { yaw: number; pitch: number };
    shake: boolean;
  }) {
    const { mission: m, core, tick, dt } = o,
      a = m?.air,
      seconds = tick / 30;
    if (m && a && a.sky !== this.sky) this.setWeather(a.sky);
    this.drawClouds(o.camera, seconds);
    this.drawFront(core, o.camera.getPosition(), dt);
    const own = m?.planes?.find((p) => p.side === "ours"),
      way = { x: (own?.vx ?? 0) * 30, y: (own?.vy ?? 0) * 30, z: (own?.vz ?? 0) * 30 },
      late = Math.max(-6, Math.min(1, tick - o.now)) / 30;
    for (const b of o.projectiles) {
      const age = tick - b.bornAt;
      // His own from the rear gun he saw leave the barrel at the trigger: those are drawn below.
      if (age < 0 || (a && b.actor === o.local && b.actor === a.gunner && b.weaponId !== "Vickers")) continue;
      this.streak(core, { x: b.x + b.vx * late, y: b.y + b.vy * late, z: b.z + b.vz * late }, b, b.actor >= 0 ? way : undefined, age);
    }
    if (!m || !a) return;
    this.manned = false;
    this.drawGround(m, a, core, tick, dt);
    this.squadron.draw(m, a, core, tick, dt);
    for (const p of m.planes ?? []) this.drawPlane(p, m, a, o, tick, dt, seconds);
    this.fired = 0;
    this.tracers = this.tracers.filter((q) => tick >= q.at && tick - q.at < 38);
    for (const q of this.tracers) {
      const t = (tick - q.at) / 30;
      this.streak(core, { x: q.x + q.vx * t, y: q.y + q.vy * t, z: q.z + q.vz * t }, q, way, tick - q.at);
    }
    for (const [id, q] of this.machines)
      if (!m.planes?.some((p) => p.id === id)) {
        if (id === 1) q.root.enabled = false;
        else {
          q.root.destroy();
          this.machines.delete(id);
        }
      }
  }
  /** A round on its way. The crew's own go with the machine as well, so they are drawn along the way the crew see them go. */
  private streak(core: BattleFx, at: V3, b: { vx: number; vy: number; vz: number }, carried: V3 | undefined, age: number) {
    const x = b.vx - (carried?.x ?? 0),
      y = b.vy - (carried?.y ?? 0),
      z = b.vz - (carried?.z ?? 0),
      v = Math.hypot(x, y, z) || 1,
      ex = at.x - this.eye.x,
      ey = at.y - this.eye.y,
      ez = at.z - this.eye.z,
      far = Math.hypot(ex, ey, ez),
      // No longer than the way it has come, or it would reach back behind the muzzle.
      length = Math.min(11, Math.max(0.5, age * 12)),
      // How far back along the streak it comes nearest the eye.
      back = Math.max(0, Math.min(length, (ex * x + ey * y + ez * z) / v)),
      near = Math.hypot(ex - (x / v) * back, ey - (y / v) * back, ez - (z / v) * back);
    // A tracer's glow is half a metre across. At the muzzle it would hide the
    // sights (the flash is what shows there), and past the camera behind her it would fill the screen.
    if (carried && (far < 6 || near < 1.2)) return;
    core.streaks.push({
      ...at,
      dx: x / v,
      dy: y / v,
      dz: z / v,
      length,
      kind: "tracer",
      width: 0.035 + far * 0.00075,
    });
  }
  private drawPlane(
    p: Plane,
    m: MissionState,
    a: AirState,
    o: { local: number; look: { yaw: number; pitch: number }; core: BattleFx; shake: boolean; camera: pc.Entity; drum?: number },
    tick: number,
    dt: number,
    seconds: number,
  ) {
    const q = this.machine(p),
      pose = poseAt(p, tick),
      own = p.side === "ours",
      wrecked = own && !!m.tally.wreck;
    q.root.enabled = !wrecked;
    if (wrecked) return;
    q.root.setPosition(pose.x, pose.y, pose.z);
    q.root.setRotation(attitude(pose, this.turn));
    const swung = own && m.stage === "takeoff" ? patrolSeconds(m, tick) - rails.swing : 1,
      engine = own ? (a.hp <= 0 || swung < 0 || a.engine === "dead" ? 0 : 0.25 + a.throttle * 0.75) : p.down !== undefined ? 0.15 : 1,
      fast = engine > 0.3;
    q.blur.enabled = fast;
    q.prop.enabled = !fast;
    // Still, till the mechanic pulls it over.
    q.prop.setLocalEulerAngles(
      0,
      0,
      own && a.engine === "dead" ? 25 : swung < 0 ? 70 + Math.max(0, swung + 0.5) * 500 : (seconds * 700 * Math.max(0.2, engine)) % 360,
    );
    const v = { x: p.vx * 30, y: p.vy * 30, z: p.vz * 30 },
      tail = this.turn.transformVector(new pc.Vec3(0, 0.2, 1));
    if (p.down !== undefined && !own) {
      o.core.skyFire(8000 + p.id, pose, 0.22, dt);
      this.trail(o.core, pose, tail, v, 0.05, true, dt, 0.03);
    }
    if (!own) return;
    q.rudder!.setLocalEulerAngles(0, Math.max(-24, Math.min(24, p.turn * 900)), 0);
    q.elevator!.setLocalEulerAngles(Math.max(-20, Math.min(20, -(p.nod ?? 0) * 700)), 0, 0);
    // Trouble shows behind her: petrol streaming from the tank, then smoke, then fire.
    if (a.leak !== undefined) this.trail(o.core, pose, tail, v, 0.95, false, dt, 0.05);
    if (a.hp < 45) this.trail(o.core, pose, tail, v, 0.2, a.hp < 25, dt, a.hp < 25 ? 0.05 : 0.1);
    if (a.hp <= 0) o.core.skyFire(8001, pose, 0.35, dt);
    const flies = o.local === a.pilot,
      mans = o.local === a.gunner && !this.watching,
      behind = (this.chase && flies) || this.watching;
    this.pilot.enabled = !flies || behind;
    this.gunner.enabled = (!mans || behind) && !a.fire?.out;
    this.drawFire(a, o.core, v, mans, tick, dt);
    this.racks.forEach((e, i) => (e.enabled = i < a.bombs));
    this.drawGun(o, pose, mans && !a.fire?.out, tick, v);
    const vickers = tick - a.firedAt;
    this.noseFlash.enabled = vickers >= 0 && vickers < 1;
    if (this.noseFlash.enabled) this.noseFlash.setLocalEulerAngles(0, 0, (a.firedAt * 47) % 360);
    // His dials: air speed, height, revolutions and petrol.
    const left = m.deadline ? Math.max(0, Math.min(1, (m.deadline - tick) / 24000)) : 1,
      reads = [a.speed / 70, (pose.y - aerodrome.y) / 620, engine + Math.sin(seconds * 31) * 0.01, left];
    this.hands.forEach((e, i) => e.setLocalEulerAngles(0, 0, 135 - 270 * Math.max(0, Math.min(1, reads[i]))));
    // She rumbles on the grass and shivers in the air; bursts close by throw the crew about.
    const rough = a.ground ? Math.min(1, a.speed / 14) * 0.9 : 0.12 + 0.5 * Math.max(0, a.speed / 54 - 0.9),
      t = seconds;
    this.sway.roll *= Math.exp(-3 * dt);
    this.sway.x = (Math.sin(t * 47) * 0.6 + Math.sin(t * 31.3) * 0.4) * rough * 0.007 * (o.shake ? 1 : 0.2);
    this.sway.y = (Math.sin(t * 58 + 1) * 0.6 + Math.sin(t * 23.7) * 0.4) * rough * 0.011 * (o.shake ? 1 : 0.2);
  }
  /** Flames out of the cowling, and the gunner on the wing with his extinguisher on them. */
  private drawFire(a: AirState, core: BattleFx, v: V3, mans: boolean, tick: number, dt: number) {
    const out = a.fire?.out ?? 0,
      left = a.fire?.left ?? 0,
      root = this.machines.get(1)!.root.getWorldTransform();
    if (left > 0)
      core.skyFire(8002, root.transformPoint(at1.set(0.1, 0.45, -2)), 0.25 + 0.75 * left, dt, 0.075, {
        x: v.x * 0.93,
        y: v.y * 0.93,
        z: v.z * 0.93,
      });
    if (out > 0 && !this.climber) {
      this.climber = this.place(
        "man on the wing",
        this.shape("man on the wing", () => mechanic("#4a3222", "#38261a")),
        this.machines.get(1)!.root,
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
    core.steam(root.transformPoint(at1.set(0.45, 0.45, -1.8 - Math.random() * 0.4)), this.burst0++, 2.2);
  }
  private climber?: pc.Entity;
  private spray = 0;
  private watching = false;
  /** Where the man on the gun looks, when he is somebody else. */
  gunnerLook?: { yaw: number; pitch: number };
  private firedAt = -100;
  // The gun lies along the observer's look, on the side of the ring he has pulled it to.
  private drawGun(
    o: { look: { yaw: number; pitch: number }; camera: pc.Entity; drum?: number },
    pose: Pose,
    mans: boolean,
    tick: number,
    own: V3,
  ) {
    const G = ringGunRules,
      looks = mans ? o.look : (this.gunnerLook ?? { yaw: pose.yaw + Math.PI, pitch: 0.1 }),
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
    poseMounted(this.lewis, o.drum);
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
    if (!mans) return;
    // His rounds leave the barrel he sees, across his line of sight at the range the sights are set for.
    const eye = o.camera.getPosition(),
      n = o.camera.forward;
    for (let i = 0; i < this.fired; i++) {
      const from = this.gun.getWorldTransform().transformPoint(at1.set(0, 0.012, -G.muzzle)),
        d = at2.set(eye.x + n.x * G.zero - from.x, eye.y + n.y * G.zero - from.y, eye.z + n.z * G.zero - from.z).normalize();
      this.tracers.push({
        x: from.x,
        y: from.y,
        z: from.z,
        vx: d.x * patrolRules.muzzle + own.x,
        vy: d.y * patrolRules.muzzle + own.y,
        vz: d.z * patrolRules.muzzle + own.z,
        at: tick,
      });
    }
  }
  private trail(core: BattleFx, at: V3, tail: V3, v: V3, load: number, cough: boolean, dt: number, every: number) {
    this.carry += dt;
    if (this.carry < every) return;
    this.carry = 0;
    core.exhaust(
      { x: at.x + tail.x * 3, y: at.y + tail.y * 3, z: at.z + tail.z * 3 },
      { x: v.x * 0.25, y: v.y * 0.25, z: v.z * 0.25 },
      load,
      this.burst0++,
      cough,
    );
  }

  /** What the engine leaves over the train, thicker the harder she is driven. */
  private steam(core: BattleFx, q: ReturnType<typeof carAt>, speed: number, dt: number) {
    this.puff -= dt;
    if (this.puff > 0) return;
    this.puff = speed > 15 ? 0.09 : 0.14;
    const n = { x: Math.sin(q.yaw), z: -Math.cos(q.yaw) };
    core.steam({ x: q.x + n.x * 4, y: q.y + 4.8, z: q.z + n.z * 4 }, this.burst0++, 9);
  }
  private drawGround(m: MissionState, a: AirState, core: BattleFx, tick: number, dt: number) {
    a.balloons.forEach((b, i) => {
      const e = this.balloons[i],
        burning = b.burnt !== undefined,
        age = burning ? (tick - b.burnt!) / 30 : 0,
        low = landHeight(b.x, b.z);
      const left = burning ? Math.max(0, 1 - age / 5.5) : 1;
      e.root.enabled = left > 0;
      e.cable.enabled = !burning;
      if (burning && age < 11) core.skyFire(8100 + i, b, Math.max(0.15, 1 - age / 9), dt);
      if (left <= 0) return;
      e.root.setPosition(b.x, b.y, b.z);
      // Nose to the wind, a little up, folding as she goes.
      e.root.setEulerAngles(9 + Math.sin(tick / 60 + i) * 2 + age * 6, 60 + i * 5 + Math.sin(tick / 90 + i) * 5, age * 4);
      e.root.setLocalScale(0.4 + 0.6 * left, left, 0.5 + 0.5 * left);
      e.cable.setPosition(b.x, low, b.z);
      e.cable.setLocalScale(1, Math.max(1, b.y - 8 - low), 1);
    });
    const late = Math.max(0, Math.min(1, tick - Math.floor(tick))) / 30;
    // Its engine is always the last of them here, however short the train.
    const spare = this.wagons.length - a.train.length;
    this.wagons.forEach((e, slot) => {
      const i = slot === this.wagons.length - 1 ? a.train.length - 1 : slot,
        hp = slot < this.wagons.length - 1 && slot >= this.wagons.length - 1 - spare ? undefined : a.train[i];
      e.enabled = hp !== undefined && hp >= 0;
      if (!e.enabled) return;
      const q = carAt(a, i, late),
        gone = hp! <= 0;
      e.setPosition(q.x, q.y, q.z);
      e.setLocalScale(1, gone ? 0.35 : 1, 1);
      e.setEulerAngles(-q.pitch * deg, 180 - q.yaw * deg + (gone ? 14 * Math.sin(i * 7) : 0), gone ? 18 * Math.sin(i * 5) : 0);
      if (gone) core.skyFire(8200 + i, { x: q.x, y: q.y + 2, z: q.z }, 0.16 + 0.1 * Math.sin(tick / 40 + i), dt);
      else if (i === a.train.length - 1 && m.stage === "train") this.steam(core, q, a.line.speed[i], dt);
    });
    this.bombs.forEach((e, i) => {
      const b = a.falling[i];
      e.enabled = !!b;
      if (!b) return;
      e.setPosition(b.x + b.vx * late, b.y + b.vy * late, b.z + b.vz * late);
      e.setRotation(attitude({ yaw: Math.atan2(b.vx, -b.vz), pitch: Math.atan2(b.vy, Math.hypot(b.vx, b.vz)), roll: 0 }));
    });
  }
  private drawFront(core: BattleFx, eye: pc.Vec3, dt: number) {
    this.barrage -= dt;
    if (this.barrage > 0) return;
    const r = Math.random;
    this.barrage = 0.35 + r() * 0.9;
    const z = Math.max(-1850, Math.min(1850, eye.z + (r() - 0.5) * 1500)),
      x = frontAt(z) + (r() - 0.5) * 300;
    if (Math.abs(x - eye.x) < 1300) core.blast({ x, y: landHeight(x, z), z }, "heavy", this.burst0++, 1.25);
  }
  private drawClouds(camera: pc.Entity, seconds: number) {
    const eye = camera.getPosition(),
      right = camera.right,
      up = camera.up,
      ahead = camera.forward,
      q = this.quads,
      { top, shade } = this.light;
    q.begin([eye.x, eye.y, eye.z], [right.x, right.y, right.z], [up.x, up.y, up.z]);
    for (const c of this.clouds) c.d = (c.x - eye.x) ** 2 + (c.z - eye.z) ** 2;
    this.clouds.sort((x, y) => y.d - x.d);
    for (const c of this.clouds) {
      if ((c.x - eye.x) * ahead.x + (c.y - eye.y) * ahead.y + (c.z - eye.z) * ahead.z < -c.size * 2 || c.d > 3000 ** 2) continue;
      const r = scatter(c.seed);
      if (c.smoke) {
        const low = landHeight(c.x, c.z);
        for (let i = 0; i < 11; i++) {
          const rise = (seconds * 0.018 + i / 11) % 1,
            size = c.size * (0.35 + rise * 1.7);
          q.sprite(
            c.x + rise ** 1.5 * 190,
            low + rise * 170,
            c.z + rise * 24 + Math.sin(i * 2.1) * 7,
            size,
            size,
            i * 1.3,
            0,
            0.1,
            0.09,
            0.085,
            0.5 * (1 - rise) * Math.min(1, rise * 8),
          );
        }
        continue;
      }
      for (let k = 0; k < 14; k++) {
        const high = r(),
          x = c.x + (r() - 0.5) * c.size * 2.3,
          y = c.y + (high - 0.25) * c.size * 0.62 * (1 - Math.abs(x - c.x) / c.size / 2),
          z = c.z + (r() - 0.5) * c.size * 1.7,
          size = c.size * (0.55 + r() * 0.6);
        const d = Math.hypot(x - eye.x, y - eye.y, z - eye.z),
          near = Math.max(0.05, Math.min(1, (d - size * 0.25) / (size * 0.9))),
          lit = 0.18 + 0.82 * high;
        q.sprite(
          x,
          y,
          z,
          size,
          size * 0.78,
          (r() - 0.5) * 0.9,
          0,
          shade.r + (top.r - shade.r) * lit,
          shade.g + (top.g - shade.g) * lit,
          shade.b + (top.b - shade.b) * lit,
          (0.34 + 0.22 * r()) * near,
        );
      }
    }
    q.end();
    this.cloudMesh.setPositions(q.positions);
    this.cloudMesh.setUvs(0, q.uvs);
    this.cloudMesh.setColors32(q.colors);
    this.cloudMesh.update(pc.PRIMITIVE_TRIANGLES, false);
  }

  /** Shells, bombs and hits, as the mission tells of them. */
  burst(e: Extract<Event, { type: "mission" }>, core: BattleFx) {
    if (e.phase !== "burst") return;
    const at = e.at,
      seed = this.burst0++;
    if (e.kind === "archie") {
      core.flak(at, seed);
      const d = Math.hypot(at.x - this.eye.x, at.y - this.eye.y, at.z - this.eye.z);
      if (d < 45) this.sway.roll += (seed % 2 ? 1 : -1) * 0.12 * (1 - d / 45);
    } else if (e.kind === "green" || e.kind === "red") this.squadron.fire(e.kind, at);
    else if (e.kind === "hit") core.exhaust(at, { x: 0, y: 1, z: 0 }, 0.6, seed);
    else if (e.kind === "bomb") core.blast(at, "heavy", seed, 1.3);
    else if (e.kind === "wagon") {
      core.blast(at, "heavy", seed, 2.6);
      core.skyBurst({ x: at.x, y: at.y + 6, z: at.z }, seed);
    } else if (e.kind === "balloon") core.skyBurst(at, seed);
    else if (e.kind === "crash") core.blast(at, "heavy", seed, 1.8);
    else core.blast(at, "field", seed, 1.2);
  }
  destroy() {
    this.root.destroy();
    for (const m of this.meshes) m.destroy();
    for (const m of this.materials) m.destroy();
    for (const t of this.textures) t.destroy();
  }
}
