// Each side's field battery behind its spawn, laying and firing for every
// shell the simulation is about to drop (src/artillery-battery.ts), and those
// shells' flight up out of the guns and down to where the simulation's own
// falling shell takes over. Presentation only.
//
// A gun is two meshes shared by all eight guns (carriage and barrel), so the
// batteries cost 16 draw calls; shells in flight are streaks in the pooled
// battle effects, drawn as the simulation's own falling shells are.
import type { Work } from "./engine/sliced-work";
import type { RenderScene } from "./render/scene";
import * as pc from "playcanvas";
import { drawTogether } from "./engine/render/drawn-together";
import {
  type BatteryGun,
  BatteryPlan,
  batteryGuns,
  batteryRules,
  isShotShell,
  shotPosition,
  shotVelocity,
  type BatteryShot,
} from "./artillery-battery";
import { shellStreak } from "./shell-streak";
import { wakeId } from "./round-wakes";
import { factionFor } from "./loadouts";
import { terrainCeilings } from "./terrain-ray-bounds";
import { turretReach } from "./fleet";
import type { MapDefinition } from "./map";
import type { V3 } from "./engine/vec";
import type { WeaponFx } from "./weapon-fx";
import { fieldGunMuzzle } from "./muzzle-blast";
import type { BattleFx } from "./battle-fx";
import { emptyBoxMesh } from "./backdrop";
import { type BeyondModels, layBeyond } from "./beyond-models";

// Two missions of eight, two gas strikes of four and a stray, with room over.
const shellPool = 28;
// For how long after leaving the muzzle a shell trails propellant smoke.
const wakeSeconds = 0.4;

type Geometry = { positions: number[]; normals: number[]; colors: number[]; indices: number[] };
const linear = (hex: string, shade = 1) => {
  const c = new pc.Color().fromString(hex);
  return [c.r * shade, c.g * shade, c.b * shade, 1];
};
// An axis-aligned box, optionally pitched about X by `tilt` radians around its centre.
function box(geo: Geometry, cx: number, cy: number, cz: number, w: number, h: number, d: number, hex: string, tilt = 0) {
  const c = Math.cos(tilt),
    s = Math.sin(tilt);
  const rot = (x: number, y: number, z: number) => [x, y * c - z * s, y * s + z * c];
  const faces: [number[], number[][]][] = [
    [
      [1, 0, 0],
      [
        [1, -1, 1],
        [1, -1, -1],
        [1, 1, -1],
        [1, 1, 1],
      ],
    ],
    [
      [-1, 0, 0],
      [
        [-1, -1, -1],
        [-1, -1, 1],
        [-1, 1, 1],
        [-1, 1, -1],
      ],
    ],
    [
      [0, 1, 0],
      [
        [-1, 1, 1],
        [1, 1, 1],
        [1, 1, -1],
        [-1, 1, -1],
      ],
    ],
    [
      [0, -1, 0],
      [
        [-1, -1, -1],
        [1, -1, -1],
        [1, -1, 1],
        [-1, -1, 1],
      ],
    ],
    [
      [0, 0, 1],
      [
        [-1, -1, 1],
        [1, -1, 1],
        [1, 1, 1],
        [-1, 1, 1],
      ],
    ],
    [
      [0, 0, -1],
      [
        [1, -1, -1],
        [-1, -1, -1],
        [-1, 1, -1],
        [1, 1, -1],
      ],
    ],
  ];
  for (const [n, corners] of faces) {
    const base = geo.positions.length / 3,
      rn = rot(n[0], n[1], n[2]);
    // Lighter on top, darker underneath, so the shapes read at a distance.
    const col = linear(hex, n[1] > 0 ? 1.15 : n[1] < 0 ? 0.6 : 0.9);
    for (const k of corners) {
      const p = rot((k[0] * w) / 2, (k[1] * h) / 2, (k[2] * d) / 2);
      geo.positions.push(cx + p[0], cy + p[1], cz + p[2]);
      geo.normals.push(...rn);
      geo.colors.push(...col);
    }
    geo.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}
// A cylinder along `axis` ("x" across the gun or "z" along it).
function cylinder(
  geo: Geometry,
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  length: number,
  axis: "x" | "z",
  hex: string,
  sides = 10,
) {
  const base = geo.positions.length / 3,
    col = linear(hex);
  const at = (a: number, along: number): [number, number, number] =>
    axis === "x"
      ? [cx + along, cy + Math.cos(a) * radius, cz + Math.sin(a) * radius]
      : [cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, cz + along];
  for (let i = 0; i <= sides; i++) {
    const a = (i / sides) * Math.PI * 2,
      n = axis === "x" ? [0, Math.cos(a), Math.sin(a)] : [Math.cos(a), Math.sin(a), 0];
    const shade = 0.75 + 0.35 * Math.max(0, n[1]);
    for (const along of [-length / 2, length / 2]) {
      geo.positions.push(...at(a, along));
      geo.normals.push(...n);
      geo.colors.push(col[0] * shade, col[1] * shade, col[2] * shade, 1);
    }
  }
  for (let i = 0; i < sides; i++) {
    const a = base + i * 2;
    geo.indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  // End caps.
  for (const end of [0, 1]) {
    const centre = geo.positions.length / 3,
      along = end ? length / 2 : -length / 2;
    const n = axis === "x" ? [end ? 1 : -1, 0, 0] : [0, 0, end ? 1 : -1];
    geo.positions.push(...(axis === "x" ? [cx + along, cy, cz] : [cx, cy, cz + along]));
    geo.normals.push(...n);
    geo.colors.push(...linear(hex, 0.8));
    for (let i = 0; i <= sides; i++) {
      geo.positions.push(...at((i / sides) * Math.PI * 2, along));
      geo.normals.push(...n);
      geo.colors.push(...linear(hex, 0.8));
    }
    for (let i = 0; i < sides; i++) geo.indices.push(centre, centre + 1 + i, centre + 2 + i, centre, centre + 2 + i, centre + 1 + i);
  }
}

const paint: Record<string, { body: string; dark: string; wood: string }> = {
  british: { body: "#565a3e", dark: "#2b2b24", wood: "#5e4a33" },
  german: { body: "#5a6152", dark: "#2a2c27", wood: "#584631" },
  french: { body: "#66706c", dark: "#2b2e2d", wood: "#5c4832" },
};

// Local space: -Z toward the enemy, the trunnion at (0, trunnion, 0).
function carriageGeometry(hex: { body: string; dark: string; wood: string }): Geometry {
  const geo: Geometry = { positions: [], normals: [], colors: [], indices: [] };
  const wheel = 0.66,
    track = 0.78;
  for (const side of [-1, 1]) {
    // Wooden spoked wheel: an iron tyre ring, spokes and a hub.
    cylinder(geo, side * track, wheel, 0.2, wheel, 0.09, "x", hex.dark, 14);
    cylinder(geo, side * (track + 0.002), wheel, 0.2, wheel - 0.07, 0.1, "x", hex.wood, 14);
    cylinder(geo, side * track, wheel, 0.2, 0.13, 0.22, "x", hex.dark, 8);
  }
  cylinder(geo, 0, wheel, 0.2, 0.06, track * 2, "x", hex.dark, 6);
  // The box trail running back to the spade on the ground.
  const trail = 3.1,
    drop = wheel - 0.12;
  box(geo, 0, wheel - drop / 2 + 0.05, 0.2 + trail / 2, 0.34, 0.22, trail + 0.1, hex.body, -Math.atan2(drop, trail));
  box(geo, 0, 0.12, 0.2 + trail, 0.55, 0.3, 0.12, hex.dark);
  // The cradle saddle and the shield, faced a little back.
  box(geo, 0, batteryRules.trunnion - 0.28, 0, 0.5, 0.3, 0.6, hex.body);
  box(geo, 0, 1.25, -0.2, 1.9, 1.25, 0.05, hex.body, 0.12);
  box(geo, 0, 0.62, -0.18, 1.2, 0.4, 0.05, hex.body, 0.12);
  // Ammunition limber boxes stacked beside the gun.
  box(geo, -1.6, 0.2, 1.4, 0.7, 0.4, 0.5, hex.wood);
  box(geo, -1.6, 0.55, 1.4, 0.6, 0.3, 0.45, hex.wood);
  box(geo, 1.55, 0.2, 1.9, 0.7, 0.4, 0.5, hex.wood);
  // A low sandbag wall round the front of the pit.
  for (let i = 0; i < 7; i++) {
    const a = -1.1 + (i / 6) * 2.2,
      r = 2.6;
    box(geo, Math.sin(a) * r, 0.22, -Math.cos(a) * r + 0.4, 0.8, 0.44, 0.45, "#6b6047");
  }
  return geo;
}
// The barrel about the trunnion: cradle, recuperator, breech and tube.
function barrelGeometry(hex: { body: string; dark: string }): Geometry {
  const geo: Geometry = { positions: [], normals: [], colors: [], indices: [] };
  const length = batteryRules.barrel;
  box(geo, 0, -0.12, -0.2, 0.26, 0.2, 1.9, hex.body);
  // A howitzer's short, wide tube, laid high.
  cylinder(geo, 0, 0, -length / 2 + 0.35, 0.11, length + 0.7, "z", hex.dark, 12);
  cylinder(geo, 0, 0, -length + 0.08, 0.135, 0.18, "z", hex.dark, 12);
  box(geo, 0, 0, 0.5, 0.3, 0.3, 0.42, hex.dark);
  return geo;
}

function upload(device: pc.GraphicsDevice, geo: Geometry) {
  const mesh = new pc.Mesh(device);
  mesh.setPositions(geo.positions);
  mesh.setNormals(geo.normals);
  mesh.setColors(geo.colors);
  mesh.setIndices(geo.indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  return mesh;
}

interface GunView {
  root: pc.Entity;
  pivot: pc.Entity;
  barrel: pc.Entity;
  yaw: number;
  pitch: number;
  firedAt: number;
}

export class BatteryView {
  private plan = new BatteryPlan();
  private guns: GunView[] = [];
  private fired = new Set<string>();
  // The guns drawn: the same for every match on a map, so a new match keeps them.
  private layout?: BatteryGun[];
  private root?: pc.Entity;
  private meshes: pc.Mesh[] = [];
  private material?: pc.StandardMaterial;
  private position: V3 = { x: 0, y: 0, z: 0 };
  private velocity: V3 = { x: 0, y: 0, z: 0 };
  stats = { shots: 0, inFlight: 0 };
  constructor(
    private app: pc.AppBase,
    private fx: () => WeaponFx,
    private battle?: () => BattleFx,
    /** A warship's turret and its guns, where the map has a fleet. */
    private turrets?: () => Pick<typeof import("./fleet-mesh"), "turretMesh" | "turretGuns">,
    /** The howitzer made in Blender, where it has come. */
    private models: BeyondModels = () => undefined,
  ) {}

  /** One of the howitzer's pieces in an army's paint; undefined without the model. */
  private piece(name: "carriage" | "barrel" | "pit", hex: { body: string; dark: string; wood: string }) {
    if (!this.models("far_guns")) return undefined;
    const mesh = emptyBoxMesh();
    layBeyond(mesh, this.models, {
      file: "far_guns",
      name,
      x: 0,
      y: 0,
      z: 0,
      paint: { paint: hex.body, metal: hex.dark, wood: hex.wood, earth: "#6b6047", cloth: "#84795d", trim: "#8f866f" },
    });
    return upload(this.app.graphicsDevice, mesh);
  }

  private build(map: MapDefinition) {
    this.destroy();
    this.layout = batteryGuns(map);
    this.root = new pc.Entity("field batteries");
    this.app.root.addChild(this.root);
    const material = (this.material = new pc.StandardMaterial());
    material.diffuse = new pc.Color(1, 1, 1);
    material.diffuseVertexColor = true;
    material.gloss = 0.25;
    material.cull = pc.CULLFACE_NONE;
    material.update();
    const models = new Map<string, [pc.Mesh, pc.Mesh]>(),
      pit = this.piece("pit", paint.british);
    if (pit) this.meshes.push(pit);
    for (const gun of batteryGuns(map)) {
      const naval = !!this.turrets && map.navalGunfire?.team === gun.team,
        faction = naval ? "turret" : factionFor(map, gun.team);
      let pair = models.get(faction);
      if (!pair) {
        const hex = paint[faction] ?? paint.british,
          device = this.app.graphicsDevice;
        pair = naval
          ? [
              upload(device, this.turrets!().turretMesh(batteryRules.trunnion)),
              upload(device, this.turrets!().turretGuns(turretReach + batteryRules.navalBarrel)),
            ]
          : [
              this.piece("carriage", hex) ?? upload(device, carriageGeometry(hex)),
              this.piece("barrel", hex) ?? upload(device, barrelGeometry(hex)),
            ];
        this.meshes.push(...pair);
        models.set(faction, pair);
      }
      const root = new pc.Entity(`${gun.team} field gun ${gun.index + 1}`);
      // A turret turns about the middle of its ship.
      root.setPosition(gun.x - (naval ? turretReach : 0), gun.y, gun.z);
      const instance = (mesh: pc.Mesh, entity: pc.Entity) => {
        if (gun.hidden && !naval) return;
        const mi = new pc.MeshInstance(mesh, material, entity);
        entity.addComponent("render", { meshInstances: [mi], castShadows: !naval, receiveShadows: !naval });
      };
      instance(pair[0], root);
      if (pit && !gun.hidden && !naval) {
        // The gun turns in it.
        const round = new pc.Entity(`${gun.team} gun pit ${gun.index + 1}`);
        round.setPosition(gun.x, gun.y, gun.z);
        round.setEulerAngles(0, (-gun.yaw * 180) / Math.PI, 0);
        instance(pit, round);
        this.root.addChild(round);
      }
      const pivot = new pc.Entity("gun cradle");
      pivot.setLocalPosition(0, batteryRules.trunnion, 0);
      root.addChild(pivot);
      const barrel = new pc.Entity("gun barrel");
      pivot.addChild(barrel);
      instance(pair[1], barrel);
      this.root.addChild(root);
      this.guns.push({ root, pivot, barrel, yaw: -gun.yaw, pitch: naval ? 0.08 : 0.3, firedAt: -Infinity });
    }
    // The guns of a side stand together, so they are culled together too.
    if (!this.app.batcher || !this.app.graphicsDevice) return;
    for (const team of ["blue", "red"]) {
      const guns = this.guns
        .filter((g) => g.root.name.startsWith(team))
        .flatMap((g) => g.root.findComponents("render") as pc.RenderComponent[]);
      if (guns.length) drawTogether(this.app, this.root, guns);
    }
  }

  /** What the first frame would make, a piece at a time. */
  *ready(g: RenderScene): Work {
    if (!g.artillery.enabled || g.map.sky || this.layout === batteryGuns(g.map)) return;
    yield "field guns";
    this.build(g.map);
    yield "field guns";
    // The first shell's path is checked against a table of the ground's heights: 28 ms to make on the T4.
    terrainCeilings(g.map);
    yield "field guns";
    g.drawRules.batteryShots(this.plan);
  }

  reset() {
    this.fired.clear();
    for (const gun of this.guns) gun.firedAt = -Infinity;
  }

  draw(g: RenderScene, alpha: number, dt: number, eye?: V3) {
    if (!g.artillery.enabled || g.map.sky) {
      if (this.root) this.root.enabled = false;
      return;
    }
    if (this.layout !== batteryGuns(g.map)) this.build(g.map);
    this.root!.enabled = true;
    const shots = g.drawRules.batteryShots(this.plan),
      tick = g.tick - 1 + alpha;
    // Each gun lays on its next shell, or holds on the last one it fired.
    const next: (BatteryShot | undefined)[] = [];
    for (const shot of shots) {
      const current = next[shot.gun];
      if (shot.fireTick >= tick - batteryRules.recoilTicks && (!current || shot.fireTick < current.fireTick)) next[shot.gun] = shot;
      if (tick >= shot.fireTick && !this.fired.has(shot.key)) {
        this.fired.add(shot.key);
        // A shot whose fire time passed long ago (a skipped stretch) doesn't flash now.
        if (tick - shot.fireTick < 3) this.fire(shot);
      }
    }
    if (this.fired.size > 64) for (const key of this.fired) if (!shots.some((s) => s.key === key)) this.fired.delete(key);
    const ease = 1 - Math.exp(-dt * 6);
    this.guns.forEach((gun, i) => {
      const shot = next[i];
      let { yaw, pitch } = gun;
      if (shot) {
        yaw = Math.atan2(-shot.v0.x, -shot.v0.z);
        pitch = Math.atan2(shot.v0.y, Math.hypot(shot.v0.x, shot.v0.z));
      }
      // Lay fast; be on the line by the moment the gun fires.
      const k = shot && shot.fireTick - tick < 4 ? 1 : ease;
      let turn = yaw - gun.yaw;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      gun.yaw += turn * k;
      gun.pitch += (pitch - gun.pitch) * k;
      gun.root.setEulerAngles(0, (gun.yaw * 180) / Math.PI, 0);
      gun.pivot.setLocalEulerAngles((gun.pitch * 180) / Math.PI, 0, 0);
      // The barrel runs back on firing and the recuperator returns it.
      const since = tick - gun.firedAt;
      const recoil =
        since < 0
          ? 0
          : since < 2
            ? (since / 2) * 0.7
            : since < batteryRules.recoilTicks
              ? 0.7 * (1 - (since - 2) / (batteryRules.recoilTicks - 2)) ** 2
              : 0;
      gun.barrel.setLocalPosition(0, 0, recoil);
    });
    let used = 0;
    const core = this.battle?.().core;
    for (const shot of shots) {
      if (tick < shot.fireTick || tick >= shot.endTick || used >= shellPool) continue;
      // Past the hand-off a warship's shell is drawn only while the match's
      // shell is still falling: one that burst early on a crest is gone.
      if (shot.toBurst && g.tick > shot.handoffTick && !g.artillery.shells.some((s) => isShotShell(shot, s, g.tick))) continue;
      used++;
      const seconds = (tick - shot.fireTick) / 30;
      const p = shotPosition(shot, seconds, this.position),
        v = shotVelocity(shot, seconds, this.velocity);
      if (!core) continue;
      core.streaks.push(shellStreak(p, v, eye, wakeId.battery(shot.fireTick * 64 + shot.gun)));
      // Propellant smoke dragged out of the bore, left hanging on the climb.
      if (seconds < wakeSeconds) core.shellWake(p, Math.floor(tick * 3.7) + shot.gun * 131, 1 - seconds / wakeSeconds);
    }
    this.stats.inFlight = used;
  }

  // Whether the battery draws this simulation shell itself (a warship's flat
  // shot flies on to the burst), so the shell's own steep drop is not drawn.
  owns(g: RenderScene, shell: Parameters<typeof isShotShell>[1]) {
    if (!g.artillery.enabled || g.map.sky || this.layout !== batteryGuns(g.map)) return false;
    return this.plan.shots.some((shot) => shot.toBurst && isShotShell(shot, shell, g.tick));
  }

  private fire(shot: BatteryShot) {
    const gun = this.guns[shot.gun];
    gun.firedAt = shot.fireTick;
    this.stats.shots++;
    const speed = Math.hypot(shot.v0.x, shot.v0.y, shot.v0.z),
      flat = Math.hypot(shot.v0.x, shot.v0.z) || 1;
    const dir = { x: shot.v0.x / speed, y: shot.v0.y / speed, z: shot.v0.z / speed };
    this.fx().shot({
      at: shot.muzzle,
      dir,
      right: { x: -shot.v0.z / flat, y: 0, z: shot.v0.x / flat },
      weaponId: fieldGunMuzzle,
      mounted: true,
      heat: 0,
      seed: shot.fireTick * 7.31 + shot.gun,
      near: false,
    });
    // A warship's turret gun is far heavier than a field howitzer: a bigger flash and cloud.
    this.battle?.().core.gunBlast(shot.muzzle, dir, shot.fireTick * 7.31 + shot.gun, shot.toBurst ? 1.8 : 1);
  }

  destroy() {
    this.root?.destroy();
    this.root = undefined;
    for (const mesh of this.meshes) mesh.destroy();
    this.meshes = [];
    this.material?.destroy();
    this.material = undefined;
    this.guns = [];
    this.fired.clear();
    this.layout = undefined;
  }
}
