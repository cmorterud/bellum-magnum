// The Zeppelin alight, for the end of Burn the Airship (src/missions/airship-fire.ts).
// Her linen and gas cells burn away behind the front down to the bare frame:
// their materials drop every fragment the fire has passed and char what it is
// coming to. The last men off see her break in two and come down past them
// (src/airship-wreck.ts). Built with the ship, so nothing is made as she burns.
import * as pc from "playcanvas";
import { onWreck, wreckFires, wreckHalf } from "../airship-wreck";
import { backdropBoxMesh, type BackdropBox } from "../backdrop";
import { deviceChunks, setMaterialChunk } from "../engine/render/shader-chunks";
import { breaksAt, fireLine, gapAt, settle } from "../missions/airship-fire";
import type { MissionState } from "../missions/types";
import type { Renderer } from "../rendering";
import { hullBand, longitudinals, ringBands, tailSurfaces, type MeshData } from "../zeppelin-geometry";
import { hullRadius, zeppelinHull, zeppelinLevels, type ZeppelinLayout } from "../zeppelin-map";
import { tornChunk } from "./airship-crash";
import type { RenderScene } from "./scene";

const shared = `
#ifndef AIRSHIP_BURN
#define AIRSHIP_BURN
vec3 airshipGlow;
#endif
`;
// x: where the front is; y: the way it runs, 0 before there is one; z, w: the hole in the walkway, from and to.
const burnedAlbedo = `
uniform vec4 airshipFire;
void getAlbedo() {
  linenAlbedo();
  tearOut();
  airshipGlow = vec3(0.0);
  if (airshipFire.y != 0.0) {
    vec3 at = vPositionW;
    float rag = sin(at.y * 1.9 + at.z * 1.4 + sin(at.x * 1.1) * 1.7) + 0.6 * sin(at.z * 4.1 - at.y * 3.3 + at.x * 2.7);
    float ahead = (at.x - airshipFire.x) * airshipFire.y + rag * 1.5;
    float hole = sin(at.x * 1.7 + at.y * 0.9) * sin(at.y * 1.3 - at.z * 1.8) * sin(at.z * 0.7 + at.x * 0.45);
    ahead = min(ahead, ahead - 9.0 * smoothstep(0.18, 0.5, hole));
    if (ahead < 0.0) discard;
    if (at.y > ${(gapAt.floor + 0.1).toFixed(2)} && at.x > airshipFire.z && at.x < airshipFire.w) discard;
    dAlbedo *= 1.0 - 0.94 * smoothstep(7.0, 0.8, ahead);
    airshipGlow = vec3(2.4, 0.62, 0.09) * smoothstep(0.9, 0.0, ahead) + vec3(0.5, 0.11, 0.01) * smoothstep(3.0, 0.2, ahead);
  }
}
`;
const burnedEmission = `
void getEmission() {
  linenEmission();
  dEmission += airshipGlow;
}
`;
/** Makes a material of hers one the fire can eat. */
export function burnable(self: Renderer, m: pc.StandardMaterial) {
  const chunks = self.app.graphicsDevice && deviceChunks(self.app.graphicsDevice),
    albedo = chunks?.get("diffusePS"),
    emission = chunks?.get("emissivePS");
  if (!albedo?.includes("void getAlbedo()") || !emission?.includes("void getEmission()")) return;
  setMaterialChunk(m, "diffusePS", shared + tornChunk + albedo.replace("void getAlbedo()", "void linenAlbedo()") + burnedAlbedo);
  setMaterialChunk(m, "emissivePS", shared + emission.replace("void getEmission()", "void linenEmission()") + burnedEmission);
}

interface Burning {
  halves: { side: -1 | 1; root: pc.Entity }[];
  char: pc.StandardMaterial;
  meshes: pc.Mesh[];
  hidden: pc.MeshInstance[];
  gone: boolean;
  /** The last gas cell seen to go up. */
  cell?: number;
  broke: boolean;
  /** How far she is down by the burning end on the screen. */
  pitch: number;
}
const views = new WeakMap<Renderer, Burning>();

const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};
const linear = (hex: string) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);

/** What is left of one half: the frame, rags of charred linen, the walks and the cars, about the break on her axis. */
export function wreckMesh(layout: ZeppelinLayout, side: -1 | 1) {
  const positions: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const solid: ZeppelinLayout = { ...layout, towers: [], engineCars: [], bombDoors: [], hatches: [], carHatches: [] };
  const add = (m: Pick<MeshData, "positions" | "normals" | "indices">, colour: (vertex: number) => number[]) => {
    const kept = new Map<number, number>();
    for (let t = 0; t < m.indices.length; t += 3) {
      const three = [m.indices[t], m.indices[t + 1], m.indices[t + 2]];
      if ((three.reduce((n, i) => n + m.positions[i * 3], 0) / 3) * side < 0) continue;
      for (const i of three) {
        let k = kept.get(i);
        if (k === undefined) {
          kept.set(i, (k = positions.length / 3));
          positions.push(m.positions[i * 3], m.positions[i * 3 + 1] - zeppelinHull.axis, m.positions[i * 3 + 2]);
          normals.push(m.normals[i * 3], m.normals[i * 3 + 1], m.normals[i * 3 + 2]);
          colors.push(...colour(i), 1);
        }
        indices.push(k);
      }
    }
  };
  const iron = linear("#4a4540"),
    soot = linear("#171513"),
    ash = linear("#5b5449");
  add(ringBands(solid), () => iron);
  add(longitudinals(solid), () => iron);
  // The linen is gone about the break and hangs in rags towards the ends.
  add(
    hullBand(solid, -layout.hull.half, layout.hull.half, 3, 24, -0.05, ([x, y, z]) => {
      const cell = Math.round(x / 3) * 31 + Math.round(Math.atan2(z, y - zeppelinHull.axis) * 4) * 7;
      return hash(cell) > 0.12 + 0.6 * (Math.abs(x) / layout.hull.half) ** 1.5;
    }),
    (i) => (hash(i) > 0.7 ? ash : soot),
  );
  const tail = tailSurfaces(solid);
  add(tail.fins, () => soot);
  const box = (x0: number, x1: number, y: number, h: number, d: number, z = 0): BackdropBox => ({
    x: (x0 + x1) / 2,
    y: y + h / 2,
    z,
    w: x1 - x0,
    h,
    d,
    color: "#37322c",
  });
  const { keel, gallery, top } = zeppelinLevels;
  const rods = backdropBoxMesh([
    ...[-1, 1].flatMap((s) => {
      const at = (a: number, b: number): [number, number] => (s < 0 ? [-b, -a] : [a, b]);
      return [
        box(...at(0, 59), top - 0.2, 0.2, 4.4),
        box(...at(0, 51), gallery - 0.2, 0.2, 3),
        box(...at(0, 59), keel - 0.25, 0.25, 4),
        box(...at(48.5, 56), -5.2, 2.6, 4),
        ...[26, 34].flatMap((x) => [9, -9].map((z) => box(...at(x - 2, x + 2), 0, 1.4, 2.6, z))),
        // A ladder of girders between the walks, open to the sky.
        ...Array.from({ length: 11 }, (_, i) => box(...at(2 + i * 5, 2.2 + i * 5), 0, top, 0.2, i % 2 ? 1.6 : -1.6)),
      ];
    }),
  ]);
  const rod = Array.from(rods.colors);
  add({ positions: Array.from(rods.positions), normals: Array.from(rods.normals), indices: Array.from(rods.indices) }, (i) =>
    rod.slice(i * 4, i * 4 + 3),
  );
  return { positions, normals, colors, indices };
}

/** The halves she breaks into, for the shader warm-up. */
export const burningHidden = (self: Renderer) => views.get(self)?.halves.map((h) => h.root) ?? [];

/** Called as she is built for the mission. */
export function readyBurning(self: Renderer) {
  const device = self.app.graphicsDevice;
  if (!device) return;
  device.scope.resolve("airshipFire").setValue([0, 0, 0, 0]);
  device.scope.resolve("airshipTorn").setValue(0);
  const char = new pc.StandardMaterial();
  char.diffuseVertexColor = true;
  char.gloss = 0.2;
  char.cull = pc.CULLFACE_NONE;
  char.emissive = new pc.Color(0, 0, 0);
  char.update();
  const meshes: pc.Mesh[] = [];
  const halves = ([-1, 1] as const).map((side) => {
    const data = wreckMesh(self.map.zeppelin!, side),
      mesh = new pc.Mesh(device);
    mesh.setPositions(data.positions);
    mesh.setNormals(data.normals);
    mesh.setColors(data.colors);
    mesh.setIndices(data.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    meshes.push(mesh);
    const root = new pc.Entity("airship wreck");
    root.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, char, root)], castShadows: false, receiveShadows: false });
    root.enabled = false;
    self.mapRoot.addChild(root);
    return { side, root };
  });
  views.set(self, { halves, char, meshes, hidden: [], gone: false, broke: false, pitch: 0 });
}

/** Takes the ship herself off the screen, or puts her back: whatever stands still about the map is hers. */
function hideShip(self: Renderer, view: Burning, keep: pc.Entity) {
  view.gone = true;
  const batches = (self.app.batcher as unknown as { _batchList: { batchGroupId: number; meshInstance: pc.MeshInstance | null }[] })
    ._batchList;
  const hide = (mi: pc.MeshInstance | null) => {
    if (!mi?.visible) return;
    mi.visible = false;
    view.hidden.push(mi);
  };
  // Not the men: whoever hangs under a parachute would be left a cloak with no arms or legs.
  // The dead went with her.
  for (const dead of self.casualties.splice(0)) self.releaseCasualty(dead);
  for (const b of batches) if (!self.isActorBatch(b.batchGroupId)) hide(b.meshInstance);
  for (const render of self.mapRoot.findComponents("render") as pc.RenderComponent[]) {
    const e = render.entity;
    if (
      e === keep ||
      e.isDescendantOf(keep) ||
      e.name === "airship wreck" ||
      e.name === "parachute" ||
      e.name === "cloud round the airship"
    )
      continue;
    for (const mi of render.meshInstances) hide(mi);
  }
}
function showShip(view: Burning) {
  view.gone = false;
  for (const mi of view.hidden.splice(0)) mi.visible = true;
}

/** How far the world is to be pitched for a ship that sinks by the burning end, degrees, bow down. */
export function burningPitch(self: Renderer, g: RenderScene, dt: number): number {
  const view = views.get(self),
    m = g.mission;
  if (!view || !m) return 0;
  // A man in the air has the level sky about him again.
  const way = fireLine(m).way,
    want = g.localPlayer?.chute !== undefined || m.result ? 0 : -way * settle(m);
  view.pitch += (want - view.pitch) * (1 - Math.exp(-dt / (want ? 2.5 : 1.1)));
  if (Math.abs(view.pitch) < 0.01) view.pitch = 0;
  return view.pitch;
}

/** Seconds since her back broke; negative or none while she still holds. */
export const brokenFor = (m: MissionState | undefined, tick: number) =>
  m?.result && m.tally.way ? (tick - m.since) / 30 - breaksAt : undefined;

export function drawBurning(self: Renderer, g: RenderScene, tick: number, dt: number, raid: pc.Entity) {
  const view = views.get(self),
    m = g.mission;
  if (!view) return;
  const core = self.battle().core,
    { x, way } = m ? fireLine(m) : { x: 0, way: 0 },
    broken = brokenFor(m, tick);
  // The front runs on between ticks as fast as it last did, and through whatever is left of her once all are off.
  const front = m?.result ? x + way * 9 * ((tick - m.since) / 30) : x;
  const f = way > 0 ? -1 : 1,
    open = m?.tally.walk !== undefined,
    [a, b] = [gapAt.x0 * f, gapAt.x1 * f];
  self.app.graphicsDevice.scope.resolve("airshipFire").setValue([front, way, open ? Math.min(a, b) : 0, open ? Math.max(a, b) : 0]);
  if (!m || !way) {
    if (view.gone) showShip(view);
    for (const h of view.halves) h.root.enabled = false;
    view.cell = undefined;
    view.broke = false;
    return;
  }
  if (broken !== undefined && broken >= 0) {
    if (!view.gone) hideShip(self, view, raid);
    if (!view.broke) {
      view.broke = true;
      core.skyBurst({ x: 0, y: zeppelinHull.axis, z: 0 }, 91);
      core.skyBurst({ x: way * 30, y: zeppelinHull.axis + 3, z: 0 }, 92);
    }
    const flicker = 0.75 + 0.25 * Math.sin(tick * 0.77) * Math.sin(tick * 0.24),
      glow = Math.max(0.15, 1 - broken / 22) * flicker;
    view.char.emissive.set(0.34 * glow, 0.085 * glow, 0.012 * glow);
    view.char.update();
    for (const { side, root } of view.halves) {
      const h = wreckHalf(side, broken, way);
      root.enabled = true;
      root.setLocalPosition(h.x, h.y, h.z);
      root.setLocalEulerAngles(0, 0, h.turn);
      wreckFires(h).forEach((at, i) => core.skyFire(4700 + i + (side > 0 ? 10 : 0), at, 0.85 * at.size, dt, 0.62));
      // Now and then something more goes up in her.
      const beat = Math.floor(broken / 1.7 + (side > 0 ? 0.5 : 0));
      if (Math.floor((broken - dt) / 1.7 + (side > 0 ? 0.5 : 0)) !== beat && broken < 13)
        core.skyBurst(onWreck(h, 8 + hash(beat) * 45, 0), 100 + beat * 2 + (side > 0 ? 1 : 0));
    }
    return;
  }
  // Tongues of flame round her at the front, out through the linen, and dying ones along the frame behind it.
  if (Math.abs(front) < zeppelinHull.half) {
    const r = hullRadius(front);
    for (let i = 0; i < 7; i++) {
      const at = ((i + 0.5) / 7) * Math.PI * 2 + Math.sin(tick / 50) * 0.3,
        back = 1 + hash(i) * 3.5;
      core.skyFire(4600 + i, { x: front - way * back, y: zeppelinHull.axis + Math.cos(at) * r, z: Math.sin(at) * r }, 0.75, dt, 0.26);
    }
  }
  for (let i = 0; i < 3; i++) {
    const at = front - way * (12 + i * 11);
    if (Math.abs(at) < 70) core.skyFire(4620 + i, { x: at, y: 7 + (i % 2) * 4, z: (i % 2 ? 1 : -1) * 3 }, 0.5, dt, 0.3);
  }
  // Each gas cell as the front reaches it.
  const cell = Math.floor((front * way) / 14);
  if (view.cell !== undefined && cell > view.cell && Math.abs(front) < 72)
    core.skyBurst({ x: front - way * 4, y: zeppelinHull.axis + 7, z: 0 }, 60 + cell);
  view.cell = cell;
}
