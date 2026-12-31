// Tank models and their per-frame pose (src/tanks.ts holds the simulation).
// The hull is one merged, vertex-coloured mesh with plates, rivets, hatches
// and mud (src/tank-geometry.ts); each side's track loop, sprocket, idler and
// road wheels are baked at a few phases and swapped as the track runs, so the
// running gear turns at no geometry cost. On top of the simulated pose the
// hull rides a spring: it squats as it pulls away, noses down when it stops,
// rocks back when the gun fires, jolts when hit and shudders with the engine.
// Exhaust, thrown earth and track marks come from the shared battle effects.
// Local -Z is forward.
import type { RenderScene } from "./render/scene";
import { vehicleUv1 } from "./vehicle-surfaces";
import * as pc from "playcanvas";
import { angleDelta } from "./awareness";
import { wakeId } from "./round-wakes";
import type { BattleFxCore } from "./battle-fx";
import { drawTogether, type Together } from "./engine/render/drawn-together";
import type { Work } from "./engine/sliced-work";
import type { MapDefinition } from "./map";
import { hullGeometry, runningGear, tankPalette, trackGeometry, trackPhases, trackPitch, type TankMeshData } from "./tank-geometry";
import type { GlbPart } from "./glb-read";
import { blenderTank, blenderWreck, runTrack, undustedMaterial } from "./render/blender-tank";
import { machineGunMounts, mountAt, tankRules, type Tank, type TankModel } from "./tanks";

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

// The hull's ride: spring stiffness and damping, how much it squats per
// m/s² and how hard the gun and a hit kick it. Presentation only.
export const tankRide = {
  stiffness: 70,
  damping: 5.5,
  squat: 0.09,
  recoil: 0.11,
  hitKick: 0.05,
  // Engine shudder: amplitude in metres at idle and flat out, and its rate.
  idleShudder: 0.004,
  loadShudder: 0.011,
  shudderHz: 19,
  // Ground roughness felt through the tracks while moving.
  rough: 0.018,
};

interface Motion {
  time: number;
  pitch: number;
  pitchV: number;
  roll: number;
  rollV: number;
  // The simulated roll this frame, so the camera takes only the spring's swing.
  baseRoll: number;
  heave: number;
  heaveV: number;
  speed: number;
  yaw: number;
  turned: number;
  firedAt: number;
  hp: number;
  recoil: number;
  effort: number;
  exhaust: number;
  dust: number;
  ruts: [number, number];
  travel: number;
  seed: number;
}

interface TankMesh {
  root: pc.Entity;
  hull: pc.Entity;
  tracks: { e: pc.Entity; side: -1 | 1; phase: number }[];
  guns: { pivot: pc.Entity; tube: pc.Entity; length: number; side: number }[];
  // One per entry in machineGunMounts, in the same order.
  mgs: pc.Entity[];
  // Its guns and their mounts, drawn as one.
  arms?: Together;
  wrecked: boolean;
  // Swapped for the burst hull of the Blender trial.
  burst?: boolean;
  model: TankModel;
  motion: Motion;
}

// Shells in flight, from a small fixed pool. The main gun's flash and barrel
// smoke come from the shared weapon effects (src/weapon-fx.ts).
const shellPool = 4;

// Where each model's exhaust leaves the hull (render-local).
const exhaustAt: Record<TankModel, [number, number, number][]> = {
  "mark-iv": [[0.55, 2.66, 2.4]],
  a7v: [
    [-0.9, 2.6, 3.15],
    [0.9, 2.6, 3.15],
  ],
  "saint-chamond": [[-0.9, 2.45, 2.85]],
};

// Below this many metres a passing shell stirs the ground, every so many metres of flight.
const shellDust = { height: 3.2, spacing: 3.5 };

export interface TankViewOptions {
  // The merged, vertex-coloured material the hull and tracks draw with.
  meshMaterial: () => pc.Material;
  fx?: () => BattleFxCore | undefined;
  ground?: (x: number, z: number) => number;
  // Mud: clods and wet ruts instead of dust.
  wet?: () => boolean;
  // Gives parts of one plain colour each a colour a vertex, so they can share a mesh (src/engine/render/tint-folding.ts).
  fold?: (parts: pc.MeshInstance[]) => void;
}

export class TankView {
  private meshes = new Map<number, TankMesh>();
  private shellStarts = new Map<number, { x: number; y: number; z: number; dust: number }>();
  // Baked meshes, shared by every tank of a model.
  private hullMeshes = new Map<TankModel, pc.Mesh>();
  private trackMeshes = new Map<string, pc.Mesh>();
  private charred?: pc.Material;
  // Guns and wrecks made in Blender.
  private parts = new Map<string, pc.Mesh>();
  // How a tank was riding when its new model came.
  private riding = new Map<number, Motion>();
  private lastTime = -1;
  constructor(
    private app: pc.Application,
    private cube: Cube,
    private material: Material,
    private options?: TankViewOptions,
  ) {}

  // The hull's ride for the commander's camera: heave in metres, roll in
  // radians off the simulated pose, gun recoil 0..1 and engine shudder.
  rideOf(id: number) {
    const m = this.meshes.get(id)?.motion;
    if (!m) return undefined;
    const t = tankRide;
    return {
      heave: m.heave,
      roll: m.roll - m.baseRoll,
      recoil: m.recoil,
      shudder: t.idleShudder + (t.loadShudder - t.idleShudder) * m.effort,
    };
  }

  reset() {
    for (const mesh of this.meshes.values()) mesh.root.destroy();
    this.meshes.clear();
    this.shellStarts.clear();
    this.lastTime = -1;
  }

  // Gun shells in flight: a dark shell with its base still glowing, a long
  // grey wake, and dust swept up where one skims the ground.
  private effects(g: RenderScene, alpha: number) {
    const core = this.options?.fx?.();
    if (!core) return;
    for (const s of g.tanks?.shells ?? []) {
      const speed = Math.hypot(s.vx, s.vy, s.vz) || 1,
        x = s.previous.x + (s.x - s.previous.x) * alpha,
        y = s.previous.y + (s.y - s.previous.y) * alpha,
        z = s.previous.z + (s.z - s.previous.z) * alpha;
      const dx = s.vx / speed,
        dy = s.vy / speed,
        dz = s.vz / speed;
      // How far it has come, near enough: no wake reaches back through the gun.
      const start = this.shellStarts.get(s.id) ?? { x: s.previous.x, y: s.previous.y, z: s.previous.z, dust: 0 };
      this.shellStarts.set(s.id, start);
      const flown = Math.hypot(x - start.x, y - start.y, z - start.z);
      core.streaks.push({
        x,
        y,
        z,
        dx,
        dy,
        dz,
        length: Math.min(Math.max(1.2, flown), speed / 30),
        kind: "shot",
        id: wakeId.gun(s.id),
        speed,
        flown,
      });
      const ground = this.options?.ground?.(x, z);
      if (ground !== undefined && y - ground < shellDust.height && flown - start.dust > shellDust.spacing) {
        start.dust = flown;
        core.skim(
          { x, y: ground, z },
          { x: dx, y: dy, z: dz },
          1 - (y - ground) / shellDust.height,
          s.id * 3.1 + flown,
          !!this.options?.wet?.(),
        );
      }
    }
    if (this.shellStarts.size > 64) {
      const live = new Set((g.tanks?.shells ?? []).map((s) => s.id));
      for (const id of this.shellStarts.keys()) if (!live.has(id)) this.shellStarts.delete(id);
    }
  }

  private joint(name: string, parent: pc.Entity, x = 0, y = 0, z = 0) {
    const e = new pc.Entity(name);
    parent.addChild(e);
    e.setLocalPosition(x, y, z);
    return e;
  }
  private barrel(name: string, parent: pc.Entity, length: number, radius: number, c: string, own?: pc.Mesh) {
    if (own) return this.meshEntity(name, parent, own);
    const tube = this.joint(name, parent, 0, 0, -length / 2);
    tube.addComponent("render", { type: "cylinder", material: this.material(c), castShadows: true, receiveShadows: true });
    tube.setLocalEulerAngles(90, 0, 0);
    tube.setLocalScale(radius * 2, length, radius * 2);
    return tube;
  }
  private upload(data: TankMeshData | GlbPart) {
    const mesh = new pc.Mesh(this.app.graphicsDevice);
    mesh.setPositions(data.positions);
    mesh.setNormals(data.normals);
    mesh.setUvs(0, data.uvs);
    mesh.setUvs(1, vehicleUv1(data.positions, data.normals));
    mesh.setColors(data.colors);
    mesh.setIndices(data.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    mesh.incRefCount();
    return mesh;
  }
  private meshEntity(name: string, parent: pc.Entity, mesh: pc.Mesh) {
    const e = this.joint(name, parent);
    const material = this.options?.meshMaterial() ?? this.material("#ffffff");
    e.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, material)], castShadows: true, receiveShadows: true });
    return e;
  }
  /** The model made in Blender, once it is here. Tanks already in the field are built anew when it comes. */
  private ownModel(model: TankModel) {
    return blenderTank(model, () => {
      for (const [id, mesh] of this.meshes)
        if (mesh.model === model && !mesh.wrecked) {
          mesh.root.destroy();
          this.meshes.delete(id);
          this.riding.set(id, mesh.motion);
        }
      this.hullMeshes.delete(model);
      for (const key of this.trackMeshes.keys()) if (key.startsWith(`${model}:`)) this.trackMeshes.delete(key);
    });
  }
  private part(key: string, part: GlbPart) {
    let mesh = this.parts.get(key);
    if (!mesh) this.parts.set(key, (mesh = this.upload(part)));
    return mesh;
  }
  private trackMesh(model: TankModel, side: -1 | 1, phase: number) {
    const key = `${model}:${side}:${phase}`;
    let mesh = this.trackMeshes.get(key);
    const own = !mesh && this.ownModel(model);
    if (own) this.trackMeshes.set(key, (mesh = this.upload(runTrack(model, side, phase, own.shoe))));
    if (!mesh) {
      const c = tankPalette[model];
      this.trackMeshes.set(
        key,
        (mesh = this.upload(
          trackGeometry(
            model,
            side,
            (phase / trackPhases) * trackPitch,
            { shoe: c.shoe, wheel: c.wheel, hub: c.dark },
            { mud: c.mud, mudHeight: 1.7 },
          ),
        )),
      );
    }
    return mesh;
  }

  // The tracks at every step of their run, a mesh at a time: made as a tank
  // first rolled, each step was a hitch of its own.
  *warmTracks(models: Iterable<TankModel>): Work {
    for (const model of new Set(models))
      for (const side of [-1, 1] as const)
        for (let phase = 0; phase < trackPhases; phase++) {
          this.trackMesh(model, side, phase);
          yield "tank tracks";
        }
  }

  // The burst hull of the Blender trial in the whole tank's place (`?blender`). False while there is none.
  private burstOpen(mesh: TankMesh) {
    const part = blenderWreck(mesh.model);
    if (!part) return false;
    mesh.arms?.apart();
    for (const child of [...mesh.hull.children]) child.enabled = false;
    const e = this.meshEntity("burst hull", mesh.hull, this.part(`${mesh.model} wreck`, part));
    e.render!.meshInstances[0].material = undustedMaterial(e.render!.meshInstances[0].material!);
    return true;
  }

  private build(t: Tank): TankMesh {
    blenderWreck(t.model);
    const own = this.ownModel(t.model);
    const root = this.joint(`${t.name} tank`, this.app.root);
    const hull = this.joint("hull", root);
    const c = tankPalette[t.model];
    let hullMesh = this.hullMeshes.get(t.model);
    if (!hullMesh) this.hullMeshes.set(t.model, (hullMesh = this.upload(own?.hull ?? hullGeometry(t.model))));
    this.meshEntity("hull plates", hull, hullMesh);
    const mesh: TankMesh = {
      root,
      hull,
      tracks: [],
      guns: [],
      mgs: [],
      wrecked: false,
      model: t.model,
      motion: this.riding.get(t.id) ?? {
        time: -1,
        pitch: t.pitch,
        pitchV: 0,
        roll: t.roll,
        rollV: 0,
        baseRoll: t.roll,
        heave: 0,
        heaveV: 0,
        speed: t.speed,
        yaw: t.yaw,
        turned: 0,
        firedAt: t.cannon.firedAt,
        hp: t.hp,
        recoil: 0,
        effort: 0,
        exhaust: 0,
        dust: 0,
        ruts: [0, 0],
        travel: t.travel,
        seed: t.id * 97.3,
      },
    };
    for (const side of [-1, 1] as const) {
      const e = this.meshEntity(side < 0 ? "left track" : "right track", hull, this.trackMesh(t.model, side, 0));
      mesh.tracks.push({ e, side, phase: 0 });
    }
    // Main guns.
    const gun = own && this.part(`${t.model} gun`, own.gun);
    if (t.model === "mark-iv")
      for (const side of [-1, 1]) {
        const pivot = this.joint("sponson gun", hull, side * 2.15, 1.25, -1.25);
        mesh.guns.push({ pivot, tube: this.barrel("6-pounder", pivot, 1.25, 0.065, c.dark, gun), length: 1.25, side });
      }
    else if (t.model === "a7v") {
      const pivot = this.joint("57 mm gun", hull, 0, 1.45, -3.55);
      mesh.guns.push({ pivot, tube: this.barrel("57 mm gun", pivot, 1.0, 0.07, c.dark, gun), length: 1, side: 0 });
    } else {
      const pivot = this.joint("75 mm gun", hull, 0, 1.25, -3.95);
      mesh.guns.push({ pivot, tube: this.barrel("75 mm gun", pivot, 1.5, 0.085, c.dark, gun), length: 1.5, side: 0 });
    }
    // The machine guns, where the simulation fires them from: a ball mount
    // and a water-jacketed barrel.
    for (const m of machineGunMounts[t.model]) {
      if (own) {
        const pivot = this.joint(m.name, hull, m.s, m.y, -m.f);
        this.meshEntity("machine gun", pivot, this.part(`${t.model} machine gun`, own.machineGun));
        mesh.mgs.push(pivot);
        continue;
      }
      this.cube("gun mount", m.s, m.y, -m.f, 0.3, 0.3, 0.3, c.frame, false, hull);
      const pivot = this.joint(m.name, hull, m.s, m.y, -m.f);
      this.barrel("machine gun jacket", pivot, 0.45, 0.06, c.dark);
      const muzzle = this.barrel("machine gun", pivot, 0.7, 0.025, "#1a1a17");
      muzzle.setLocalPosition(0, 0, -0.35);
      mesh.mgs.push(pivot);
    }
    return mesh;
  }

  // timeAlpha: alpha as a clock (Renderer.timeAlpha), which co-op stretches
  // over the snapshot gap while positions blend by alpha.
  draw(g: RenderScene, alpha: number, timeAlpha = alpha) {
    this.effects(g, alpha);
    const list = g.tanks?.list ?? [];
    const now = (g.tick + timeAlpha) / 30;
    const dt = this.lastTime < 0 ? 1 / 60 : Math.max(0, Math.min(0.1, now - this.lastTime));
    this.lastTime = now;
    for (const [id, mesh] of this.meshes)
      if (!list.some((t) => t.id === id)) {
        mesh.root.destroy();
        this.meshes.delete(id);
      }
    for (const t of list) {
      let mesh = this.meshes.get(t.id);
      if (!mesh) {
        this.meshes.set(t.id, (mesh = this.build(t)));
        this.drawArmsTogether(mesh);
      }
      const p = t.previous,
        lerp = (a: number, b: number) => a + (b - a) * alpha;
      const yaw = p.yaw + angleDelta(p.yaw, t.yaw) * alpha;
      const m = mesh.motion;
      this.ride(t, m, dt, lerp(p.pitch, t.pitch), lerp(p.roll, t.roll), yaw);
      // A ditched tank noses down into the gap.
      const dip = t.state === "ditched" ? 0.22 : 0;
      mesh.root.setPosition(lerp(p.x, t.x), lerp(p.y, t.y) - dip * 2.5 + m.heave, lerp(p.z, t.z));
      mesh.root.setEulerAngles(0, (-yaw * 180) / Math.PI, 0);
      mesh.hull.setLocalEulerAngles(((m.pitch - dip) * 180) / Math.PI, 0, (-m.roll * 180) / Math.PI);
      // Track loops: each side runs by the distance travelled plus its share
      // of turning, so on a pivot turn the two run opposite ways.
      const travel = t.travel - (t.speed / 30) * (1 - timeAlpha);
      for (const track of mesh.tracks) {
        const run = -(travel + m.turned * track.side * -runningGear[t.model].x);
        const phase = Math.floor(((((run % trackPitch) + trackPitch) % trackPitch) / trackPitch) * trackPhases) % trackPhases;
        if (phase !== track.phase && !mesh.wrecked) {
          track.phase = phase;
          track.e.render!.meshInstances[0].mesh = this.trackMesh(t.model, track.side, phase);
        }
      }
      // Guns follow the commander's aim within their arcs; the barrel runs
      // back when it fires and eases out again.
      for (const gun of mesh.guns) {
        const rel = angleDelta(t.yaw, t.aimYaw);
        let local =
          gun.side === 0
            ? Math.max(-0.8, Math.min(0.8, rel))
            : Math.sign(rel) === gun.side
              ? Math.max(-1.2, Math.min(1.2, rel - (gun.side * Math.PI) / 2))
              : 0;
        if (t.state === "wreck") local = 0;
        gun.pivot.setLocalEulerAngles(
          (t.aimPitch * 180) / Math.PI,
          (-(local + (gun.side ? (gun.side * Math.PI) / 2 : 0)) * 180) / Math.PI,
          0,
        );
        const firing = gun.side === 0 || Math.sign(rel) === gun.side;
        gun.tube.setLocalPosition(0, 0, -gun.length / 2 + (firing ? m.recoil * 0.45 : 0));
      }
      // The machine gun that bears follows the crosshair; the rest sit square.
      machineGunMounts[t.model].forEach((mount, i) => {
        let yawM = mount.bearing,
          pitch = 0;
        if (i === t.mg.mount && t.driver !== undefined && t.state !== "wreck") {
          const at = mountAt(t, mount),
            dx = t.aim.x - at.x,
            dz = t.aim.z - at.z;
          const rel = angleDelta(t.yaw + mount.bearing, Math.atan2(dx, -dz));
          yawM = mount.bearing + Math.max(-mount.arc, Math.min(mount.arc, rel));
          pitch = Math.max(-0.4, Math.min(0.4, Math.atan2(t.aim.y - at.y, Math.hypot(dx, dz))));
        }
        mesh.mgs[i].setLocalEulerAngles((pitch * 180) / Math.PI, (-yawM * 180) / Math.PI, 0);
      });
      if (t.state === "wreck" && !mesh.wrecked) {
        mesh.wrecked = true;
        mesh.arms?.apart();
        this.charred ??= this.charredMaterial();
        const merged = this.options?.meshMaterial();
        for (const render of mesh.root.findComponents("render") as pc.RenderComponent[])
          for (const mi of render.meshInstances) mi.material = merged && mi.material === merged ? this.charred : this.material("#2b2723");
        this.drawArmsTogether(mesh);
      }
      if (mesh.wrecked && !mesh.burst) mesh.burst = this.burstOpen(mesh);
      if (t.state !== "wreck") this.exhaustAndEarth(t, mesh, dt, yaw);
    }
  }

  // A tank carries up to six machine guns of three parts each, all plain colours.
  private drawArmsTogether(mesh: TankMesh) {
    const { batcher, graphicsDevice } = this.app,
      plates = new Set<pc.Entity>([...mesh.tracks.map((t) => t.e), mesh.hull.findByName("hull plates") as pc.Entity]);
    if (!batcher || !graphicsDevice) return;
    const arms = (mesh.hull.findComponents("render") as pc.RenderComponent[]).filter((r) => !plates.has(r.entity));
    this.options?.fold?.(arms.flatMap((r) => r.meshInstances));
    mesh.arms = drawTogether(this.app, mesh.root, arms);
  }

  // A tank knocked out long before the match (MapDefinition.derelicts):
  // built once like a live one, burnt out, guns slewed where they stopped and
  // settled into its shell hole. Nothing moves or sounds; the map's barrier
  // box is its collider.
  placeDerelict(d: NonNullable<MapDefinition["derelicts"]>[number], parent: pc.Entity) {
    const fake = {
      id: -1 - Math.round(d.x * 10 + d.z),
      name: "derelict",
      model: d.model,
      pitch: d.pitch,
      roll: d.roll,
      speed: 0,
      yaw: d.yaw,
      hp: 0,
      travel: 0,
      cannon: { firedAt: -1 },
    } as unknown as Tank;
    const mesh = this.build(fake);
    mesh.root.reparent(parent);
    const ground = this.options?.ground?.(d.x, d.z) ?? 0;
    mesh.root.setPosition(d.x, ground - d.sink, d.z);
    mesh.root.setEulerAngles(0, (-d.yaw * 180) / Math.PI, 0);
    mesh.hull.setLocalEulerAngles((d.pitch * 180) / Math.PI, 0, (-d.roll * 180) / Math.PI);
    mesh.guns.forEach((gun, i) =>
      gun.pivot.setLocalEulerAngles(-4 - i * 3, (-(gun.side ? (gun.side * Math.PI) / 2 : 0) * 180) / Math.PI + (i ? 25 : -10), 0),
    );
    this.charred ??= this.charredMaterial();
    const merged = this.options?.meshMaterial();
    for (const render of mesh.root.findComponents("render") as pc.RenderComponent[])
      for (const mi of render.meshInstances) mi.material = merged && mi.material === merged ? this.charred : this.material("#2b2723");
    if (blenderWreck(d.model, () => mesh.hull.parent && this.burstOpen(mesh))) this.burstOpen(mesh);
    return mesh.root;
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

  // The hull's spring ride about the simulated pose.
  private ride(t: Tank, m: Motion, dt: number, pitch: number, roll: number, yaw: number) {
    if (m.time < 0) {
      m.pitch = pitch;
      m.roll = roll;
      m.yaw = yaw;
      m.time = 0;
    }
    m.baseRoll = roll;
    m.time += dt;
    const r = tankRide;
    // Turning: how far the hull has swung, for the tracks.
    m.turned += angleDelta(m.yaw, yaw);
    m.yaw = yaw;
    if (dt <= 0) return;
    const accel = (t.speed - m.speed) / dt;
    m.speed = t.speed;
    // Pulling away squats the tail (nose up); stopping pitches it forward.
    m.pitchV += accel * r.squat * dt * 10;
    // The main gun firing rocks the hull back from the gun.
    if (t.cannon.firedAt !== m.firedAt) {
      m.firedAt = t.cannon.firedAt;
      if (t.cannon.firedAt > 0) {
        m.recoil = 1;
        const rel = angleDelta(t.yaw, t.aimYaw);
        if (t.model === "mark-iv") m.rollV += Math.sign(rel || 1) * r.recoil * 9;
        else m.pitchV += r.recoil * 9;
        m.heaveV -= 0.25;
      }
    }
    // A hit on the plates jolts it.
    if (t.hp < m.hp) {
      const hurt = Math.min(1, (m.hp - t.hp) / (tankRules.hp * 0.25));
      m.rollV += (Math.sin(m.time * 37 + m.seed) > 0 ? 1 : -1) * r.hitKick * 12 * (0.4 + hurt);
      m.pitchV += r.hitKick * 6 * (0.3 + hurt);
    }
    m.hp = t.hp;
    m.recoil = Math.max(0, m.recoil - dt * 2.2);
    const k = r.stiffness,
      c = r.damping;
    m.pitchV += (k * (pitch - m.pitch) - c * m.pitchV) * dt;
    m.rollV += (k * (roll - m.roll) - c * m.rollV) * dt;
    m.heaveV += (k * (0 - m.heave) - c * m.heaveV) * dt;
    m.pitch += m.pitchV * dt;
    m.roll += m.rollV * dt;
    m.heave += m.heaveV * dt;
    // Keep the spring from running away on a long frame.
    m.pitch = Math.max(pitch - 0.2, Math.min(pitch + 0.2, m.pitch));
    m.roll = Math.max(roll - 0.2, Math.min(roll + 0.2, m.roll));
    m.heave = Math.max(-0.15, Math.min(0.15, m.heave));
    // Engine shudder and the ground coming up through the tracks.
    m.effort += ((t.effort ?? 0) - m.effort) * Math.min(1, dt * 4);
    if (t.state !== "wreck") {
      const shudder = r.idleShudder + (r.loadShudder - r.idleShudder) * m.effort;
      m.heave += Math.sin(m.time * Math.PI * 2 * r.shudderHz) * shudder * 0.5;
      const moving = Math.min(1, Math.abs(t.speed) / tankRules.maxSpeed) + (t.state === "freeing" ? 1 : 0);
      m.pitch += Math.sin(t.travel * 5.3 + m.seed) * Math.sin(t.travel * 1.7) * r.rough * 0.35 * moving;
      m.roll += Math.sin(t.travel * 4.1 + m.seed * 2) * r.rough * 0.3 * moving;
    }
  }

  // Exhaust from the stack, earth off the tracks and ruts behind them.
  private exhaustAndEarth(t: Tank, mesh: TankMesh, dt: number, yaw: number) {
    const fx = this.options?.fx?.();
    if (!fx || dt <= 0) return;
    const m = mesh.motion,
      xf = mesh.hull.getWorldTransform(),
      v = new pc.Vec3();
    const world = (x: number, y: number, z: number) => {
      xf.transformPoint(new pc.Vec3(x, y, z), v);
      return { x: v.x, y: v.y, z: v.z };
    };
    const fw = { x: Math.sin(yaw), z: -Math.cos(yaw) };
    const vel = { x: fw.x * t.speed, y: 0, z: fw.z * t.speed };
    const load = Math.max(m.effort, t.state === "freeing" ? 1 : 0);
    // Exhaust: puffs at the engine's beat, faster and darker under load,
    // and a black cough as the throttle opens.
    const cough = (t.effort ?? 0) - m.effort > 0.35;
    m.exhaust += dt * (3 + load * 9);
    for (const at of exhaustAt[t.model]) {
      if (cough) fx.exhaust(world(...at), vel, 1, m.seed + m.time * 13, true);
      if (m.exhaust >= 1) fx.exhaust(world(...at), vel, load, m.seed + m.time * 31 + at[0]);
    }
    if (m.exhaust >= 1) m.exhaust = 0;
    if (cough) m.effort = t.effort ?? 0;
    // Earth thrown off the tracks and ruts pressed into the ground.
    const speed = Math.abs(t.speed) + (t.state === "freeing" ? 1 : 0);
    if (speed < 0.05) return;
    const gear = runningGear[t.model],
      rear = t.speed >= 0 ? Math.max(...gear.loop.map((p) => p[0])) : Math.min(...gear.loop.map((p) => p[0]));
    const back = { x: -fw.x * Math.sign(t.speed || 1), y: 0, z: -fw.z * Math.sign(t.speed || 1) };
    const wet = !!this.options?.wet?.();
    m.dust += dt * speed * (wet ? 7 : 4);
    while (m.dust >= 1) {
      m.dust--;
      for (const side of [-1, 1])
        fx.trackDust(
          world(side * gear.x, 0.05, rear - Math.sign(t.speed || 1) * 0.2),
          back,
          Math.min(1, speed / tankRules.maxSpeed),
          m.seed + m.time * 17 + side,
          wet,
        );
    }
    const ground = this.options?.ground;
    if (!ground) return;
    const travel = t.travel;
    for (const [i, side] of [
      [0, -1],
      [1, 1],
    ] as const) {
      if (Math.abs(travel - m.ruts[i]) < 0.42) continue;
      m.ruts[i] = travel;
      const at = world(side * gear.x, 0, 0),
        floor = ground(at.x, at.z);
      if (Math.abs(floor - at.y) > 0.35) continue;
      fx.rut({ x: at.x, y: floor, z: at.z }, fw, gear.width * 1.25, 0.62, m.seed + travel * 7 + side, wet, {
        pitch: t.pitch,
        roll: t.roll,
      });
    }
  }
}
