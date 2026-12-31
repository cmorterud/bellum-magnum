import type { Box } from "./map";
import type { SurfaceKind } from "./battlefield-look";
import type { ArchitecturalTexture } from "./architecture-surfaces";
import { holeChord } from "./wall-hole-shape";
import { tornEdges } from "./broken-boards";
import { fineFace } from "./engine/render/fine-faces";
import { fineArea } from "./wall-faces";
import { laySlates } from "./roof-slates";
import { drawPreset, presetShapesHere } from "./preset-walls";
import { dressWall, signHeight } from "./town-fronts";
import { cityFeature, cityPalettes, cityPieces } from "./city-dressing";
import { brickSpill, brokenCrown, brokenEnds, flakeOutline, shrapnelPocks, wallWeather, type WallEnds } from "./broken-masonry";

export type ArchitectureSurface = Exclude<SurfaceKind, "mud" | "bark"> | ArchitecturalTexture;
type Point = [number, number, number];
export type ArchitecturePiece = {
  name: string;
  at: Point;
  size: Point;
  tint: string;
  surface: ArchitectureSurface;
  rotation?: number;
  chipped?: boolean;
  // "flake": plaster come away in a ragged piece, lying flat on its wall.
  shape?: "bell" | "cylinder" | "cone" | "flake";
  topSlope?: number;
};
export type ArchitectureMesh = {
  surface: ArchitectureSurface;
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  indices: number[];
  /** Fewer triangles between the same corners, drawn from far off (engine/render/far-shapes.ts). */
  far?: number[];
};
export const architecturePalette = (id: string) =>
  (
    ({
      manor: { wall: "#c6b58f", trim: "#afa28a", wood: "#544b3c", roof: "#647575", roofSurface: "slate" },
      school: { wall: "#bac0a7", trim: "#a99c83", wood: "#526257", roof: "#8a6954", roofSurface: "tiles" },
      inn: { wall: "#c7aa83", trim: "#9c8969", wood: "#4c392d", roof: "#906b4e", roofSurface: "tiles" },
      farm: { wall: "#c6c1a7", trim: "#a89a81", wood: "#68705a", roof: "#8e7560", roofSurface: "tiles" },
      hall: { wall: "#d9d3bf", trim: "#b3ada0", wood: "#4c5b59", roof: "#727e80", roofSurface: "slate" },
      stable: { wall: "#b9ae92", trim: "#8d8066", wood: "#6f5840", roof: "#806c58", roofSurface: "tiles" },
      bakery: { wall: "#d4c5a7", trim: "#a9947a", wood: "#6c5340", roof: "#8d6c55", roofSurface: "tiles" },
      smithy: { wall: "#b5b09e", trim: "#898371", wood: "#4e4b3e", roof: "#6e7573", roofSurface: "slate" },
      cottage: { wall: "#d1c8b1", trim: "#a89a83", wood: "#687264", roof: "#8a6e59", roofSurface: "tiles" },
      townhouse: { wall: "#cbb596", trim: "#a3927a", wood: "#4f4538", roof: "#6a7272", roofSurface: "slate" },
      tenement: { wall: "#d2c9b2", trim: "#ad9f88", wood: "#4a514c", roof: "#5f6a6c", roofSurface: "slate" },
      // Vermandois (St Quentin) villages: red brick on a chalk-block plinth, or
      // limewashed chalk and cob, under pantiles. Dressings are white chalk stone.
      "picardy-brick": { wall: "#a58e84", trim: "#d3cdbb", wood: "#4f4335", roof: "#8d5f4a", roofSurface: "tiles", wallSurface: "brick" },
      "picardy-brick-dark": {
        wall: "#8f7a72",
        trim: "#c9c2ae",
        wood: "#4a3f33",
        roof: "#7e5747",
        roofSurface: "tiles",
        wallSurface: "brick",
      },
      // Flanders (Frezenberg, Beck House): dark red brick under red pantiles,
      // darker and redder than the Vermandois villages.
      "flanders-brick": { wall: "#8e5e4e", trim: "#b8ad96", wood: "#47382c", roof: "#7b4a3a", roofSurface: "tiles", wallSurface: "brick" },
      "flanders-brick-dark": {
        wall: "#7a5244",
        trim: "#ab9f88",
        wood: "#3f3228",
        roof: "#6e4335",
        roofSurface: "tiles",
        wallSurface: "brick",
      },
      // Hainaut (Nimy, Mons): red brick terraces under blue slate.
      "hainaut-brick": { wall: "#8d5a49", trim: "#c4baa3", wood: "#3e4a44", roof: "#5a6266", roofSurface: "slate", wallSurface: "brick" },
      "hainaut-brick-dark": {
        wall: "#764a3d",
        trim: "#b8ad96",
        wood: "#4a3a2e",
        roof: "#545b5f",
        roofSurface: "slate",
        wallSurface: "brick",
      },
      // Riveted girders of the railway bridge, painted iron grey.
      "iron-girder": { wall: "#3c403e", trim: "#2f3331", wood: "#2f3331", roof: "#3c403e", roofSurface: "slate", wallSurface: "iron" },
      ...cityPalettes,
      "picardy-chalk": { wall: "#d8d2c1", trim: "#c4bba5", wood: "#5a4e3d", roof: "#8a6550", roofSurface: "tiles" },
    }) as Record<
      string,
      { wall: string; trim: string; wood: string; roof: string; roofSurface: "slate" | "tiles"; wallSurface?: "brick" | "iron" }
    >
  )[id] ?? { wall: "#cdc4ae", trim: "#aa9b83", wood: "#625b45", roof: "#807363", roofSurface: "tiles" as const };
// Rendered floorboards stand this far above the walkable surface.
export const floorboardLift = 0.006;
const variant = (id: string) => [...id].reduce((s, c) => (Math.imul(s, 31) + c.charCodeAt(0)) >>> 0, 17) % 4;
// A fuller hash of an id than `variant`, for picking a ruin's clutter.
export const dressing = (id: string) => [...id].reduce((s, c) => Math.imul(s ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
// Faded French wallpapers of before the war: ground and stripe.
const wallpapers = [
  ["#b9a988", "#9d8a68"],
  ["#a7ad93", "#8a9178"],
  ["#c2ab95", "#a3897a"],
  ["#a3a6a2", "#878b86"],
  ["#c4b48c", "#a38f63"],
  ["#b59b8d", "#957b70"],
];

const roomOf = (b: Box, side: number) => {
  const a = b.architecture!,
    // What is left of a broken panel belongs to the room the panel did.
    off = a.preset?.u ?? 0,
    alongX = a.preset ? a.preset.alongX : b.w > b.d,
    x = alongX ? b.x + off : b.x,
    z = alongX ? b.z : b.z + off;
  return dressing(a.building + ":" + a.level + ":" + Math.floor(x / 5) + ":" + Math.floor(z / 5) + ":" + side);
};
/** What covers one side of a wall: its brick or lime outside, and what is left of the paper in a ruined room. */
function wallPaint(b: Box, side: number): { surface: ArchitectureSurface; tint: string } {
  const a = b.architecture!,
    p = architecturePalette(a.style ?? a.building),
    room = roomOf(b, side),
    papered = a.level > 0 || room % 3 !== 0,
    [ground, stripe] = wallpapers[room % wallpapers.length];
  // As in architecturePieces: timber outside shows its boards.
  if (b.kind === "wood" && a.exterior !== undefined) return { surface: "wood", tint: p.wood };
  if (a.ruin && a.exterior !== side) {
    if (!a.wallRow) return { surface: "plaster", tint: papered ? stripe : "#8e8470" };
    if (papered) return { surface: p.wallSurface === "brick" ? "fabric" : "plaster", tint: ground };
  }
  return { surface: p.wallSurface ?? "limewash", tint: p.wall };
}

// These pieces merge by material into a handful of meshes per structural
// object. They add no colliders, per-frame work or independently alive debris.
export function architecturePieces(b: Box, stage: number): ArchitecturePiece[] {
  const pieces: ArchitecturePiece[] = [],
    { w, h, d } = b,
    a = b.architecture,
    p = architecturePalette(a?.style ?? a?.building ?? ""),
    seed = variant(b.id ?? "");
  const add = (
    name: string,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    tint: string,
    surface: ArchitectureSurface = "wood",
    rotation = 0,
    chipped = false,
  ) => {
    if (Math.min(sx, sy, sz) <= 0) return;
    pieces.push({ name, at: [x, y - h / 2, z], size: [sx, sy, sz], tint, surface, rotation, chipped });
  };
  if (cityFeature(a?.feature)) return cityPieces(b, p);
  if (!a && b.rubbleStyle) {
    // A house's rubble (src/kit-ruin.ts): its own brick, plaster and roof
    // tile in a lumpy heap that rises to the middle, inside the collision envelope.
    const s = architecturePalette(b.rubbleStyle),
      brick = s.wallSurface === "brick";
    let r = dressing(b.id ?? "") || 1;
    const rand = () => (r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296;
    const dust = brick ? "#7f6153" : "#9e9684",
      mortar = brick ? "#9d907c" : "#b0a895";
    add("rubble base", 0, h * 0.12, 0, w * 0.96, h * 0.24, d * 0.94, dust, "plaster", 0, true);
    for (let k = 0; k < 14; k++) {
      const t = Math.sqrt(rand()),
        angle = rand() * Math.PI * 2,
        x = Math.cos(angle) * t * w * 0.4,
        z = Math.sin(angle) * t * d * 0.4;
      const sx = 0.22 + rand() * 0.4,
        sz = 0.2 + rand() * 0.35,
        sy = Math.min(h * 0.5, 0.1 + rand() * 0.24),
        cap = h * (1 - t * 0.7);
      const y = Math.max(sy / 2, Math.min(cap - sy / 2, h * 0.2 + (1 - t) * h * 0.55));
      const small = sx < 0.34,
        tint = k % 3 === 0 ? mortar : k % 3 === 1 ? dust : brick ? s.wall : "#c3bba6";
      add(
        small && brick ? "broken brickwork" : "masonry lump",
        x,
        y,
        z,
        sx,
        sy,
        sz,
        tint,
        small && brick ? "brick" : "plaster",
        (rand() - 0.5) * 0.7,
        true,
      );
    }
    for (let k = 0; k < 6; k++) {
      const x = (rand() - 0.5) * w * 0.8,
        z = (rand() - 0.5) * d * 0.8,
        t = Math.hypot(x / w, z / d) * 2;
      add(
        brick ? "loose brick" : "chalk block",
        x,
        Math.max(0.04, h * (1 - t * 0.7) * 0.75),
        z,
        0.26,
        0.08,
        0.13,
        brick ? "#9c6a52" : "#bdb5a0",
        brick ? "brick" : "plaster",
        (rand() - 0.5) * 0.6,
        true,
      );
    }
    for (let k = 0; k < 3; k++)
      add(
        "broken roof tiles",
        (rand() - 0.5) * w * 0.6,
        h * (0.4 + k * 0.15),
        (rand() - 0.5) * d * 0.6,
        0.32,
        0.025,
        0.24,
        s.roof,
        s.roofSurface,
        (rand() - 0.5) * 0.6,
        true,
      );
    add(
      "fallen plaster slab",
      (rand() - 0.5) * w * 0.4,
      h * 0.45,
      (rand() - 0.5) * d * 0.4,
      0.46,
      0.045,
      0.36,
      "#bfb6a1",
      "plaster",
      (rand() - 0.5) * 0.5,
      true,
    );
    const tilt = Math.min(0.35, Math.asin(Math.min(1, (h * 0.35) / (w * 0.45))));
    add(
      "splintered roof beam",
      (rand() - 0.5) * w * 0.15,
      h * 0.55,
      (rand() - 0.5) * d * 0.3,
      w * 0.9,
      0.12,
      0.12,
      "#5d4631",
      "wood",
      rand() < 0.5 ? tilt : -tilt,
      true,
    );
    return pieces;
  }
  if (!a) {
    // Low, stable rubble envelopes with irregular stones, broken brick and
    // one splintered beam, instead of a solid gray cube and rectangular cap.
    for (let i = 0; i < 8; i++) {
      const x = ((i % 3) - 1) * w * 0.24,
        z = (Math.floor(i / 3) - 1) * d * 0.24;
      const sy = h * (i < 3 ? 0.65 : 0.35),
        sx = w * (i < 3 ? 0.56 : 0.28),
        sz = d * (i < 3 ? 0.58 : 0.28);
      add(
        i % 3 ? "broken masonry" : "plaster fragment",
        x,
        sy / 2 + (i < 3 ? 0 : h * 0.52),
        z,
        sx,
        sy,
        sz,
        i % 3 ? "#a38c72" : "#c5b89e",
        i % 3 ? "stone" : "plaster",
        (i + seed) % 2 ? 0.1 : -0.12,
        true,
      );
    }
    add("splintered joist", 0, h * 0.76, 0, w * 0.78, 0.08, d * 0.12, "#69513a", "wood", 0.12, true);
    return pieces;
  }
  if (a.feature === "barricade") {
    for (let i = 0; i < 4; i++)
      add(
        "weathered barricade plank",
        ((i % 2) - 0.5) * 0.14,
        h * (0.14 + i * 0.235),
        0,
        w * (1 - 0.065 * i),
        h * 0.205,
        d * 0.28,
        i % 2 ? "#66513d" : "#806650",
        "wood",
        (i - 1.5) * 0.023,
        true,
      );
    for (const side of [-1, 1])
      add("barricade upright", side * w * 0.3, h * 0.49, d * 0.21, 0.16, h * 0.96, 0.18, "#66503b", "wood", side * 0.055, true);
    return pieces;
  }
  const wall = a.part === "wall",
    alongX = w > d;
  const holes = wall ? (a.holes ?? []) : [];
  // A blast's ragged hole (src/wall-holes.ts): what's left of a run along
  // the wall at heights v0..v1, as [from, to] spans; null where no hole reaches.
  const spared = (u0: number, u1: number, v0: number, v1: number) => {
    const cut: [number, number][] = [];
    for (const hole of holes)
      for (const v of [v0, (v0 + v1) / 2, v1]) {
        const c = holeChord(hole, v);
        if (c) cut.push(c);
      }
    if (!cut.length) return null;
    cut.sort((p, q) => p[0] - q[0]);
    const out: [number, number][] = [];
    let at = u0;
    for (const [from, to] of cut) {
      if (from > at) out.push([at, Math.min(from, u1)]);
      at = Math.max(at, to);
      if (at >= u1) break;
    }
    if (at < u1) out.push([at, u1]);
    return out.filter(([p, q]) => q - p > 0.03);
  };
  const face = (
    name: string,
    u: number,
    y: number,
    side: number,
    su: number,
    sy: number,
    depth: number,
    tint: string,
    surface: ArchitectureSurface = "wood",
    chipped = false,
  ) => {
    const put = (u: number, su: number) =>
      add(
        name,
        alongX ? u : side * (w / 2 + depth / 2),
        y,
        alongX ? side * (d / 2 + depth / 2) : u,
        alongX ? su : depth,
        sy,
        alongX ? depth : su,
        tint,
        surface,
        0,
        chipped,
      );
    if (!holes.length) return put(u, su);
    // Dressing over a hole: a low band (plinth, cornice) keeps the spans either
    // side; anything taller that the hole reaches goes with the brick.
    const spans = spared(u - su / 2, u + su / 2, y - sy / 2, y + sy / 2);
    if (!spans) return put(u, su);
    if (sy > 0.4) return;
    for (const [p, q] of spans) put((p + q) / 2, q - p);
  };
  // The wall itself, broken through by its holes: courses of brick about
  // 0.11 m deep, each stopping where the hole's edge crosses it, a little
  // short or long like broken brickwork, solid above and below.
  const panel = (name: string, tint: string, surface: ArchitectureSurface) => {
    if (!holes.length) return add(name, 0, h / 2, 0, w, h, d, tint, surface);
    const length = alongX ? w : d,
      lo = Math.max(0, Math.min(...holes.map((q) => q.v - q.r * 1.25))),
      hi = Math.min(h, Math.max(...holes.map((q) => q.v + q.r * 1.25)));
    const block = (u0: number, u1: number, v0: number, v1: number, label = name) => {
      const u = (u0 + u1) / 2,
        su = u1 - u0;
      if (su > 0.02 && v1 - v0 > 0.01)
        add(label, alongX ? u : 0, (v0 + v1) / 2, alongX ? 0 : u, alongX ? su : w, v1 - v0, alongX ? d : su, tint, surface);
    };
    if (lo >= hi) return add(name, 0, h / 2, 0, w, h, d, tint, surface);
    block(-length / 2, length / 2, 0, lo);
    block(-length / 2, length / 2, hi, h);
    const courses = Math.max(1, Math.round((hi - lo) / 0.11)),
      step = (hi - lo) / courses;
    for (let i = 0; i < courses; i++) {
      const v0 = lo + i * step,
        v1 = v0 + step,
        spans = spared(-length / 2, length / 2, v0, v1);
      if (!spans) {
        block(-length / 2, length / 2, v0, v1);
        continue;
      }
      spans.forEach(([p, q], k) => {
        // Broken ends: each course stops a brick-length short or long at random.
        const jag = (n: number) => (((holes[0].s >>> ((i * 5 + k * 3 + n) % 23)) & 7) / 7 - 0.5) * 0.12;
        const from = p <= -length / 2 + 1e-6 ? p : Math.max(-length / 2, p + jag(0)),
          to = q >= length / 2 - 1e-6 ? q : Math.min(length / 2, q + jag(1));
        block(from, to, v0, v1, "broken brickwork course");
      });
    }
  };
  // The inside of a ruined house's wall: the paper the family hung, what
  // they left on it, and what the soldiers who sheltered there since added.
  const ruinWall = (side: number, length: number) => {
    const room = roomOf(b, side),
      own = dressing((b.id ?? "") + ":" + side);
    const paper = wallpapers[room % wallpapers.length],
      papered = a.level > 0 || room % 3 !== 0;
    if (a.wallRow === 0) {
      face("painted dado", 0, h / 2 + 0.07, side, length, h - 0.2, 0.004, papered ? paper[1] : "#8e8470", "plaster");
      face("dado rail", 0, h - 0.035, side, length, 0.05, 0.02, p.wood);
      return;
    }
    // Five materials at most per piece: limewashed walls already show brick where chipped.
    const paperSurface = p.wallSurface === "brick" ? "fabric" : "plaster";
    if (papered) {
      face("faded wallpaper", 0, h / 2, side, length, h, 0.004, paper[0], paperSurface);
      const stripes = Math.max(1, Math.round(length / 0.5));
      for (let k = 0; k < stripes; k++) {
        const u = -length / 2 + ((k + 0.5) * length) / stripes;
        face("wallpaper stripe", u - 0.09, h / 2, side, 0.03, h, 0.006, paper[1], paperSurface);
        face("wallpaper stripe", u + 0.09, h / 2, side, 0.03, h, 0.006, paper[1], paperSurface);
        // A small printed sprig between each pair of stripes.
        for (let y = 0.3; y < h - 0.1; y += 0.45)
          face("wallpaper sprig", u, y + (k % 2) * 0.22, side, 0.06, 0.06, 0.007, paper[1], paperSurface);
      }
    }
    if (own % 3 === 0)
      face(
        "torn wallpaper",
        (((own >>> 4) % 5) - 2) * length * 0.12,
        h * 0.45,
        side,
        Math.min(0.6, length * 0.35),
        Math.min(0.45, h * 0.4),
        0.008,
        "#b4a487",
        "plaster",
        true,
      );
    if (a.wallRow === 1 && length >= 1.2) {
      const u = (((own >>> 8) % 3) - 1) * length * 0.22,
        kind = (own >>> 11) % 9;
      if (kind === 0 || kind === 1) {
        // A framed print; on a wall along x it may hang askew.
        const before = pieces.length;
        face("picture frame", u, h * 0.55, side, 0.5, 0.4, 0.025, "#4a3a2a");
        face("faded print", u, h * 0.55, side, 0.4, 0.3, 0.03, ["#5f5443", "#4f5a4a", "#6d5a45"][own % 3], "plaster");
        if (kind === 1 && alongX && pieces.length === before + 2) pieces[before].rotation = pieces[before + 1].rotation = 0.12;
      } else if (kind === 2) {
        face("wooden crucifix upright", u, h * 0.58, side, 0.05, 0.42, 0.03, "#4e3c2b");
        face("wooden crucifix arm", u, h * 0.66, side, 0.24, 0.05, 0.03, "#4e3c2b");
      } else if (kind === 3) {
        face("calendar", u, h * 0.5, side, 0.3, 0.42, 0.012, "#ddd3b8", "plaster");
        for (let k = 0; k < 4; k++) face("calendar rows", u, h * (0.42 + k * 0.04), side, 0.22, 0.012, 0.016, "#7b6f5c", "plaster");
      } else if (kind === 4) {
        // Tally marks chalked by men waiting out a bombardment.
        for (let k = 0; k < 4; k++) face("chalk tally", u - 0.12 + k * 0.07, h * 0.5, side, 0.018, 0.24, 0.008, "#e9e5d8", "plaster");
        face("chalk tally", u - 0.015, h * 0.5, side, 0.32, 0.018, 0.008, "#e9e5d8", "plaster");
      } else if (kind === 5) face("coat peg rail", u, h * 0.72, side, 0.8, 0.06, 0.04, p.wood);
    }
    if (a.wallRow === 2 && papered && own % 4 === 1)
      face(
        "soot from a fire",
        (((own >>> 6) % 3) - 1) * length * 0.25,
        h * 0.55,
        side,
        Math.min(0.9, length * 0.5),
        h * 0.9,
        0.006,
        "#4d463d",
        "plaster",
      );
    // Joist pockets where the floor or roof above was carried, its beams burnt off.
    if (a.brokenTop && a.wallRow === 2 && (a.exterior !== undefined || a.bearing))
      for (const u of [-length * 0.25, length * 0.25])
        face("charred joist stub", u, h - 0.12, side, 0.12, 0.16, 0.3, "#3b3129", "wood", true);
  };
  // A ruined room's floor: fallen plaster and brick, and the household's and
  // the soldiers' leavings. All of it lies low, so it never looks like cover.
  const ruinFloor = (top: number) => {
    const r = dressing(b.id ?? ""),
      at = (k: number, s: number) => (((r >>> (k % 27)) & 15) / 15 - 0.5) * s;
    add("fallen plaster dust", at(0, w * 0.4), top + 0.006, at(4, d * 0.4), w * 0.38, 0.012, d * 0.3, "#b3a993", "plaster");
    for (let k = 0; k < 3; k++)
      add(
        "loose brick",
        at(k * 3 + 1, w * 0.7),
        top + 0.035,
        at(k * 3 + 2, d * 0.7),
        0.22,
        0.07,
        0.11,
        "#9c6a52",
        "brick",
        (k - 1) * 0.12,
        true,
      );
    const x = at(8, w * 0.45),
      z = at(12, d * 0.45),
      y = top;
    switch (r % 8) {
      case 0: // A broken chair on its side.
        add("broken chair seat", x, y + 0.2, z, 0.42, 0.05, 0.42, p.wood, "wood", 1.25);
        for (const dz of [-0.17, 0.17]) add("broken chair leg", x + 0.12, y + 0.03, z + dz, 0.42, 0.05, 0.05, p.wood, "wood", 0.1, true);
        add("broken chair back", x - 0.25, y + 0.04, z, 0.5, 0.06, 0.4, "#a58c65", "wood", 0.05, true);
        break;
      case 1: // Where a man slept: straw and a folded blanket.
        add("straw bedding", x, y + 0.025, z, 1.6, 0.05, 0.75, "#b7a178", "fabric");
        add("folded army blanket", x + 0.45, y + 0.1, z, 0.55, 0.11, 0.5, "#5e6352", "fabric");
        break;
      case 2: // A small-arms ammunition box and empty ration tins.
        add("ammunition box", x, y + 0.14, z, 0.62, 0.28, 0.3, "#5b5034", "wood");
        add("ammunition box lid", x + 0.05, y + 0.29, z, 0.6, 0.03, 0.29, "#4a412b", "wood", 0.04);
        for (let k = 0; k < 3; k++) {
          add("empty ration tin", x - 0.5 + k * 0.14, y + 0.055, z + 0.3 - (k % 2) * 0.12, 0.09, 0.11, 0.09, "#7d8078", "plaster");
          pieces[pieces.length - 1].shape = "cylinder";
        }
        break;
      case 3: // Smashed crockery and a jug on its side.
        for (let k = 0; k < 4; k++)
          add(
            "crockery shard",
            x + (k - 1.5) * 0.16,
            y + 0.008,
            z + ((k % 2) - 0.5) * 0.18,
            0.12,
            0.014,
            0.09,
            "#e2dccb",
            "plaster",
            0,
            true,
          );
        add("jug on its side", x + 0.35, y + 0.09, z - 0.1, 0.16, 0.18, 0.16, "#a98c67", "plaster", Math.PI / 2);
        pieces[pieces.length - 1].shape = "cylinder";
        break;
      case 4: // Letters, a ledger and a prayer book.
        for (let k = 0; k < 5; k++)
          add("scattered paper", x + (k - 2) * 0.19, y + 0.004, z + (((k * 7) % 3) - 1) * 0.16, 0.21, 0.005, 0.29, "#e8e1cc", "plaster");
        add("ledger", x + 0.5, y + 0.03, z, 0.24, 0.05, 0.32, "#6b4f3c", "fabric");
        add("prayer book", x - 0.5, y + 0.02, z + 0.1, 0.12, 0.035, 0.17, "#2f2d2a", "fabric");
        break;
      case 5: // A family photograph fallen from the wall.
        add("fallen picture frame", x, y + 0.015, z, 0.5, 0.03, 0.4, "#4a3a2a", "wood");
        add("fallen photograph", x, y + 0.032, z, 0.36, 0.005, 0.27, "#8f8a7a", "plaster");
        break;
      case 6: // A crate for a table, a candle stub on it.
        add("upturned crate", x, y + 0.18, z, 0.42, 0.36, 0.42, "#6a5a3e", "wood");
        add("candle stub", x + 0.08, y + 0.41, z, 0.05, 0.1, 0.05, "#efe8d2", "plaster");
        pieces[pieces.length - 1].shape = "cylinder";
        add("spilt candle wax", x + 0.08, y + 0.362, z, 0.14, 0.004, 0.12, "#e6dfc6", "plaster");
        break;
      case 7: // Empty bottles.
        for (let k = 0; k < 2; k++) add("empty wine bottle", x + k * 0.2, y + 0.04, z + k * 0.12, 0.28, 0.075, 0.075, "#3d4a3a", "plaster");
        break;
    }
  };
  if (wall) {
    // A mansard slope is slate over timber; it keeps only its dormer framing.
    const slate = !!a.mansard;
    // Timber facades read as planks; interior timber stays lath and plaster.
    const planks = b.kind === "wood" && a.exterior !== undefined && !slate;
    if (slate) add("slate mansard slope", 0, h / 2, 0, w, h, d, p.roof, p.roofSurface);
    else if (planks) panel("weathered plank wall", p.wood, "wood");
    else if (p.wallSurface === "brick") panel("brick wall panel", p.wall, "brick");
    else if (p.wallSurface === "iron") panel("riveted iron girder", p.wall, "iron");
    else panel("limewashed masonry panel", p.wall, "limewash");
    // A small piece can lie wholly inside its holes: nothing of it is left to draw.
    if (pieces.length) pieces[pieces.length - 1].topSlope = a.gableSlope;
    for (const side of [-1, 1]) {
      const outside = a.exterior === side,
        length = alongX ? w : d,
        span = a.openingWidth ?? length;
      if (slate) {
        if (a.opening === "window" && h <= 1.01)
          for (const edge of [-1, 1]) face("dormer cheek", edge * (length / 2 - 0.055), h + 0.625, side, 0.09, 1.25, 0.055, p.wood);
        if (a.opening === "window" && h > 1.01) face("dormer head", 0, 0.065, side, span + 0.06, 0.13, 0.055, p.wood);
        continue;
      }
      // The brick over a hole (src/wall-presets.ts) has no foot of its own.
      if (a.wallRow === 0 && !(a.preset && h < 0.5)) {
        if (outside) face("weathered stone plinth", 0, 0.16, side, length, 0.32, 0.025, p.trim, a.level ? "plaster" : "stone");
        else face("interior skirting", 0, 0.065, side, length, 0.13, 0.025, p.wood);
      }
      if (a.opening === "window") {
        if (h <= 1.01) {
          face("projecting stone sill", 0, h - 0.055, side, length + 0.08, 0.11, 0.09, p.trim, "plaster");
          for (const edge of [-1, 1]) face("painted window jamb", edge * (length / 2 - 0.055), h + 0.625, side, 0.09, 1.25, 0.055, p.wood);
        } else {
          face("window head moulding", 0, 0.065, side, span + 0.06, 0.13, 0.055, p.trim, "plaster");
          if (outside && ["manor", "hall"].includes(a.building))
            face("window keystone", 0, 0.14, side, 0.2, 0.28, 0.075, "#c9bda2", "plaster");
        }
      }
      if (a.opening === "door") {
        face("entrance lintel", 0, 0.09, side, span + 0.08, 0.18, 0.085, p.trim, "plaster");
        for (const edge of [-1, 1]) face("entrance surround", edge * (span / 2 - 0.04), -1.03, side, 0.13, 2.2, 0.06, p.trim, "plaster");
      }
      if (a.corner && outside) {
        if (a.building === "inn" || a.building === "stable")
          face("exterior timber upright", a.corner * (length / 2 - 0.08), h / 2, side, 0.16, h, 0.055, p.wood);
        else
          for (let y = 0.16; y < h; y += 0.34)
            face("dressed corner stone", a.corner * (length / 2 - 0.15), y, side, 0.3, 0.29, 0.04, p.trim, "stone");
      }
      if (a.wallRow === 2 && outside && !a.brokenTop)
        face(
          "story cornice",
          0,
          h - 0.055,
          side,
          length,
          0.11,
          0.07,
          a.building === "inn" ? p.wood : p.trim,
          a.building === "inn" ? "wood" : "plaster",
        );
      if (a.preset) continue;
      if (outside && a.wallRow === 0 && seed % 2 === 0)
        face("worn limewash edge", length * 0.22, 0.37, side, length * 0.26, 0.15, 0.006, "#a69e84", "limewash", true);
      if (a.ruin && !planks && a.exterior !== side) ruinWall(side, length);
      if (stage && !planks)
        for (let i = 0; i < 2; i++) {
          const length = alongX ? w : d,
            sy = Math.min(h * 0.8, 0.95) * (i ? 0.55 : 0.9),
            su = Math.min(length * 0.6, 1.15) * (i ? 0.6 : 1),
            u = (((seed + i * 2 + (side > 0 ? 1 : 0)) % 3) - 1) * (length - su) * 0.36,
            y = Math.max(sy / 2, Math.min(h - sy / 2, h * (0.24 + i * 0.4 + ((seed * 5 + i * 3) % 4) * 0.05)));
          // Pale lime round the edge of the piece that fell, and brick inside it.
          const bare = p.wallSurface === "brick" ? "#b09a8c" : "#a88a7a",
            before = pieces.length;
          face("broken plaster edge", u, y, side, su, sy, 0.012, p.wallSurface === "brick" ? "#7d675c" : "#efe9da", "brick");
          face("chipped plaster exposes brick", u, y - 0.012, side, su * 0.9, sy * 0.9, 0.018, bare, "brick");
          for (const piece of pieces.slice(before)) piece.shape = "flake";
        }
    }
    if (a.feature === "clock")
      for (const side of [-1, 1]) {
        // A tower's clock is read from the street.
        const s = (alongX ? w : d) > 4 ? 2.4 : 1;
        face("clock stone surround", 0, h * 0.53, side, 0.95 * s, 0.95 * s, 0.07, p.trim, "stone");
        face("clock face", 0, h * 0.53, side, 0.76 * s, 0.76 * s, 0.085, "#eee5ca", "plaster");
        face("clock vertical hand", 0, h * 0.53 + 0.13 * s, side, 0.035 * s, 0.27 * s, 0.095, "#394038", "iron");
        face("clock horizontal hand", 0.12 * s, h * 0.53, side, 0.28 * s, 0.035 * s, 0.095, "#394038", "iron");
      }
    if (a.sign)
      for (const side of a.signBothSides ? [-1, 1] : [a.exterior ?? -1]) {
        const length = alongX ? w : d;
        face("painted entrance sign", 0, signHeight(b), side, length - 0.1, 0.4, 0.055, p.wood);
      }
    if (a.sign && a.exterior !== undefined) {
      const side = a.exterior,
        length = alongX ? w : d;
      if (a.building === "school") {
        face("aid post enamel plaque", length / 2 + 0.33, -0.2, side, 0.48, 0.5, 0.055, "#e4ddc8", "iron");
        face("aid post cross vertical", length / 2 + 0.33, -0.2, side, 0.095, 0.35, 0.065, "#9e4c3c", "iron");
        face("aid post cross horizontal", length / 2 + 0.33, -0.2, side, 0.33, 0.095, 0.065, "#9e4c3c", "iron");
      }
      // Unlit lanterns give entrances scale without lights or per-frame work.
      const lanternY = b.landmark ? h * 0.12 : h * 0.45,
        // On the wall beside the door where the wall is that wide, else just past its end.
        jamb = a.openingWidth && length > a.openingWidth + 0.9 ? -a.openingWidth / 2 - 0.3 : -length / 2 - 0.2;
      face("entrance lantern bracket", jamb, lanternY + 0.25, side, 0.08, 0.07, 0.28, "#42483c", "iron");
      face("entrance lantern frame", jamb, lanternY, side, 0.19, 0.32, 0.18, "#42483c", "iron");
      face("entrance lantern glass", jamb, lanternY, side, 0.12, 0.22, 0.195, "#b7b59a", "iron");
    }
  } else if (a.part === "floor" || a.part === "ceiling" || a.part === "stair") {
    const paved = b.kind === "concrete";
    const ceiling = a.part === "ceiling";
    // The walls below reach the underside of the boards' top face: upper floor
    // tops share that plane, and flicker in doorways without this small lift.
    const lift = a.part === "floor" ? floorboardLift : 0;
    add(
      a.part,
      0,
      (h + lift) / 2,
      0,
      w,
      h + lift,
      d,
      paved ? "#c2b9a0" : ceiling ? "#e0d5bc" : "#a68a61",
      paved ? "stone" : ceiling ? "plaster" : "floorboards",
    );
    if (a.part !== "stair" && !paved) {
      for (const x of [-w * 0.28, w * 0.28]) add("exposed floor joist", x, -0.07, 0, 0.12, 0.14, d, "#6e543c");
      if (stage) add("splintered floor edge", w * 0.38, -0.02, d * 0.38, w * 0.24, 0.09, d * 0.18, "#c2a06f", "wood", 0.08, true);
    }
    if (a.ruin && a.part === "floor") ruinFloor(h + lift);
    if (a.part === "stair") {
      add("worn tread nosing", 0, h - 0.02, -d / 2 - 0.015, w, 0.055, 0.07, "#bb9968");
      for (const x of [-w * 0.46, w * 0.46]) add("stair runner", x, h / 2, 0, 0.09, h, d, "#5c4631");
    }
  } else if (a.part === "roof") {
    add("roof battens and decking", 0, h / 2, 0, w, h, d, "#72583e");
    for (const z of [-d * 0.3, d * 0.3]) add("exposed roof rafter", 0, -0.055, z, w, 0.11, 0.11, "#645039");
    if (a.eave) {
      add("timber fascia", a.eave * (w / 2 - 0.02), -0.035, 0, 0.09, 0.2, d, p.wood);
      add("iron rain gutter", a.eave * (w / 2 + 0.045), -0.005, 0, 0.09, 0.075, d, "#525e55", "iron");
    }
    if (a.feature === "bell") {
      for (const x of [-0.4, 0.4]) add("school bell post", x, h + 0.42, 0, 0.12, 0.85, 0.15, p.wood);
      add("bell shelter", 0, h + 0.9, 0, 1.1, 0.16, 0.95, p.roof, p.roofSurface);
      add("school bell", 0, h + 0.49, 0, 0.28, 0.35, 0.28, "#777255", "iron");
      pieces[pieces.length - 1].shape = "bell";
      add("bell clapper", 0, h + 0.27, 0, 0.055, 0.1, 0.055, "#514f39", "iron");
    }
  } else {
    if (!a.feature) {
      const corner = b.id?.includes("-corner-pier-");
      if (corner && b.kind === "masonry") {
        // The house's own wall turning its corner, with dressed stones long
        // and short up it; a ruin has lost some of them.
        const brick = p.wallSurface === "brick",
          hash = dressing(b.id ?? ""),
          courses = Math.max(1, Math.round(h / 0.34)),
          high = h / courses;
        add("corner of the wall", 0, h / 2, 0, w - 0.03, h, d - 0.03, p.wall, brick ? "brick" : "limewash");
        for (let i = 0; i < courses; i++) {
          if (a.ruin && ((hash >>> (i % 25)) & 7) === 0) continue;
          const y = (i + 0.5) * high;
          add("dressed corner stone", 0, y, 0, i % 2 ? w : w * 0.66, high - 0.025, i % 2 ? d * 0.66 : d, p.trim, "stone");
        }
        return pieces;
      }
      const chimney = b.id?.includes("chimney"),
        surface = chimney ? "brick" : b.kind === "wood" ? "wood" : "stone";
      add(chimney ? "brick chimney" : "porch pier", 0, h / 2, 0, w, h, d, p.trim, surface);
      if (!a.ruin) add(chimney ? "chimney crown" : "pier capital", 0, h - 0.05, 0, w + 0.1, 0.1, d + 0.1, p.trim, "stone");
      if (chimney) add("dark chimney flue", 0, h + 0.008, 0, w * 0.62, 0.018, d * 0.62, "#34332b", "iron");
      if (chimney && !a.ruin)
        for (const k of [-0.24, 0.24]) {
          add("chimney pot", w > d ? w * k : 0, h + 0.2, w > d ? 0 : d * k, 0.24, 0.42, 0.24, "#a8674c", "plaster");
          pieces[pieces.length - 1].shape = "cylinder";
        }
      if (!chimney) add("pier plinth", 0, 0.075, 0, w + 0.1, 0.15, d + 0.1, p.trim, "stone");
      return pieces;
    }
    const f = a.feature ?? "cupboard";
    if (f === "tricolour") {
      // Belgium's black, yellow and red in vertical bands, black at the hoist.
      for (const [k, tint] of ["#1d1c1a", "#e9b92c", "#c3262c"].entries())
        add("flag band", 0, h / 2, ((k - 1) * d) / 3, w, h, d / 3, tint, "plaster");
      return pieces;
    }
    if (f === "oven" || f === "hearth") {
      add("brick hearth", 0, h / 2, 0, w, h, d, "#b09678", "brick");
      add("dark firebox", 0, h * 0.39, -d / 2 - 0.012, w * 0.56, h * 0.5, 0.025, "#34332b", "iron");
      add("stone mantel", 0, h * 0.92, 0, w + 0.09, h * 0.13, d + 0.06, p.trim, "stone");
      if (f === "oven") add("oven iron door", 0, h * 0.37, -d / 2 - 0.03, w * 0.36, h * 0.28, 0.025, "#515249", "iron");
    } else if (f === "bed") {
      add("bed frame", 0, h * 0.22, 0, w, h * 0.35, d, p.wood);
      add("folded blanket", 0, h * 0.58, d * 0.08, w * 0.93, h * 0.36, d * 0.72, "#8a8c76", "fabric");
      add("pillow", 0, h * 0.62, -d * 0.36, w * 0.75, h * 0.26, d * 0.2, "#ddd4bb", "fabric");
      for (const z of [-d * 0.46, d * 0.46]) add("bed end", 0, h * 0.42, z, w, h * 0.84, 0.09, p.wood);
    } else if (f === "chair") {
      add("chair seat", 0, h * 0.48, 0, w, 0.075, d, p.wood, "floorboards");
      for (const x of [-w * 0.39, w * 0.39])
        for (const z of [-d * 0.37, d * 0.37]) add("chair leg", x, h * 0.23, z, 0.065, h * 0.46, 0.065, p.wood);
      for (const x of [-w * 0.39, w * 0.39]) add("chair back upright", x, h * 0.71, d * 0.38, 0.065, h * 0.58, 0.065, p.wood);
      for (const y of [0.7, 0.91]) add("chair back slat", 0, h * y, d * 0.38, w, 0.085, 0.065, "#a58c65");
    } else if (f === "table" || f === "desk" || f === "workbench") {
      add("plank tabletop", 0, h - 0.055, 0, w, 0.11, d, "#a78a60", "floorboards");
      for (const x of [-w * 0.41, w * 0.41])
        for (const z of [-d * 0.37, d * 0.37]) add("table leg", x, h * 0.46, z, 0.11, h * 0.92, 0.11, p.wood);
      add("table apron", 0, h * 0.62, d * 0.38, w * 0.9, h * 0.45, 0.1, p.wood);
      if (f === "table") {
        add("earthenware jug", -w * 0.2, h + 0.11, 0, 0.15, 0.22, 0.15, "#a98c67", "stone");
        pieces[pieces.length - 1].shape = "bell";
        add("jug neck", -w * 0.2, h + 0.24, 0, 0.07, 0.06, 0.07, "#a98c67", "stone");
        pieces[pieces.length - 1].shape = "cylinder";
        add("ceramic plate", w * 0.21, h + 0.025, 0, 0.26, 0.035, 0.26, "#d3c8a5", "stone");
        pieces[pieces.length - 1].shape = "cylinder";
      } else
        add(
          f === "desk" ? "school exercise book" : "iron tools",
          -w * 0.2,
          h + 0.045,
          0,
          w * 0.22,
          0.09,
          d * 0.33,
          f === "workbench" ? "#62655c" : "#bcb69b",
          f === "workbench" ? "iron" : "fabric",
        );
    } else if (f === "stall") {
      add("stable manger", 0, h * 0.26, 0, w, h * 0.52, d, p.wood);
      add("straw in trough", 0, h * 0.54, 0, w * 0.82, 0.08, d * 0.72, "#b7a178", "fabric");
      for (const x of [-w * 0.45, w * 0.45]) add("stall upright", x, h * 0.5, d * 0.35, 0.12, h, 0.12, p.wood);
    } else {
      add("cabinet carcass", 0, h / 2, 0, w, h, d, p.wood);
      const shelves = f === "bookcase" ? 3 : 1;
      for (let row = 0; row < shelves; row++) {
        const y = (h * (row + 0.45)) / shelves;
        add("recessed cabinet shelf", 0, y, -d / 2 - 0.008, w * 0.9, (h * 0.7) / shelves, 0.025, "#3c352d");
        if (f === "bookcase")
          for (let book = 0; book < 6; book++)
            add(
              "individual book spine",
              w * (book - 2.5) * 0.135,
              y,
              -d / 2 - 0.026,
              w * 0.1,
              (h * 0.54) / shelves,
              0.035,
              ["#866754", "#677464", "#a08c67"][book % 3],
              "fabric",
            );
        else
          for (const side of [-1, 1]) {
            add("cabinet door", side * w * 0.235, h * 0.48, -d / 2 - 0.025, w * 0.44, h * 0.8, 0.04, "#8b7150");
            add("cabinet brass pull", side * w * 0.06, h * 0.48, -d / 2 - 0.055, 0.035, 0.09, 0.035, "#aa9770", "iron");
          }
      }
      add("countertop and crown", 0, h - 0.025, 0, w + 0.06, 0.08, d + 0.04, "#b29974", "floorboards");
      if (f === "counter") add("inn counter rail", 0, h * 0.23, -d / 2 - 0.08, w * 0.94, 0.055, 0.055, "#6b6750", "iron");
    }
    if (a.ruin) {
      // A year of plaster and brick fallen from the ceiling that went.
      const r = dressing(b.id ?? "");
      add(
        "plaster fallen on furniture",
        ((r % 3) - 1) * w * 0.18,
        h + 0.03,
        (((r >>> 3) % 3) - 1) * d * 0.15,
        w * 0.5,
        0.06,
        d * 0.42,
        "#b8ae98",
        "plaster",
        0,
        true,
      );
      add(
        "loose brick",
        (((r >>> 6) % 3) - 1) * w * 0.25,
        h + 0.04,
        (((r >>> 9) % 3) - 1) * d * 0.2,
        0.22,
        0.07,
        0.11,
        "#9c6a52",
        "brick",
        0.15,
        true,
      );
    }
    if (stage) add("splintered furnishing", 0, h * 0.78, -d * 0.45, w * 0.67, 0.06, 0.08, "#c4a174", "wood", 0.13, true);
  }
  return pieces;
}

/** `ends`: what stands past each end of a ruined wall (wallEnds, src/broken-masonry.ts). */
export function architectureGeometry(b: Box, stage: number, ends?: WallEnds): ArchitectureMesh[] {
  const groups = new Map<ArchitectureSurface, ArchitectureMesh>();
  const boxFaces = [
    [1, 0, 3, 2],
    [4, 5, 6, 7],
    [5, 1, 2, 6],
    [0, 4, 7, 3],
    [3, 7, 6, 2],
    [0, 1, 5, 4],
  ];
  const sheet = (surface: ArchitectureSurface) => {
    let mesh = groups.get(surface);
    if (!mesh) groups.set(surface, (mesh = { surface, positions: [], normals: [], uvs: [], colors: [], indices: [] }));
    return mesh;
  };
  const a = b.architecture,
    walling = a?.part === "wall" || (a?.part === "detail" && !a.feature),
    alongX = b.w > b.d,
    middle = (b.baseY ?? 0) + b.h / 2,
    foot = !a?.wallRow && !a?.level ? -b.h / 2 : -Infinity;
  const outer = a?.exterior ?? -1,
    shaped = !!a?.preset && drawPreset(b, { face: wallPaint(b, outer), inside: wallPaint(b, -outer) }, sheet),
    // What drawPreset has a far shape for. The rest of the piece is drawn the same from anywhere.
    near = new Map([...groups.values()].map((m) => [m, m.indices.length]));
  for (const piece of architecturePieces(b, stage)) {
    if (shaped && / (panel|plank wall)$/.test(piece.name)) continue;
    const mesh = sheet(piece.surface);
    // Brick and limewash run on from piece to piece and weather by the metre.
    const laid = walling && !piece.rotation && !piece.shape && (piece.surface === "brick" || piece.surface === "limewash");
    const [w, h, d] = piece.size.map((n) => n / 2),
      [x, y, z] = piece.at,
      angle = piece.rotation ?? 0;
    let corners: Point[] = [
        [-w, -h, -d],
        [w, -h, -d],
        [w, h, -d],
        [-w, h, -d],
        [-w, -h, d],
        [w, -h, d],
        [w, h, d],
        [-w, h, d],
      ],
      faces = boxFaces;
    if (piece.shape === "flake") {
      // Only the ragged outer face; it lies flat on the wall.
      const outline = flakeOutline(Math.round((b.x + piece.at[0]) * 31 + (b.z + piece.at[2]) * 57 + (middle + piece.at[1]) * 17)),
        thin = piece.size[0] < piece.size[2] ? 0 : 2,
        out = Math.sign(piece.at[thin]) || 1;
      corners = outline.map(([u, v]) => (thin ? [u * w, v * h, out * d] : [out * w, v * h, u * d]));
      if (out > 0 !== !!thin) corners.reverse();
      faces = corners.slice(2).map((_, i) => [0, i + 1, i + 2]);
    } else if (piece.shape) {
      const sides = piece.shape === "cone" ? 8 : 12;
      corners = Array.from({ length: sides * 2 }, (_, i) => {
        const angle = ((i % sides) / sides) * Math.PI * 2,
          radius = i < sides || piece.shape === "cylinder" ? 1 : piece.shape === "cone" ? 0.01 : 0.45;
        return [Math.cos(angle) * w * radius, i < sides ? -h : h, Math.sin(angle) * d * radius];
      });
      corners.push([0, h, 0], [0, -h, 0]);
      faces = [];
      for (let i = 0; i < sides; i++) {
        const next = (i + 1) % sides;
        faces.push([i + sides, next + sides, next, i], [sides * 2, next + sides, i + sides], [sides * 2 + 1, i, next]);
      }
    }
    const pts = corners.map(([a, c, e], i) => {
      if (c > 0 && piece.topSlope !== undefined) c += a * piece.topSlope - Math.abs(piece.topSlope) * w;
      if (piece.chipped) {
        a *= 0.82 + (i % 3) * 0.075;
        c *= 0.8 + ((i + 2) % 3) * 0.085;
        e *= 0.86 + (i % 2) * 0.1;
      }
      return [x + a * Math.cos(angle) - c * Math.sin(angle), y + a * Math.sin(angle) + c * Math.cos(angle), z + e] as Point;
    });
    const tint = [1, 3, 5].map((i) => parseInt(piece.tint.slice(i, i + 2), 16) / 255);
    const flake = piece.shape === "flake";
    const quads =
      laid && piece.topSlope === undefined
        ? faces.flatMap((face) => panes(face.map((i) => pts[i])))
        : faces.map((f) => f.map((i) => pts[i]));
    for (const q of quads) {
      const [q0, q1] = q,
        q3 = q[q.length - 1],
        ux = q1[0] - q0[0],
        uy = q1[1] - q0[1],
        uz = q1[2] - q0[2],
        vx = q3[0] - q0[0],
        vy = q3[1] - q0[1],
        vz = q3[2] - q0[2],
        nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx,
        length = Math.hypot(nx, ny, nz);
      const start = mesh.positions.length / 3,
        // A flake or a pock on a wall: the wall casts for it.
        fine = walling && (q.length === 4 ? length : length / 2) < fineArea,
        us = Math.hypot(ux, uy, uz) * 0.625,
        vs = Math.hypot(vx, vy, vz) * 0.625;
      for (const point of q) {
        mesh.positions.push(point[0], point[1], point[2]);
        mesh.normals.push(nx / length, ny / length, nz / length);
        const light =
          walling && piece.surface !== "wood" ? wallWeather(alongX ? b.x + point[0] : b.z + point[2], middle + point[1], middle + foot) : 1;
        mesh.colors.push(Math.min(1, tint[0] * light), Math.min(1, tint[1] * light), Math.min(1, tint[2] * light), fine ? fineFace : 1);
      }
      if (laid || flake) {
        const up = Math.abs(ny) / length > 0.7,
          across = Math.abs(nx) > Math.abs(nz);
        for (const [px, py, pz] of q)
          mesh.uvs.push(((across && !up ? b.z + pz : b.x + px) * 0.625) % 64, ((up ? b.z + pz : middle + py) * 0.625) % 64);
        for (let i = 1; i + 1 < q.length; i++) mesh.indices.push(start, start + i, start + i + 1);
      } else if (q.length === 4) {
        mesh.uvs.push(0, 0, us, 0, us, vs, 0, vs);
        mesh.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
      } else {
        mesh.uvs.push(0, 0, us, 0, 0, vs);
        mesh.indices.push(start, start + 1, start + 2);
      }
    }
  }
  if (a?.part === "roof") laySlates(b, architecturePalette(a.style ?? a.building), sheet, stage);
  if (a?.part === "wall" && !a.preset) dressWall(b, architecturePalette(a.style ?? a.building), sheet, stage);
  if (ends?.open) tornEdges(b, ends.open, sheet, a?.tint ?? "#8f7a5c");
  if (a?.ruin && walling && b.kind === "masonry") breakWall(b, sheet, ends);
  for (const [mesh, count] of near) mesh.far?.push(...mesh.indices.slice(count));
  return [...groups.values()].filter((m) => m.indices.length);
}
// A big face in panes of a metre or so, for its weathering to show on.
function panes(q: Point[]): Point[][] {
  const span = (i: number, j: number) => Math.hypot(q[i][0] - q[j][0], q[i][1] - q[j][1], q[i][2] - q[j][2]),
    across = Math.max(1, Math.round(span(0, 1) / 1.1)),
    up = Math.max(1, Math.round(span(0, 3) / 1.1));
  if (across * up === 1 || span(0, 1) < 0.6 || span(0, 3) < 0.6) return [q];
  const at = (s: number, t: number) =>
    [0, 1, 2].map((k) => (q[0][k] * (1 - s) + q[1][k] * s) * (1 - t) + (q[3][k] * (1 - s) + q[2][k] * s) * t) as Point;
  const out: Point[][] = [];
  for (let i = 0; i < across; i++)
    for (let j = 0; j < up; j++)
      out.push([at(i / across, j / up), at((i + 1) / across, j / up), at((i + 1) / across, (j + 1) / up), at(i / across, (j + 1) / up)]);
  return out;
}
// What the shells left of a ruined house's wall (src/broken-masonry.ts).
function breakWall(b: Box, mesh: (surface: ArchitectureSurface) => ArchitectureMesh, ends?: WallEnds) {
  const a = b.architecture!,
    p = architecturePalette(a.style ?? a.building),
    brick = p.wallSurface === "brick",
    wall = { b, mesh, tint: p.wall, surface: brick ? "brick" : "limewash", ends } as const,
    // Under the lime these walls are brick too, and it shows where they broke.
    core = { ...wall, tint: brick ? p.wall : "#b3998a", surface: "brick" } as const;
  // Corners and chimney stacks end where they were shot off.
  if (a.part !== "wall") return brokenCrown(b.id?.includes("chimney") ? { ...core, tint: p.trim } : core);
  if (a.gableSlope !== undefined) return;
  if (a.brokenTop) brokenCrown(core);
  if (a.preset) return;
  if (!a.holes?.length) brokenEnds(core);
  if (a.exterior === undefined) return;
  if (a.wallRow === 0 && a.level === 0) brickSpill(core, a.exterior, "plaster");
  shrapnelPocks(
    brick ? wall : { ...core, tint: "#c9b3a4" },
    a.exterior,
    (u, y, r) => !a.holes?.some((q) => Math.hypot(q.u - u, q.v - y) < q.r * 1.3 + r),
  );
}
export const architectureKey = (b: Box, stage: number) =>
  JSON.stringify([
    b.w,
    b.h,
    b.d,
    b.kind,
    b.architecture,
    stage,
    variant(b.id ?? ""),
    b.rubbleStyle ?? null,
    b.architecture?.ruin || b.rubbleStyle ? dressing(b.id ?? "") : 0,
    // Plain blocks until its shape has come.
    b.architecture?.preset ? presetShapesHere() : 0,
    // Walls weather by where they stand.
    b.architecture && (b.architecture.part === "wall" || (b.architecture.part === "detail" && !b.architecture.feature))
      ? [b.x, b.z, b.baseY]
      : 0,
  ]);
