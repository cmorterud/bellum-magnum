// What the jobs of Burn the Airship do to her (src/missions/airship-jobs.ts):
// the engine car hanging by a strut and going, her bombs running out along
// their rail and away through the doors, her leaning and leaping, the wheel
// tied over, and the next airship swinging round in the windows until the two
// meet. Built with the ship, so nothing is made as it happens.
import * as pc from "playcanvas";
import { bombScale, single } from "../airship-models";
import { wreckHalf } from "../airship-wreck";
import type { V3 } from "../engine/vec";
import { carOf, looseCars } from "../missions/airship-jobs";
import { wheelOf } from "../missions/airship-wheel";
import { breaksAt } from "../missions/airship-fire";
import type { MissionState } from "../missions/types";
import type { Renderer } from "../rendering";
import { controlCar, undersideLevel } from "../zeppelin-underside";
import { bomb, bombPlaces, type ColouredMesh } from "../zeppelin-interior";
import { hullRadius, zeppelinHull } from "../zeppelin-map";
import type { ZeppelinRaidView } from "../zeppelin-raid-view";
import { airshipParts } from "./airship-fittings";
import { heave } from "./airship-crash";
import type { RenderScene } from "./scene";

const smooth = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** The strut each car hangs by as it goes, at its forward inner corner. */
const hinges: V3[] = looseCars.map((c) => ({ x: c.x1, y: 2.6, z: c.z1 }));

export const jobLook = {
  // Seconds the car hangs before it falls, and until it is out of sight.
  hangs: 0.9,
  falls: 9,
  // Seconds between one bomb and the next, and for one to run along to the doors.
  apart: 0.3,
  runs: 0.55,
  // Degrees she swings over when the car goes, and stays over; how far she leaps without her bombs, metres, and nose up.
  swing: 11,
  stays: 3,
  leap: 46,
  rears: 6,
  // How far she sinks with a valve open, metres.
  sinks: 30,
};

/** How she leans and how far she has risen, `t` seconds after the car went, `u` after the last bombs and `v` after a gas valve was opened. */
export function trim(t: number | undefined, u: number | undefined, v?: number) {
  const lean = t === undefined || t < 0 ? 0 : jobLook.stays * smooth(t / 3) + jobLook.swing * Math.exp(-t / 2.2) * Math.sin(t * 1.7);
  return {
    roll: -lean * (u === undefined ? 1 : 1 - smooth(u / 8) * 0.6),
    pitch: u === undefined || u < 0 ? 0 : -jobLook.rears * Math.sin(Math.PI * smooth(u / 7)),
    lift: (u === undefined || u < 0 ? 0 : jobLook.leap * smooth(u / 7)) - (v === undefined ? 0 : jobLook.sinks * smooth(v / 12)),
  };
}

/** Where a bomb is `t` seconds after its lever was pulled; gone when it has fallen out of sight. */
export function bombAt(i: number, t: number): V3 | undefined {
  const from = bombPlaces[i],
    // The one nearest the doors goes first.
    s = t - (bombPlaces.length - 1 - i) * jobLook.apart;
  if (s <= 0) return from;
  const run = Math.min(1, s / jobLook.runs),
    fall = Math.max(0, s - jobLook.runs);
  if (fall > 6) return undefined;
  return {
    x: mix(from.x, -0.7, smooth(run)) - 2 * fall ** 2,
    y: from.y - 0.35 * Math.sin((Math.PI / 2) * run) - 4.9 * fall ** 2,
    z: mix(from.z, -2.55, smooth(run)),
  };
}

const start = { x: 300, y: 44, z: -120 };
export interface Meeting extends V3 {
  /** Turned about y, and nose down, degrees. */
  yaw: number;
  pitch: number;
}
/** Where the next airship is, as the wheel has brought ours round `ram` of the way; `hit` seconds since they met, `broke` since ours broke. */
export function meeting(ram: number, hit = 0, broke = 0): Meeting {
  const k = 1 - (1 - Math.min(1, ram)) ** 1.25,
    turn = smooth(ram * 1.15);
  // Bow to bow, hers a little under ours, where the control car sees her come.
  const at = {
    x: mix(start.x + 340 * Math.sin(Math.PI * Math.min(1, ram)) * (1 - ram), 146, k),
    y: mix(start.y, -7, smooth(ram * 1.3)) + 8 * smooth((ram - 0.88) / 0.12),
    z: mix(start.z, -29, k),
  };
  const back = 1 - Math.exp(-hit / 2.5),
    fallen = broke > 0 ? zeppelinHull.axis - wreckHalf(1, broke, -1).y : 0;
  return {
    x: at.x + 7 * back + 0.5 * hit,
    y: at.y - 0.02 * hit ** 2 - fallen * 0.85,
    z: at.z - 1.1 * hit,
    yaw: mix(0, 205, turn) + 9 * back + 0.5 * hit,
    pitch: Math.min(32, hit * 0.55 + Math.max(0, broke) * 2.2),
  };
}

interface LooseCarView {
  pivot: pc.Entity;
  shell: pc.Entity;
  /** Its engine's smoke, taken off the ship when the car goes. */
  exhaust?: V3;
}
interface JobsView {
  cars: LooseCarView[];
  bombs: { i: number; bow: boolean; entity: pc.Entity }[];
  ropes: pc.Entity;
  char: pc.StandardMaterial;
  ram: number;
  /** The last second of her burning in which something went up in her. */
  beat: number;
}
const views = new WeakMap<Renderer, JobsView>();

/** The parents for the parts of the cars that can go, set so that each turns about its last strut. */
export const hangCars = (self: Renderer): pc.Entity[] =>
  hinges.map((h) => self.joint("engine car", self.joint("loose engine car", self.mapRoot, h.x, h.y, h.z), -h.x, -h.y, -h.z));

/** What a job brings into sight later on, for the shader warm-up. */
export const jobsHidden = (self: Renderer) => {
  const view = views.get(self);
  return view ? [...view.cars.map((c) => c.shell), view.ropes] : [];
};

/** Called as she is built for the mission, with the parents hangCars gave. */
export function readyJobs(self: Renderer, hung: pc.Entity[]) {
  const device = self.app.graphicsDevice;
  if (!device) return;
  const batched = self.batchGroup;
  self.batchGroup = -1;
  // Its floor, sides and roof are cover until it goes; these are the same again, to fall.
  const cars = hung.map((car, i): LooseCarView => {
    const shell = self.joint("falling car", car);
    for (const b of self.map.boxes)
      if (looseCars[i].parts.test(b.id ?? ""))
        self.zeppelinSurface(self.cube("falling car", b.x, (b.baseY ?? 0) + b.h / 2, b.z, b.w, b.h, b.d, "#454a47", false, shell), b);
    shell.enabled = false;
    return { pivot: car.parent as pc.Entity, shell };
  });
  const ropes = self.joint("wheel ropes", self.mapRoot, controlCar.x1 - 0.75, undersideLevel + 1.05, 0);
  // From the rim down to the rails each side, sagging, with a few turns about the spoke.
  const slack = (s: number, k: number): V3 => ({
    x: -0.55 * k,
    y: -0.1 - 0.75 * k - 0.16 * Math.sin(Math.PI * k),
    z: s * (0.42 + 1.1 * k),
  });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const a = slack(s, i / 6),
        b = slack(s, (i + 1) / 6),
        long = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z),
        rope = self.cube(
          "wheel rope",
          (a.x + b.x) / 2,
          (a.y + b.y) / 2,
          (a.z + b.z) / 2,
          0.022,
          0.022,
          long + 0.01,
          "#8f7a52",
          false,
          ropes,
        );
      rope.setLocalEulerAngles((-Math.asin((b.y - a.y) / long) * 180) / Math.PI, (Math.atan2(b.x - a.x, b.z - a.z) * 180) / Math.PI, 0);
    }
    for (let i = 0; i < 3; i++) self.cube("wheel rope", 0, -0.1, s * (0.37 + i * 0.03), 0.075, 0.075, 0.022, "#8f7a52", false, ropes);
  }
  ropes.enabled = false;
  self.batchGroup = batched;
  const bombs = bombPlaces.flatMap((at, i) => {
    const m: ColouredMesh = { positions: [], normals: [], colors: [], indices: [] },
      parts = airshipParts();
    if (parts) Object.assign(m, single(parts, "bomb", { scale: bombScale(at) }).fine);
    else bomb(m, { ...at, x: 0, y: 0, z: 0 });
    const mesh = new pc.Mesh(device);
    mesh.setPositions(m.positions);
    mesh.setNormals(m.normals);
    mesh.setColors(m.colors);
    mesh.setIndices(m.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    return [false, true].map((bow) => {
      const entity = self.joint("airship bomb", self.mapRoot, at.x, at.y, at.z);
      if (bow) entity.setLocalEulerAngles(0, 180, 0);
      entity.addComponent("render", {
        meshInstances: [new pc.MeshInstance(mesh, self.paintedMaterial(), entity)],
        castShadows: false,
        receiveShadows: true,
      });
      return { i, bow, entity };
    });
  });
  const char = new pc.StandardMaterial();
  char.diffuseVertexColor = true;
  char.gloss = 0.2;
  char.cull = pc.CULLFACE_NONE;
  char.emissive = new pc.Color(0, 0, 0);
  char.update();
  views.set(self, { cars, bombs, ropes, char, ram: 0, beat: -1 });
}

const since = (at: number | undefined, tick: number) => (at === undefined ? undefined : (tick - at) / 30);
/** How the world is turned about her for what has been done to her, degrees, and how far she is above it. */
export function jobTrim(m: MissionState | undefined, tick: number) {
  if (!m) return { roll: 0, pitch: 0, lift: 0 };
  const lies = trim(since(m.tally.lurch, tick), since(m.tally.leap, tick), since(m.tally.gas, tick));
  return { ...lies, roll: lies.roll + heave(since(m.tally.torn, tick)) };
}
/** How far she has come round to the next airship, 0 to 1, as the screen has it. */
export const ramOf = (self: Renderer) => views.get(self)?.ram ?? 0;

export function drawJobs(self: Renderer, g: RenderScene, tick: number, dt: number, raid: ZeppelinRaidView) {
  const view = views.get(self);
  if (!view) return;
  const m = g.mission,
    core = self.battle().core;
  for (const [i, c] of view.cars.entries())
    carFalls(self, c, i, m && carOf(m) === looseCars[i] ? since(m.tally.lurch, tick) : undefined, dt);
  for (const b of view.bombs) {
    const t = since(b.bow ? m?.tally.racks2 : m?.tally.racks1, tick),
      at = t === undefined ? bombPlaces[b.i] : bombAt(b.i, t);
    b.entity.enabled = !!at;
    if (!at) continue;
    const s = b.bow ? -1 : 1;
    b.entity.setLocalPosition(at.x * s, at.y, at.z * s);
    const nose = Math.max(-80, Math.min(0, at.y * 1.2));
    b.entity.setLocalEulerAngles(0, b.bow ? 180 : 0, nose);
  }
  const wheel = m && wheelOf(m);
  view.ropes.enabled = !!wheel?.done;
  const ram = m?.tally.ram ?? 0;
  view.ram += (ram - view.ram) * (1 - Math.exp(-5 * dt));
  if (Math.abs(ram - view.ram) > 0.2) view.ram = ram;
  if (!ram) return;
  // The world is turned about ours as she steers, so the other is placed in ours, not in the sky.
  const hit = since(m!.tally.hit, tick) ?? 0,
    broke = m!.result ? (tick - m!.since) / 30 - breaksAt : 0,
    at = meeting(view.ram, hit, broke),
    ship = raid.ship("L 50");
  if (!ship) return;
  ship.setPosition(at.x, at.y, at.z);
  ship.setEulerAngles(0, at.yaw, -at.pitch);
  if (!hit) {
    raid.paint("L 50", raid.painted);
    view.beat = -1;
    return;
  }
  // Hers takes at the bow, where ours struck her, and runs aft.
  const lit = Math.min(1, hit / 16),
    burnt = smooth((hit - 6) / 30),
    flicker = 0.75 + 0.25 * Math.sin(tick * 0.71) * Math.sin(tick * 0.23),
    glow = Math.min(1, lit * 1.4) * (1 - burnt * 0.5) * flicker;
  view.char.emissive.set(0.4 * glow, 0.1 * glow, 0.015 * glow);
  view.char.diffuse.set(1 - lit * 0.45 - burnt * 0.42, 1 - lit * 0.5 - burnt * 0.4, 1 - lit * 0.55 - burnt * 0.36);
  view.char.update();
  raid.paint("L 50", view.char);
  const point = new pc.Vec3();
  for (let i = 0; i < 9; i++) {
    const heat = Math.min(1, Math.max(0, (lit * 1.3 - i / 8) * 4));
    if (!heat) continue;
    const x = zeppelinHull.half * (0.94 - (i / 8) * 1.8);
    ship.getWorldTransform().transformPoint(point.set(x, zeppelinHull.axis + hullRadius(x) * 0.55, Math.sin(i * 2.3) * 2), point);
    core.skyFire(4740 + i, { x: point.x, y: point.y, z: point.z }, heat * (1 - burnt * 0.5), dt, 0.45);
  }
  const beat = Math.floor(hit / 2.3);
  if (beat !== view.beat && hit < 26) {
    const x = zeppelinHull.half * (0.9 - Math.min(1.6, beat * 0.16));
    ship.getWorldTransform().transformPoint(point.set(x, zeppelinHull.axis, 0), point);
    core.skyBurst({ x: point.x, y: point.y, z: point.z }, 140 + beat);
  }
  view.beat = beat;
}

function carFalls(self: Renderer, view: LooseCarView, which: number, t: number | undefined, dt: number) {
  const { pivot: car, shell } = view,
    looseCar = looseCars[which],
    hinge = hinges[which],
    gone = t !== undefined && t >= 0;
  shell.enabled = gone;
  // No smoke from an engine that is not there.
  if (gone && !view.exhaust) {
    const i = self.zeppelinExhausts.findIndex((q) => q.x < looseCar.x1 && q.x > looseCar.x0 - 1 && q.z < looseCar.z1);
    if (i >= 0) [view.exhaust] = self.zeppelinExhausts.splice(i, 1);
  } else if (!gone && view.exhaust) {
    self.zeppelinExhausts.push(view.exhaust);
    view.exhaust = undefined;
  }
  car.enabled = !gone || t < jobLook.falls;
  if (!gone) {
    car.setLocalPosition(hinge.x, hinge.y, hinge.z);
    car.setLocalEulerAngles(0, 0, 0);
    return;
  }
  // The after end drops first, and it swings by the one strut that holds; then that goes too.
  const hang = Math.min(1, t / jobLook.hangs),
    fall = Math.max(0, t - jobLook.hangs);
  car.setLocalPosition(hinge.x - 5 * fall ** 1.6, hinge.y - 4.6 * fall ** 2, hinge.z - 1.8 * fall);
  car.setLocalEulerAngles(-14 * hang - 55 * fall, 8 * fall, 48 * hang ** 2 + 70 * fall);
  if (t < 6) {
    const at = car.getPosition();
    self.battle().core.skyFire(4730, { x: at.x - 2, y: at.y - 1.5, z: at.z - 1.5 }, 0.55, dt, 0.16);
  }
}
