// The night raid's own things (src/missions/lights-out.ts), drawn: the gong,
// the headquarters dugout and what stands in it, the generator with its bulbs
// and its searchlight, and the lanterns of the men who come to see to it.
import * as pc from "playcanvas";
import { backdropBoxMesh, type BackdropBox } from "../backdrop";
import { joined, turned } from "../bomb-geometry";
import type { FigureMesh } from "../figure-geometry";
import { groundHeight, type MapDefinition } from "../map";
import {
  bunkHeight,
  bunks,
  drainRules,
  drains,
  dugout,
  generator,
  gong,
  pit,
  room,
  searchlight,
  stacks,
  steps,
} from "../missions/raid-ground";
import { blownFor, storeRules } from "../missions/raid-store";
import { blackedOut, nightLamps, nightRules } from "../night";
import type { Renderer } from "../rendering";
import type { RenderScene } from "./scene";
import { color } from "./shared";

const wood = "#4a3a28",
  dark = "#2c241b",
  iron = "#3b3e3c",
  brass = "#a9863f",
  bulbTint = "#ffcf8a",
  beamTint = "#e6eeff";

/** A shell case hung from a trestle, with its striker. */
function gongBoxes(map: MapDefinition): BackdropBox[] {
  const y = groundHeight(gong.x, gong.z, map),
    x = gong.x + 0.55,
    z = gong.z;
  return [
    { x, y, z: z - 0.42, w: 0.08, h: 1.75, d: 0.08, color: wood },
    { x, y, z: z + 0.42, w: 0.08, h: 1.75, d: 0.08, color: wood },
    { x, y: y + 1.7, z, w: 0.09, h: 0.09, d: 1.05, color: wood },
    { x, y: y + 1.5, z, w: 0.02, h: 0.2, d: 0.02, color: "#8d8672" },
    { x, y: y + 0.95, z, w: 0.17, h: 0.56, d: 0.17, color: brass },
    { x, y: y + 0.93, z, w: 0.21, h: 0.04, d: 0.21, color: brass },
    { x: x - 0.02, y: y + 1.05, z: z + 0.3, w: 0.05, h: 0.62, d: 0.05, color: wood },
  ];
}

/** The bombs of one stack, stood on their tails before the crates and in two rows on top of them. */
function bombMeshes(map: MapDefinition, { bay, fuse }: (typeof stacks)[number]) {
  const y = groundHeight(fuse.x, fuse.z, map),
    at: [x: number, y: number, z: number][] = [];
  for (let i = 0; i < 6; i++) at.push([bay.x1 - 1.4, y, fuse.z - 0.68 + i * 0.27]);
  for (let row = 0; row < 2; row++) for (let i = 0; i < 6; i++) at.push([bay.x1 - 0.95 + row * 0.36, y + 0.86, fuse.z - 0.72 + i * 0.29]);
  const parts: { color: string; rings: [y: number, radius: number][] }[] = [
    {
      color: "#66614c",
      rings: [
        [0, 0.075],
        [0.03, 0.1],
        [0.34, 0.112],
        [0.46, 0.09],
        [0.55, 0.045],
      ],
    },
    {
      color: "#8c3a2c",
      rings: [
        [0.1, 0.108],
        [0.15, 0.111],
      ],
    },
    {
      color: brass,
      rings: [
        [0.54, 0.042],
        [0.6, 0.034],
        [0.63, 0.012],
      ],
    },
  ];
  return parts.map(({ color: tint, rings }) => ({
    tint,
    mesh: joined(
      ...at.map(([x, up, z]) =>
        turned(
          rings.map(([h, r]) => [up + h, r]),
          10,
          x,
          z,
        ),
      ),
    ),
  }));
}

/** What stands about them: the board that warns of them, and the fuse. */
function stackBoxes(map: MapDefinition, { bay, fuse }: (typeof stacks)[number]): BackdropBox[] {
  const y = groundHeight(fuse.x, fuse.z, map),
    out: BackdropBox[] = [];
  // The board on its post.
  out.push({ x: bay.x1 - 0.2, y, z: bay.z0 + 0.12, w: 0.07, h: 1.95, d: 0.07, color: wood });
  out.push({ x: bay.x1 - 0.26, y: y + 1.55, z: bay.z0 + 0.42, w: 0.04, h: 0.34, d: 0.62, color: "#a89a72" });
  out.push({ x: bay.x1 - 0.285, y: y + 1.6, z: bay.z0 + 0.42, w: 0.02, h: 0.05, d: 0.5, color: "#7c2f25" });
  // The slow match, run from the bombs along the floor to where a man can reach it.
  for (let i = 0; i < 5; i++)
    out.push({
      x: fuse.x + 0.25 + i * 0.26,
      y: y + 0.02,
      z: fuse.z + 0.12 + Math.sin(i * 1.9) * 0.06,
      w: 0.28,
      h: 0.025,
      d: 0.03,
      color: "#b7a67c",
    });
  return out;
}

/** The dugout: plank walls, props and beams, bunks, the map table, a stove and coats on pegs. */
function dugoutBoxes(map: MapDefinition): BackdropBox[] {
  const { x0, x1, z0, z1, floor, ceiling } = room,
    high = ceiling - floor,
    out: BackdropBox[] = [];
  const planks = ["#5a4732", "#4f3e2b", "#614d37", "#54422e"];
  // Upright planks round the room, left open where the steps come in.
  const count = (length: number) => Math.round(length / 0.3);
  for (let i = 0; i < count(x1 - x0); i++)
    for (const z of [z0 + 0.04, z1 - 0.04])
      out.push({ x: x0 + 0.15 + i * 0.3, y: floor, z, w: 0.29, h: high, d: 0.05, color: planks[(i * 7 + (z < -27 ? 1 : 0)) % 4] });
  for (let i = 0; i < count(z1 - z0); i++) {
    const z = z0 + 0.15 + i * 0.3;
    out.push({ x: x1 - 0.04, y: floor, z, w: 0.05, h: high, d: 0.29, color: planks[(i * 5 + 2) % 4] });
    if (z < steps.z0 || z > steps.z1) out.push({ x: x0 + 0.04, y: floor, z, w: 0.05, h: high, d: 0.29, color: planks[(i * 3) % 4] });
  }
  // Floorboards, beams and props.
  for (let i = 0; i < count(x1 - x0) / 2; i++)
    out.push({
      x: x0 + 0.3 + i * 0.6,
      y: floor - 0.02,
      z: (z0 + z1) / 2,
      w: 0.57,
      h: 0.04,
      d: z1 - z0,
      color: i % 2 ? "#4a3b2a" : "#433525",
    });
  for (let x = x0 + 0.1; x <= x1; x += 1.45) {
    out.push({ x, y: ceiling - 0.17, z: (z0 + z1) / 2, w: 0.18, h: 0.17, d: z1 - z0, color: dark });
    for (const z of [z0 + 0.14, z1 - 0.14]) out.push({ x, y: floor, z, w: 0.16, h: high, d: 0.16, color: dark });
  }
  // The steps: a board to each, planks at the sides, and the frame of the door.
  for (let x = steps.x0; x < steps.x1; x++) {
    const y = -steps.falls * (x - steps.x0 + 1);
    out.push({
      x: x + 0.05,
      y: y + 0.0,
      z: (steps.z0 + steps.z1) / 2,
      w: 0.1,
      h: steps.falls + 0.02,
      d: steps.z1 - steps.z0,
      color: "#6a563d",
    });
    for (const z of [steps.z0 + 0.03, steps.z1 - 0.03])
      for (let i = 0; i < 3; i++) out.push({ x: x + 0.17 + i * 0.33, y, z, w: 0.32, h: 2.1, d: 0.05, color: planks[(x + i) % 4] });
  }
  for (const z of [steps.z0 + 0.1, steps.z1 - 0.1])
    out.push({ x: steps.x1 - 1.05, y: -0.5, z, w: 0.18, h: ceiling + 0.5, d: 0.18, color: dark });
  out.push({ x: steps.x1 - 1.05, y: ceiling - 0.1, z: (steps.z0 + steps.z1) / 2, w: 0.2, h: 0.2, d: 2.2, color: dark });
  // Bunks, one over the other, with a blanket on each.
  for (const b of bunks) {
    out.push({ x: b.x, y: floor, z: b.z, w: 2.2, h: bunkHeight - 0.07, d: 0.9, color: wood });
    out.push({ x: b.x, y: floor + bunkHeight - 0.07, z: b.z, w: 2.1, h: 0.06, d: 0.82, color: "#5f6354" });
    out.push({ x: b.x, y: floor + 1.32, z: b.z, w: 2.2, h: 0.07, d: 0.9, color: wood });
    out.push({ x: b.x - 0.1, y: floor + 1.39, z: b.z, w: 1.7, h: 0.12, d: 0.78, color: "#666653" });
    for (const side of [-1, 1]) out.push({ x: b.x + side * 1.06, y: floor, z: b.z + 0.42, w: 0.08, h: 1.95, d: 0.08, color: dark });
  }
  // The table with its map, a candle bottle and papers.
  const tx = dugout.x + 0.5,
    tz = dugout.z;
  out.push({ x: tx, y: floor + 0.74, z: tz, w: 0.9, h: 0.06, d: 1.7, color: "#6b5539" });
  for (const dx of [-0.38, 0.38])
    for (const dz of [-0.76, 0.76]) out.push({ x: tx + dx, y: floor, z: tz + dz, w: 0.07, h: 0.74, d: 0.07, color: wood });
  out.push({ x: tx - 0.02, y: floor + 0.8, z: tz + 0.1, w: 0.66, h: 0.008, d: 1.05, color: "#8f8668" });
  out.push({ x: tx + 0.04, y: floor + 0.81, z: tz + 0.02, w: 0.4, h: 0.006, d: 0.05, color: "#6d3329" });
  out.push({ x: tx + 0.24, y: floor + 0.8, z: tz - 0.62, w: 0.09, h: 0.2, d: 0.09, color: "#3f5a3c" });
  out.push({ x: tx - 0.12, y: floor + 0.8, z: tz - 0.55, w: 0.24, h: 0.03, d: 0.32, color: "#8d8674" });
  // A map pinned over it, a stove in the corner, and coats on their pegs.
  out.push({ x: x1 - 0.08, y: floor + 1.05, z: tz, w: 0.02, h: 0.8, d: 1.2, color: "#857c61" });
  out.push({ x: x1 - 0.095, y: floor + 1.4, z: tz + 0.1, w: 0.01, h: 0.03, d: 0.95, color: "#6d3329" });
  out.push({ x: x1 - 0.5, y: floor, z: z1 - 0.5, w: 0.46, h: 0.7, d: 0.46, color: "#26272a" });
  out.push({ x: x1 - 0.5, y: floor + 0.7, z: z1 - 0.5, w: 0.12, h: high - 0.7, d: 0.12, color: "#303236" });
  for (const [i, x] of [82.7, 83.3, 84.1].entries())
    out.push({ x, y: floor + 0.75, z: z1 - 0.13, w: 0.42, h: 0.95, d: 0.13, color: ["#565c50", "#4b5147", "#5e6155"][i] });
  // The spoil thrown up over it, with sandbags round the way down.
  for (let i = 0; i < 6; i++) {
    const x = steps.x0 + 1 + i * 0.42;
    for (const z of [steps.z0 - 1, steps.z1 + 1])
      out.push({ x, y: groundHeight(x, z, map) - 0.1, z, w: 0.4, h: 0.34, d: 0.5, color: i % 2 ? "#8a7c5b" : "#7d7050" });
  }
  return out;
}

/** A man asleep on his side under a blanket, his head on his pack. */
function sleeperBoxes(b: { x: number; z: number }): BackdropBox[] {
  const y = room.floor + bunkHeight - 0.02,
    wool = ["#4f5247", "#565a4d", "#4a4d43"];
  const out: BackdropBox[] = [
    { x: b.x + 0.82, y, z: b.z, w: 0.34, h: 0.13, d: 0.5, color: "#5a4f3a" },
    { x: b.x + 0.76, y: y + 0.12, z: b.z, w: 0.2, h: 0.17, d: 0.16, color: "#a98468" },
    { x: b.x + 0.86, y: y + 0.13, z: b.z - 0.02, w: 0.1, h: 0.18, d: 0.18, color: "#3a2c20" },
  ];
  // Shoulder, hip and knees under the wool.
  for (const [i, [at, high, wide]] of [
    [0.52, 0.34, 0.5],
    [0.3, 0.31, 0.5],
    [0.08, 0.29, 0.48],
    [-0.14, 0.3, 0.5],
    [-0.36, 0.24, 0.56],
    [-0.58, 0.2, 0.52],
    [-0.8, 0.17, 0.42],
  ].entries())
    out.push({ x: b.x + at, y, z: b.z + (i > 3 ? 0.06 : 0), w: 0.23, h: high, d: wide, color: wool[i % 3] });
  return out;
}

/** The generator and its fuel, a tin roof over them, and the timber stand of the searchlight. */
function powerBoxes(map: MapDefinition, light: { x: number; y: number; z: number }): BackdropBox[] {
  const { x, z } = generator,
    y = groundHeight(x, z - 1, map),
    out: BackdropBox[] = [
      { x, y, z, w: 1.9, h: 0.14, d: 0.86, color: dark },
      { x: x - 0.4, y: y + 0.14, z, w: 0.85, h: 0.62, d: 0.6, color: "#4a5148" },
      { x: x - 0.4, y: y + 0.76, z, w: 0.36, h: 0.28, d: 0.36, color: iron },
      { x: x + 0.5, y: y + 0.2, z, w: 0.62, h: 0.6, d: 0.62, color: "#3c423d" },
      { x: x + 0.5, y: y + 0.8, z, w: 0.44, h: 0.12, d: 0.3, color: brass },
      { x: x + 0.08, y: y + 0.24, z, w: 0.1, h: 0.76, d: 0.76, color: iron },
      { x: x - 0.7, y: y + 0.9, z: z + 0.2, w: 0.09, h: 1.5, d: 0.09, color: "#241f1b" },
      { x: pit.x1 - 0.4, y, z: pit.z0 + 0.5, w: 0.42, h: 0.62, d: 0.42, color: "#5b3d2c" },
      { x: pit.x1 - 0.42, y, z: pit.z0 + 1.02, w: 0.36, h: 0.5, d: 0.36, color: "#4d5046" },
    ];
  // The switchboard its lever is on.
  out.push({ x: x + 0.1, y: y + 1.12, z: z + 0.5, w: 1, h: 0.62, d: 0.06, color: "#2a2724" });
  for (const dx of [-0.25, 0.05, 0.35]) out.push({ x: x + dx, y: y + 1.45, z: z + 0.46, w: 0.14, h: 0.14, d: 0.03, color: "#8f8a7a" });
  // Four posts and a sheet of tin.
  for (const px of [pit.x0 + 0.5, pit.x1 - 0.15])
    for (const pz of [pit.z0 + 1.1, pit.z1 - 0.12]) out.push({ x: px, y, z: pz, w: 0.1, h: 2.25, d: 0.1, color: wood });
  for (let i = 0; i < 12; i++)
    out.push({
      x: pit.x0 + 0.5 + i * 0.29,
      y: y + 2.25 + (i % 2) * 0.03,
      z: pit.z1 - 0.95,
      w: 0.3,
      h: 0.03,
      d: 2.3,
      color: i % 2 ? "#5d5a53" : "#4d4b46",
    });
  // The stand: four legs, a floor and a rail.
  const foot = groundHeight(light.x, light.z, map);
  for (const dx of [-0.7, 0.7])
    for (const dz of [-0.7, 0.7])
      out.push({ x: light.x + dx, y: foot - 0.2, z: light.z + dz, w: 0.14, h: searchlight.up - 0.5, d: 0.14, color: wood });
  for (const up of [1.4, 2.9])
    for (const side of [-0.7, 0.7]) {
      out.push({ x: light.x + side, y: foot + up, z: light.z, w: 0.07, h: 0.12, d: 1.5, color: wood });
      out.push({ x: light.x, y: foot + up, z: light.z + side, w: 1.5, h: 0.12, d: 0.07, color: wood });
    }
  out.push({ x: light.x, y: light.y - 0.75, z: light.z, w: 1.7, h: 0.09, d: 1.7, color: "#57452f" });
  return out;
}

/** The mouths of the two drains under the wire: props, a lintel and planks to hold the sandbags up. */
function drainBoxes(): BackdropBox[] {
  const out: BackdropBox[] = [],
    { high, wide } = drainRules;
  for (const d of drains) {
    const y = d.floor + high;
    for (const side of [-1, 1]) {
      const x = d.x + side * (d.w / 2 - 0.04);
      out.push({ x, y: y - 0.1, z: d.z, w: 0.14, h: 0.14, d: wide * 2 + 0.5, color: wood });
      for (const at of [-1, 1]) out.push({ x, y: d.floor - 0.05, z: d.z + at * (wide - 0.08), w: 0.13, h: high, d: 0.13, color: dark });
    }
    // The planks overhead, seen from below.
    for (let i = 0; i < 7; i++)
      out.push({
        x: d.x,
        y: y - 0.02,
        z: d.z - wide + 0.15 + i * 0.28,
        w: d.w - 0.1,
        h: 0.03,
        d: 0.26,
        color: i % 2 ? "#5a4732" : "#4f3e2b",
      });
  }
  return out;
}

/** Each bulb's holder, and the wire that runs from one to the next down a trench. */
function bulbBoxes(map: MapDefinition, lamps: { x: number; y: number; z: number }[]): BackdropBox[] {
  const out: BackdropBox[] = [];
  for (const l of lamps) {
    out.push({ x: l.x, y: l.y + 0.07, z: l.z, w: 0.07, h: 0.1, d: 0.07, color: "#1e1d1b" });
    // A bracket to the wall behind it.
    out.push({ x: l.x - 0.12, y: l.y + 0.16, z: l.z, w: 0.3, h: 0.03, d: 0.03, color: iron });
    for (const step of [-1, 1])
      for (let i = 0; i < 6; i++) {
        const z = l.z + step * (0.35 + i * 0.7);
        // The wire keeps to the wall for as long as there is a trench to run down.
        if (groundHeight(l.x + 0.6, z, map) > 0.4 || l.y > 3) break;
        out.push({ x: l.x - 0.2, y: l.y + 0.17 - Math.sin((i + 0.5) * 0.52) * 0.07, z, w: 0.02, h: 0.02, d: 0.72, color: "#191817" });
      }
  }
  return out;
}

/** The shaft of the searchlight, a metre long from the lamp down -z: cones one inside another, bright at the lamp and gone where the light falls. */
function shaftMesh(device: pc.GraphicsDevice) {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const sides = 24,
    rings = [
      [0.012, 0.034],
      [0.25, 0.03],
      [0.6, 0.02],
      [0.94, 0],
    ];
  for (const wide of [1, 0.72, 0.44]) {
    const from = positions.length / 3;
    for (const [along, glow] of rings)
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        positions.push(Math.cos(a) * along * wide, Math.sin(a) * along * wide, -along);
        colors.push(glow * 0.86, glow * 0.92, glow, 1);
      }
    for (let r = 0; r < rings.length - 1; r++)
      for (let i = 0; i < sides; i++) {
        const a = from + r * (sides + 1) + i,
          b = a + sides + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
  }
  const mesh = new pc.Mesh(device);
  mesh.setPositions(positions);
  mesh.setNormals(positions.map((_, i) => (i % 3 === 2 ? 1 : 0)));
  mesh.setColors(colors);
  mesh.setIndices(indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  return mesh;
}

interface RaidView {
  gong: pc.Entity;
  /** The stacks of the store, with the spark that runs along the fuse of each. */
  stacks: { body: pc.Entity; spark: pc.Entity; y: number }[];
  sleepers: { at: { x: number; z: number }; body: pc.Entity }[];
  bulbs: { light: pc.Entity; at: pc.Vec3; glass: pc.Entity }[];
  head: pc.Entity;
  pool: pc.Entity;
  shaft: pc.Entity;
  lens: pc.Entity;
  lanterns: pc.Entity[];
  aim: pc.Vec3;
}
const views = new WeakMap<Renderer, RaidView>();
/** Only the nearest few bulbs, and none further off than this, throw light; the rest are bright glass. */
const lit = { reach: 34, most: 6 };

export function buildRaid(self: Renderer) {
  views.delete(self);
  const { map } = self,
    power = map.power;
  if (!power) return;
  const root = self.joint("raid", self.mapRoot),
    lamps = nightLamps(map).filter((l) => l.kind === "electric");
  const model = (name: string, boxes: BackdropBox[]) => {
    const data = backdropBoxMesh(boxes),
      mesh = new pc.Mesh(self.app.graphicsDevice);
    mesh.setPositions(data.positions);
    mesh.setNormals(data.normals);
    mesh.setColors(data.colors);
    mesh.setIndices(data.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    const e = self.joint(name, root);
    e.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, self.paintedMaterial(), e)], castShadows: false });
    return e;
  };
  model("raid things", [...dugoutBoxes(map), ...drainBoxes(), ...powerBoxes(map, power.searchlight), ...bulbBoxes(map, lamps)]);
  /** Round things of one paint each, as part of a model. */
  const paint = (to: pc.Entity, parts: { tint: string; mesh: FigureMesh }[]) => {
    for (const { tint, mesh } of parts) {
      const e = self.joint("round", to),
        shape = new pc.Mesh(self.app.graphicsDevice),
        c = color(tint);
      shape.setPositions(mesh.positions);
      shape.setNormals(mesh.normals);
      shape.setColors(Array.from({ length: mesh.positions.length / 3 }, () => [c.r ** 2.2, c.g ** 2.2, c.b ** 2.2, 1]).flat());
      shape.setIndices(mesh.indices);
      shape.update(pc.PRIMITIVE_TRIANGLES);
      e.addComponent("render", { meshInstances: [new pc.MeshInstance(shape, self.paintedMaterial(), e)], castShadows: false });
    }
    return to;
  };
  const sleepers = bunks.map((at) => ({ at, body: model("sleeper", sleeperBoxes(at)) }));
  const glass = (name: string, tint: string, size: number, parent: pc.Entity) => {
    const e = self.joint(name, parent);
    e.addComponent("render", { type: "sphere", material: self.glowMaterial(tint), castShadows: false, receiveShadows: false });
    e.setLocalScale(size, size, size);
    return e;
  };
  const omni = (name: string, tint: string, intensity: number, range: number) => {
    const e = self.joint(name, root);
    e.addComponent("light", { type: "omni", color: color(tint), intensity, range, castShadows: false });
    return e;
  };
  const bulbs = lamps.map((l) => {
    const light = omni("bulb light", bulbTint, 1.5, l.radius * 1.35);
    light.setLocalPosition(l.x, l.y, l.z);
    return { light, at: new pc.Vec3(l.x, l.y, l.z), glass: glass("bulb", bulbTint, 0.09, light) };
  });
  // The searchlight: a drum that turns to where it points, its light, and the shaft of it in the damp air.
  const { x, y, z } = power.searchlight,
    head = self.joint("searchlight", root, x, y, z);
  self.cube("drum", 0, 0, 0, 0.7, 0.7, 0.75, iron, false, head);
  self.cube("fork", 0, -0.45, 0, 0.9, 0.3, 0.2, dark, false, head);
  const lens = glass("lens", beamTint, 0.56, head);
  lens.setLocalPosition(0, 0, -0.32);
  // What it throws on the ground, no wider than what gives a man away (nightRules.beam): a lamp over the spot,
  // for a beam this low would light a strip fifty metres long.
  const pool = omni("searchlight pool", beamTint, 4.5, nightRules.beam.radius + 2.2);
  const air = new pc.StandardMaterial();
  air.useLighting = false;
  air.useFog = false;
  air.diffuse = color("#000000");
  air.emissive = color("#ffffff");
  air.emissiveVertexColor = true;
  air.blendType = pc.BLEND_ADDITIVE;
  air.depthWrite = false;
  air.cull = pc.CULLFACE_NONE;
  air.update();
  const shaft = self.joint("searchlight shaft", head),
    veil = new pc.MeshInstance(shaftMesh(self.app.graphicsDevice), air, shaft);
  veil.castShadow = false;
  shaft.addComponent("render", { meshInstances: [veil], castShadows: false, receiveShadows: false });
  const stores = stacks.map((s) => {
    const spark = omni("fuse", "#ffb15a", 2.4, 6);
    glass("fuse spark", "#ffe2a0", 0.07, spark);
    spark.enabled = false;
    return { body: paint(model("shell stack", stackBoxes(map, s)), bombMeshes(map, s)), spark, y: groundHeight(s.fuse.x, s.fuse.z, map) };
  });
  const lanterns = [0, 1].map(() => {
    const e = omni("lantern", "#ffb765", 1.7, 8);
    glass("lantern glass", "#ffc37a", 0.13, e);
    e.enabled = false;
    return e;
  });
  views.set(self, {
    gong: model("gong", gongBoxes(map)),
    stacks: stores,
    sleepers,
    bulbs,
    head,
    pool,
    shaft,
    lens,
    lanterns,
    aim: new pc.Vec3(searchlight.x - 40, 0, 0),
  });
}

export function drawRaid(self: Renderer, g: RenderScene) {
  const view = views.get(self),
    m = g.mission;
  if (!view || !m) return;
  const dark = blackedOut(g),
    eye = self.camera.getPosition();
  for (const b of view.bulbs) {
    b.light.enabled = !dark;
    if (dark) continue;
    const far = b.at.distance(eye);
    let nearer = 0;
    for (const other of view.bulbs) if (other.at.distance(eye) < far) nearer++;
    b.light.light!.enabled = far < lit.reach && nearer < lit.most;
  }
  view.gong.enabled = !m.goals.some((q) => q.id === "gong" && q.done);
  const gone = blownFor(g) !== undefined;
  for (const [i, s] of view.stacks.entries()) {
    const since = m.tally[`fuse${i + 1}`];
    s.body.enabled = !gone;
    s.spark.enabled = !gone && since !== undefined;
    if (!s.spark.enabled) continue;
    // It creeps along the match and spits as it goes.
    const { fuse } = stacks[i],
      along = Math.min(1, (g.tick - since) / storeRules.burn);
    s.spark.setPosition(fuse.x + 0.25 + along * 1.05, s.y + 0.09, fuse.z + 0.12);
    s.spark.light!.intensity = 1.8 + Math.sin(g.tick * 2.3) * 0.5 + Math.sin(g.tick * 5.1) * 0.5;
  }
  const shining = m.tally.beamX !== undefined;
  view.pool.enabled = view.shaft.enabled = view.lens.enabled = shining;
  if (shining) {
    // Eased between ticks, and over a jump when it finds somebody.
    const { beamX: x, beamZ: z } = m.tally,
      y = groundHeight(x, z, self.map),
      share = Math.min(1, self.frameDt * 9);
    view.aim.set(view.aim.x + (x - view.aim.x) * share, view.aim.y + (y - view.aim.y) * share, view.aim.z + (z - view.aim.z) * share);
    view.head.lookAt(view.aim);
    view.pool.setPosition(view.aim.x, view.aim.y + 3, view.aim.z);
    const far = view.head.getPosition().distance(view.aim);
    view.shaft.setLocalScale(4.5, 4.5, far);
  }
  for (const { at, body } of view.sleepers)
    body.enabled = !!m.asleep?.some((id) => Math.hypot(g.players[id].x - at.x, g.players[id].z - at.z) < 0.8);
  for (const [i, lantern] of view.lanterns.entries()) {
    const p = m.lanterns?.[i] === undefined ? undefined : g.players[m.lanterns[i]];
    lantern.enabled = !!p && p.hp > 0;
    // In his left hand, down by his knee.
    if (p)
      lantern.setPosition(
        p.x - Math.cos(p.yaw) * 0.42 + Math.sin(p.yaw) * 0.25,
        p.y + 0.75,
        p.z - Math.sin(p.yaw) * 0.42 - Math.cos(p.yaw) * 0.25,
      );
  }
}
