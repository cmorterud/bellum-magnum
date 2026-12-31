// The Dawn Patrol on screen: the country and what stands on it, the clouds,
// the machines in the air and the cockpit the player looks out of. Reads the
// mission's state and never changes it. Pictures: src/flight/land-picture.ts,
// shapes: src/flight/aircraft.ts and src/flight/scenery.ts.
import * as pc from "playcanvas";
import type { BattleFxCore as BattleFx } from "../battle-fx";
import { FxQuads } from "../engine/render/fx-quads";
import type { V3 } from "../engine/vec";
import { homecoming, patrolRules, rails } from "../missions/dawn/rules";
import { carAt, crewOf, planeOf, seenFrom } from "../missions/dawn/state";
import { patrolSeconds } from "../missions/dawn/squadron";
import type { AirState, MissionState, Plane } from "../missions/types";
import type { Event } from "../sim-types";
import { puffPixels } from "../zeppelin-raid-view";
import type { MountedParts } from "../render/mounted-gun";
import { aeroplaneModel } from "../render/vehicle-models";
import { airman, balloonBody, brisfitBody, brisfitElevator, brisfitRudder, propeller, propellerBlur, scoutBody } from "./aircraft";
import { brisfit } from "./brisfit";
import { CrewView, Trail, type Tracer } from "./crew-view";
import { cloudDepth, cloudsOf } from "./clouds";
import { aerodrome, frontAt, landHeight, landSize, parkedAt, petrol, scatter, villages } from "./land";
import { grainPixels, paintLand } from "./land-picture";
import { attitude, poseAt } from "./pose";
import { gunnerEye, wingEye } from "./ring-gun";
import { bomb, gunWagon, scenery, wagon } from "./scenery";
import { joined, Shape, type Solid, tint } from "./shape";
import { SquadronView } from "./squadron-view";

const deg = 180 / Math.PI;
/** Metres: past this the wings are drawn plain. */
const wingsPlainFrom = 60;
type Machine = {
  root: pc.Entity;
  /** Whether her shadow is drawn. */
  shades: (on: boolean) => void;
  prop: pc.Entity;
  blur: pc.Entity;
  side: Plane["side"];
  crew?: CrewView;
};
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
  // Rounds the rear guns have fired since they were last drawn, by the man at each, and the player's own on their way.
  private fired = new Map<number, number>();
  private tracers: Tracer[] = [];
  private trail = new Trail();
  private quads = new FxQuads(900, 1, 1);
  private cloudMesh!: pc.Mesh;
  private clouds: { x: number; y: number; z: number; size: number; seed: number; d: number; smoke?: boolean }[] = [];
  private parked: pc.Entity[] = [];
  private pall = { x: petrol.x, y: 0, z: petrol.z, size: 62, seed: 9100, d: 0, smoke: true };
  private barrage = 0;
  private burst0 = 1;
  private sway = { x: 0, y: 0, roll: 0 };
  private eye = new pc.Vec3();
  private turn = new pc.Quat();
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
      {
        shape: this.shape.bind(this),
        made: this.bristol.bind(this),
        place: (name, mesh, on, shadows, material) => this.place(name, mesh, on, shadows, material),
      },
      this.materials,
    );
  }

  private mesh(s: Solid) {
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
  private shape(kind: string, make: () => Solid) {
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
    // As many as two crews are given.
    const cars = patrolRules.train.cars + patrolRules.pair.cars;
    this.wagons = Array.from({ length: cars }, (_, i) => this.place("ammunition train", i === 0 ? guns : i === cars - 1 ? engine : box));
    const bag = this.shape("balloon", balloonBody),
      cable = this.shape("cable", () => {
        const s = new Shape();
        s.tube([0, 0, 0], [0, 1, 0], 0.09, tint("#33322c"), 4);
        return s;
      });
    this.balloons = Array.from({ length: 3 + patrolRules.pair.balloons }, () => ({
      root: this.place("balloon", bag, this.root, false),
      cable: this.place("cable", cable, this.root, false),
    }));
    yield "balloons";
    // Three more of the squadron's machines on the grass.
    for (let i = 0; i < 3; i++) {
      const e = this.place("parked", this.company(false, false)),
        x = aerodrome.x - 130 + i * 48,
        z = aerodrome.z + 158;
      e.setPosition(x, landHeight(x, z) + 1.72, z);
      e.setEulerAngles(8, 0, 0);
      const p = this.place(
        "propeller",
        this.shape("propeller", () => this.bristol("propeller") ?? propeller()),
        e,
      );
      p.setLocalPosition(brisfit.prop.x, brisfit.prop.y, brisfit.prop.z);
      p.setLocalEulerAngles(0, 0, 70 + i * 40);
    }
    yield "aeroplanes";
    this.body("brisfit");
    this.body("brisfit", false);
    yield "aeroplanes";
    this.company(true);
    yield "aeroplanes";
    this.company(false);
    yield "aeroplanes";
    for (const kind of ["albatros", "triplane", "black", "brother"] as const) {
      this.body(kind);
      yield "aeroplanes";
      this.body(kind, false);
      yield "aeroplanes";
    }
    // The enemy's own on their airfield, as many as two crews find there.
    this.parked = Array.from({ length: patrolRules.field.planes + patrolRules.pair.parked }, (_, i) => {
      const e = this.place("parked scout", this.body("albatros", false)),
        q = parkedAt(i);
      e.setPosition(q.x, q.y, q.z);
      e.setEulerAngles(6, -q.yaw * deg, 0);
      return e;
    });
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
    this.far = [this.clear.start * [1.35, 1, 0.6][sky], this.clear.end * [1.1, 1, 0.68][sky]];
    [fog.start, fog.end] = this.far;
    const front = this.clouds.filter((c) => c.smoke);
    this.clouds = cloudsOf(sky).map((c) => ({ ...c, d: 0 }));
    this.clouds.push(...front);
  }
  private clear?: { start: number; end: number };
  private far = [0, 0];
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
  /** A part of the squadron's own machine, as it was made in Blender (art/bristol_flown.py). */
  private bristol(part: string) {
    return aeroplaneModel("bristol_flown")?.get(part);
  }
  private body(kind: NonNullable<Plane["kind"]>, fine = true) {
    const made = aeroplaneModel(kind === "brisfit" ? "bristol_flown" : `scout_${kind}`)?.get(fine ? "body" : "far");
    return this.shape(
      fine ? kind : `plain ${kind}`,
      () => made ?? (kind === "brisfit" ? brisfitBody(undefined, fine) : scoutBody(kind, fine)),
    );
  }
  /** One of the squadron's that no player is in, whole in one draw: her rudder and elevator stay still, and so do the men in her, if she has any. */
  private company(fine: boolean, men = true) {
    return this.shape(`${fine ? "" : "plain "}company${men ? "" : ", empty"}`, () => {
      const far = !fine && this.bristol("men");
      return joined([
        { of: this.bristol(fine ? "body" : "far") ?? brisfitBody(undefined, fine) },
        { of: this.bristol("rudder") ?? brisfitRudder(), at: brisfit.rudder },
        { of: this.bristol("elevator") ?? brisfitElevator(), at: brisfit.elevator },
        ...(!men
          ? []
          : far
            ? [{ of: far }]
            : [
                { of: this.bristol("pilot") ?? airman(), at: brisfit.pilotEye },
                { of: this.bristol("observer") ?? airman(true), at: brisfit.gunnerEye, aft: true },
              ]),
      ]);
    });
  }
  private drawn(p: Pick<Plane, "side" | "kind">, fine = true) {
    return p.side === "friends" ? this.company(fine) : this.body(p.kind ?? "albatros", fine);
  }
  /** Ribs and stitches only for a machine near enough to see them on. */
  private near(e: pc.Entity, p: Plane, eye: pc.Vec3) {
    const drawn = e.render!.meshInstances[0],
      mesh = this.drawn(p, e.getPosition().distance(eye) < wingsPlainFrom);
    if (drawn.mesh !== mesh) drawn.mesh = mesh;
  }
  /** Lets `shape` cast a shadow where `e` is, and be seen nowhere. Destroying `e` ends it. */
  private shadow(e: pc.Entity, shape: pc.Mesh) {
    const world = this.app.scene.layers.getLayerById(pc.LAYERID_WORLD)!,
      caster = new pc.MeshInstance(shape, this.solid, e);
    caster.castShadow = true;
    let on = false;
    const show = (shown: boolean) => {
      if (on === shown) return;
      on = shown;
      if (on) world.addShadowCasters([caster]);
      else world.removeShadowCasters([caster]);
    };
    e.once("destroy", () => {
      show(false);
      caster.destroy();
    });
    return show;
  }
  private machine(p: Plane): Machine {
    const own = p.side === "ours",
      kind = p.kind ?? "albatros";
    let m = this.machines.get(p.id);
    if (m?.side === p.side) return m;
    // One of the squadron's that players have taken over, or given back, is made up again with what shows of her crew.
    m?.root.destroy();
    const root = this.place(kind, this.drawn(p));
    // Nobody sees a rib in a shadow: the plain wings cast it, near or far.
    root.render!.castShadows = false;
    const shades = this.shadow(root, this.drawn(p, false));
    const at = kind === "brisfit" ? brisfit.prop : { x: 0, y: 0.02, z: kind === "triplane" || kind === "brother" ? -2.9 : -3.25 };
    const prop = this.place(
      "propeller",
      this.shape("propeller", () => this.bristol("propeller") ?? propeller()),
      root,
    );
    prop.setLocalPosition(at.x, at.y, at.z);
    // The glass of the screen the pilot looks past.
    if (own && this.bristol("glass"))
      this.place(
        "windscreen",
        this.shape("windscreen", () => this.bristol("glass")!),
        root,
        false,
        this.blurMaterial(),
      );
    const blur = this.place("propeller blur", this.shape("blur", propellerBlur), root, false, this.blurMaterial());
    blur.setLocalPosition(at.x, at.y, at.z);
    m = { root, shades, prop, blur, side: p.side };
    if (p.side === "friends") this.squadron.crew(p, root);
    if (own)
      m.crew = new CrewView(
        {
          shape: this.shape.bind(this),
          made: this.bristol.bind(this),
          place: (name, mesh, on, shadows, material) => this.place(name, mesh, on, shadows, material),
        },
        root,
        this.glow(),
      );
    this.machines.set(p.id, m);
    return m;
  }
  private glowing?: pc.StandardMaterial;
  private glow() {
    if (this.glowing) return this.glowing;
    const m = (this.glowing = new pc.StandardMaterial());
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
    return m;
  }
  /** This man's rear gun has fired: his own is seen at the trigger in co-op, before the room has answered (src/coop/fire-prediction.ts). */
  shot(actor: number) {
    this.fired.set(actor, (this.fired.get(actor) ?? 0) + 1);
  }
  /** The rear gun and what his hands work on it, while the player at this screen has it. */
  get rearGun(): MountedParts | undefined {
    for (const { crew } of this.machines.values()) if (crew?.manned) return crew.manned;
    return undefined;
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
    const at = m?.air && seenFrom(m, id);
    if (!m || !at) return false;
    const { c: a, own } = at,
      // With no machine left he watches the other crew from behind them.
      follows = !(id === a.pilot || id === a.gunner);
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
    if ((this.chase && flies) || follows) {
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
    camera.rotateLocal(0, 0, -(pose.roll * ((this.chase && flies) || follows ? 0.25 : 0.55) * facing + (shake ? s.roll : 0)) * deg);
    return true;
  }

  draw(o: {
    /** The tick the state is of: what is drawn may be a little before it. */
    now: number;
    /** Where the man at a rear gun looks, and how far he is through a change of its drum, 0 to 1. */
    gunner: (id: number) => { yaw: number; pitch: number; drum?: number } | undefined;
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
    // The way a round's own machine goes, which it takes with it.
    const way = (actor: number) => {
        const p = m && planeOf(m, crewOf(m, actor));
        return { x: (p?.vx ?? 0) * 30, y: (p?.vy ?? 0) * 30, z: (p?.vz ?? 0) * 30 };
      },
      crew = crewOf(m, o.local),
      late = Math.max(-6, Math.min(1, tick - o.now)) / 30;
    for (const b of o.projectiles) {
      const age = tick - b.bornAt;
      // His own from the rear gun he saw leave the barrel at the trigger: those are drawn below.
      if (age < 0 || (b.actor === o.local && b.actor === crew?.gunner && b.weaponId !== "Vickers")) continue;
      this.streak(
        core,
        { x: b.x + b.vx * late, y: b.y + b.vy * late, z: b.z + b.vz * late },
        b,
        b.actor >= 0 ? way(b.actor) : undefined,
        age,
      );
    }
    if (!m || !a) return;
    this.drawGround(m, a, core, tick, dt);
    this.squadron.draw(m, a, core, tick, dt);
    const aboard = seenFrom(m, o.local)?.own.id;
    for (const p of m.planes ?? []) this.drawPlane(p, m, o, tick, dt, seconds, p.id === aboard);
    this.fired.clear();
    this.tracers = this.tracers.filter((q) => tick >= q.at && tick - q.at < 38);
    for (const q of this.tracers) {
      const t = (tick - q.at) / 30;
      this.streak(core, { x: q.x + q.vx * t, y: q.y + q.vy * t, z: q.z + q.vz * t }, q, way(o.local), tick - q.at);
    }
    for (const [id, q] of this.machines)
      if (!m.planes?.some((p) => p.id === id)) {
        q.root.destroy();
        this.machines.delete(id);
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
    o: Parameters<FlightView["draw"]>[0],
    tick: number,
    dt: number,
    seconds: number,
    /** The machine this screen is seen from. */
    aboard: boolean,
  ) {
    const q = this.machine(p),
      pose = poseAt(p, tick),
      c = q.crew && m.air!.crews.find((k) => k.id === p.id);
    q.root.enabled = !c?.wreck;
    q.shades(!c?.wreck);
    if (c?.wreck) {
      q.crew?.leave();
      return;
    }
    q.root.setPosition(pose.x, pose.y, pose.z);
    this.near(q.root, p, o.camera.getPosition());
    q.root.setRotation(attitude(pose, this.turn));
    const swung = c && m.stage === "takeoff" ? patrolSeconds(m, tick) - rails.swing : 1,
      engine = c ? (c.hp <= 0 || swung < 0 || c.engine === "dead" ? 0 : 0.25 + c.throttle * 0.75) : p.down !== undefined ? 0.15 : 1,
      fast = engine > 0.3;
    q.blur.enabled = fast;
    q.prop.enabled = !fast;
    // Still, till the mechanic pulls it over.
    q.prop.setLocalEulerAngles(
      0,
      0,
      c?.engine === "dead" ? 25 : swung < 0 ? 70 + Math.max(0, swung + 0.5) * 500 : (seconds * 700 * Math.max(0.2, engine)) % 360,
    );
    const tail = this.turn.transformVector(new pc.Vec3(0, 0.2, 1));
    if (p.down !== undefined && !c) {
      o.core.skyFire(8000 + p.id, pose, 0.22, dt);
      this.trail.puff(o.core, pose, tail, { x: p.vx * 30, y: p.vy * 30, z: p.vz * 30 }, 0.05, true, dt, 0.03);
    }
    if (!c || !q.crew) return;
    const flies = o.local === c.pilot;
    q.crew.fired += this.fired.get(c.gunner) ?? 0;
    this.tracers.push(
      ...q.crew.draw(
        {
          flies,
          mans: o.local === c.gunner,
          outside: (this.chase && flies) || this.watching,
          look: o.look,
          gunner: o.gunner(c.gunner),
          camera: o.camera,
          core: o.core,
        },
        p,
        c,
        m,
        pose,
        engine,
        tick,
        dt,
        tail,
      ),
    );
    if (!aboard) return;
    // She rumbles on the grass and shivers in the air; bursts close by throw the crew about.
    const rough = c.ground ? Math.min(1, c.speed / 14) * 0.9 : 0.12 + 0.5 * Math.max(0, c.speed / 54 - 0.9),
      t = seconds;
    this.sway.roll *= Math.exp(-3 * dt);
    this.sway.x = (Math.sin(t * 47) * 0.6 + Math.sin(t * 31.3) * 0.4) * rough * 0.007 * (o.shake ? 1 : 0.2);
    this.sway.y = (Math.sin(t * 58 + 1) * 0.6 + Math.sin(t * 23.7) * 0.4) * rough * 0.011 * (o.shake ? 1 : 0.2);
  }
  private watching = false;

  /** What the engine leaves over the train, thicker the harder she is driven. */
  private steam(core: BattleFx, q: ReturnType<typeof carAt>, speed: number, dt: number) {
    this.puff -= dt;
    if (this.puff > 0) return;
    this.puff = speed > 15 ? 0.09 : 0.14;
    const n = { x: Math.sin(q.yaw), z: -Math.cos(q.yaw) };
    core.steam({ x: q.x + n.x * 4, y: q.y + 4.8, z: q.z + n.z * 4 }, this.burst0++, 9);
  }
  private drawGround(m: MissionState, a: AirState, core: BattleFx, tick: number, dt: number) {
    this.balloons.forEach((e, i) => {
      if (!a.balloons[i]) e.root.enabled = e.cable.enabled = false;
    });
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
    this.parked.forEach((e, i) => {
      // Before the raid, and on a flight that goes for the train, their field is as it always is.
      const hp = a.raid === "field" ? a.parked[i] : i < patrolRules.field.planes ? 1 : undefined,
        gone = hp === 0,
        q = parkedAt(i);
      e.enabled = hp !== undefined && hp >= 0;
      if (!e.enabled) return;
      e.setLocalScale(1, gone ? 0.5 : 1, gone ? 0.8 : 1);
      e.setEulerAngles(gone ? 16 : 6, -q.yaw * deg + (gone ? 25 * Math.sin(i * 7) : 0), gone ? 22 * Math.sin(i * 5) : 0);
      if (gone) core.skyFire(8500 + i, { x: q.x, y: q.y + 0.6, z: q.z }, 0.15 + 0.07 * Math.sin(tick / 40 + i), dt);
    });
    // The petrol burns for the rest of the flight, and its smoke can be seen from the lines.
    const alight = a.raid === "field" && a.petrol <= 0;
    if (alight !== this.clouds.includes(this.pall)) {
      if (alight) this.clouds.push(this.pall);
      else this.clouds = this.clouds.filter((c) => c !== this.pall);
    }
    if (alight)
      for (let i = 0; i < 3; i++)
        core.skyFire(
          8520 + i,
          { x: petrol.x - 5 + i * 5, y: petrol.y + 2 + i * 3, z: petrol.z },
          0.8 + 0.15 * Math.sin(tick / 30 + i * 2),
          dt,
        );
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
      { top, shade } = this.light,
      // Inside one there is nothing to see but white, and the ground is gone.
      deep = this.sky === undefined ? 0 : Math.min(1, cloudDepth(this.sky, eye) * 3.5),
      { fog } = this.app.scene;
    if (this.sky !== undefined && this.clear) {
      const [start, end] = this.far;
      fog.start = start + (10 - start) * deep;
      fog.end = end + (190 - end) * deep;
    }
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
          near = Math.max(0.05 + 0.6 * deep, Math.min(1, (d - size * 0.25) / (size * 0.9))),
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
    else if (e.kind === "petrol") {
      core.blast(at, "heavy", seed, 3.4);
      for (let i = 0; i < 4; i++)
        core.skyBurst({ x: at.x + (i % 2 ? 9 : -9), y: at.y + 7 + i * 9, z: at.z + (i < 2 ? 6 : -6) }, seed * 4 + i);
    } else if (e.kind === "wagon") {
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
