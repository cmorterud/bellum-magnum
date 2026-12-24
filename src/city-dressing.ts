import type { ArchitecturePiece, ArchitectureSurface } from "./architecture-geometry";
import type { Box } from "./map";

// What a Belgian town of 1914 adds to the house pieces of
// src/architecture-geometry.ts: painted fronts among the brick ones, spires,
// the belfry's bulbs, a tram, railway carriages, market stalls. Each is one
// box in the world; these are the shapes drawn in its place.

type Palette = { wall: string; trim: string; wood: string; roof: string; roofSurface: "slate" | "tiles"; wallSurface?: "brick" | "iron" };
const slate = { roof: "#5a6266", roofSurface: "slate" } as const,
  tiled = { roof: "#8a5442", roofSurface: "tiles" } as const;
/** Fronts of the town, brick and rendered; blue stone or white dressings on all. */
export const cityPalettes: Record<string, Palette> = {
  "mons-cream": { wall: "#d8c9a4", trim: "#8b9092", wood: "#3f4f49", ...slate },
  "mons-white": { wall: "#dcd8ca", trim: "#7f8688", wood: "#5b3f33", ...tiled },
  "mons-ochre": { wall: "#c39a5f", trim: "#d2c8b0", wood: "#40382f", ...slate },
  "mons-rose": { wall: "#b98873", trim: "#d2c8b0", wood: "#46564e", ...tiled },
  "mons-grey": { wall: "#a7aaa2", trim: "#cfc8b4", wood: "#33424c", ...slate },
  "mons-stone": { wall: "#aeb0a8", trim: "#7f8688", wood: "#3b3a33", ...slate },
};
const fronts = [
  "hainaut-brick",
  "mons-cream",
  "hainaut-brick-dark",
  "mons-grey",
  "hainaut-brick",
  "mons-white",
  "mons-ochre",
  "hainaut-brick-dark",
  "mons-rose",
];
/** The front of the n-th house along; neighbours never match. */
export const cityFront = (n: number) => fronts[((n % fronts.length) + fronts.length) % fronts.length];

type Feature = NonNullable<NonNullable<Box["architecture"]>["feature"]>;
const drawn: Partial<Record<Feature, true>> = {
  spire: true,
  bulbs: true,
  tram: true,
  carriage: true,
  "market-stall": true,
  "street-barricade": true,
  monument: true,
};
export const cityFeature = (feature?: Feature) => !!feature && !!drawn[feature];

export function cityPieces(b: Box, p: Palette): ArchitecturePiece[] {
  const { w, h, d } = b,
    pieces: ArchitecturePiece[] = [],
    alongX = w >= d,
    length = Math.max(w, d),
    across = Math.min(w, d);
  // Heights are from the box's foot.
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
    shape?: ArchitecturePiece["shape"],
  ) => pieces.push({ name, at: [x, y - h / 2, z], size: [sx, sy, sz], tint, surface, shape });
  // Along the piece's long side, whichever way that lies.
  const run = (
    name: string,
    u: number,
    y: number,
    v: number,
    l: number,
    sy: number,
    t: number,
    tint: string,
    surface?: ArchitectureSurface,
  ) => add(name, alongX ? u : v, y, alongX ? v : u, alongX ? l : t, sy, alongX ? t : l, tint, surface);
  switch (b.architecture!.feature) {
    case "spire": {
      add("spire eaves", 0, 0.12, 0, w, 0.24, d, p.trim, "stone");
      add("slate spire", 0, 0.24 + (h - 1.4) / 2, 0, w * 1.02, h - 1.4, d * 1.02, p.roof, "slate", "cone");
      for (const [x, z] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ])
        add("corner pinnacle", x * w * 0.44, h * 0.12, z * d * 0.44, w * 0.16, h * 0.22, d * 0.16, p.trim, "stone", "cone");
      add("weathercock staff", 0, h - 0.7, 0, 0.09, 1.4, 0.09, "#3a3d39", "iron");
      add("weathercock", 0, h - 0.25, 0, 0.6, 0.3, 0.06, "#8d7a43", "iron");
      break;
    }
    case "bulbs": {
      // The belfry of Mons: one big bulb among four small, and a lantern.
      add("belfry balustrade", 0, 0.3, 0, w, 0.6, d, p.trim, "stone");
      const bulb = (x: number, y: number, z: number, r: number) => {
        add("bulb drum", x, y + r * 0.25, z, r * 1.5, r * 0.5, r * 1.5, p.wall, "stone", "cylinder");
        add("bulb skirt", x, y + r * 0.75, z, r * 2, r * 0.6, r * 2, p.roof, "slate", "cylinder");
        add("bulb", x, y + r * 1.45, z, r * 2, r * 0.8, r * 2, p.roof, "slate", "bell");
        add("bulb finial", x, y + r * 2.5, z, r * 0.5, r * 1.4, r * 0.5, p.roof, "slate", "cone");
      };
      for (const [x, z] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ])
        bulb(x * w * 0.36, 0.6, z * d * 0.36, w * 0.11);
      bulb(0, 0.6, 0, w * 0.3);
      add("lantern", 0, 0.6 + w * 0.95, 0, w * 0.2, w * 0.3, w * 0.2, p.trim, "stone", "cylinder");
      add("lantern bulb", 0, 0.6 + w * 1.18, 0, w * 0.28, w * 0.2, w * 0.28, p.roof, "slate", "bell");
      add("belfry spike", 0, (0.6 + w * 1.25 + h) / 2, 0, w * 0.05, Math.max(0.3, h - 0.6 - w * 1.25), w * 0.05, "#8d7a43", "iron", "cone");
      break;
    }
    case "tram":
    case "carriage": {
      const tram = b.architecture!.feature === "tram",
        body = tram ? "#d6cba6" : "#5b2f28",
        lower = tram ? "#4f5f47" : "#43302a",
        floor = 0.75,
        roofY = h - 0.3;
      run("running gear", 0, 0.42, 0, length * 0.86, 0.5, across * 0.72, "#2f302c", "iron");
      for (const u of tram ? [-0.2, 0.2] : [-0.36, -0.26, 0.26, 0.36])
        for (const side of [-1, 1]) {
          const x = alongX ? u * length : side * across * 0.36,
            z = alongX ? side * across * 0.36 : u * length;
          add("wheel", x, 0.42, z, alongX ? 0.82 : 0.14, 0.82, alongX ? 0.14 : 0.82, "#26251f", "iron");
        }
      run("lower panels", 0, floor + 0.45, 0, length, 0.9, across, lower);
      run("window band", 0, floor + 1.35, 0, length * 0.985, 0.95, across * 0.96, "#2b3334", "iron");
      run("letterboard", 0, (floor + 1.8 + roofY) / 2, 0, length, roofY - floor - 1.8, across, body);
      run("roof", 0, roofY + 0.1, 0, length + 0.2, 0.2, across + 0.1, "#6b6e68", "iron");
      run("clerestory", 0, roofY + 0.26, 0, length * 0.8, 0.14, across * 0.5, "#7a7d75", "iron");
      const bays = Math.round(length / 1.15);
      for (let i = 0; i <= bays; i++)
        for (const side of [-1, 1])
          run("window pillar", (i / bays - 0.5) * (length - 0.12), floor + 1.35, side * across * 0.485, 0.12, 0.95, 0.07, body);
      break;
    }
    case "market-stall": {
      // A trestle with its goods under a striped awning.
      run("stall counter", 0, 0.48, 0, length * 0.94, 0.96, across * 0.62, "#7b6242", "floorboards");
      const goods = ["#a65a2e", "#7d8a3f", "#c9b36a", "#8a3b34"];
      for (let i = 0; i < 4; i++)
        run("crate of goods", ((i - 1.5) / 4) * length * 0.88, 1.04, 0, length * 0.19, 0.2, across * 0.46, goods[i], "fabric");
      for (const u of [-1, 1])
        for (const v of [-1, 1])
          run("awning post", u * (length / 2 - 0.06), h * 0.48, v * (across / 2 - 0.06), 0.07, h * 0.96, 0.07, p.wood);
      const stripes = 6;
      for (let i = 0; i < stripes; i++)
        run(
          "awning stripe",
          ((i + 0.5) / stripes - 0.5) * length,
          h - 0.05,
          0,
          length / stripes,
          0.1,
          across,
          i % 2 ? "#e4dcc6" : "#6b7f86",
          "fabric",
        );
      for (const v of [-1, 1]) run("awning valance", 0, h - 0.2, v * (across / 2 - 0.02), length, 0.22, 0.03, "#6b7f86", "fabric");
      break;
    }
    case "street-barricade": {
      // What the street could spare, thrown across it: paving setts and
      // barrels below, a dresser, crates and a bed end above, and an upturned
      // cart's bed for a face. Solid from the ground to the top, as its box is.
      const wood = ["#7a6046", "#66503b", "#8a7050", "#5a4a3a"],
        cells = Math.max(2, Math.round(length / 0.95)),
        cell = length / cells;
      if (h < 1.3) {
        run("heap of setts", 0, h * 0.28, 0, length, h * 0.56, across, "#8b8a80", "stone");
        for (let i = 0; i < cells; i++)
          run(
            "sack of earth",
            (i + 0.5) * cell - length / 2,
            h * 0.76,
            0,
            cell * 0.96,
            h * 0.44,
            across * 0.8,
            i % 2 ? "#a8956a" : "#9a885f",
            "fabric",
          );
        break;
      }
      run("heap of setts", 0, h * 0.1, 0, length, h * 0.2, across, "#8b8a80", "stone");
      for (let i = 0; i < cells; i++) {
        const u = (i + 0.5) * cell - length / 2,
          tint = wood[i % 4];
        if (i % 3 === 1) {
          // A barrel, with a crate on its head.
          const x = alongX ? u : 0,
            z = alongX ? 0 : u,
            r = Math.min(cell, across) * 0.96;
          add("barrel", x, h * 0.41, z, r, h * 0.44, r, tint, "wood", "cylinder");
          for (const y of [0.27, 0.54]) add("barrel hoop", x, h * y, z, r * 1.03, 0.06, r * 1.03, "#4a4b46", "iron", "cylinder");
          run("crate", u, h * 0.8, 0, cell * 0.98, h * 0.36, across * 0.82, wood[(i + 2) % 4], "floorboards");
        } else if (i % 3 === 0) {
          // A dresser on end, its drawers to the street.
          run("dresser", u, h * 0.57, 0, cell * 0.98, h * 0.76, across * 0.84, tint, "wood");
          for (const side of [-1, 1])
            for (const y of [0.34, 0.56, 0.78])
              run("drawer", u, h * y, side * across * 0.43, cell * 0.8, h * 0.17, 0.05, wood[(i + 1) % 4], "wood");
        } else {
          // Crates, and a mattress over them.
          run("crate", u, h * 0.38, 0, cell * 0.96, h * 0.36, across * 0.92, tint, "floorboards");
          run("crate", u, h * 0.68, 0, cell * 0.86, h * 0.26, across * 0.76, wood[(i + 1) % 4], "floorboards");
          run("mattress", u, h * 0.9, 0, cell * 1.06, h * 0.18, across * 0.96, "#b3a988", "fabric");
        }
      }
      for (const side of [-1, 1])
        run("cart side", side * length * 0.12, h * 0.44, side * across * 0.48, length * 0.42, h * 0.16, 0.06, "#6d5a45", "floorboards");
      break;
    }
    case "monument": {
      // A mounted count on a tall plinth, in green bronze.
      const stone = "#a9aaa1",
        bronze = "#55675c";
      add("monument step", 0, 0.2, 0, w, 0.4, d, stone, "stone");
      add("monument step", 0, 0.55, 0, w * 0.8, 0.4, d * 0.8, stone, "stone");
      add("plinth", 0, h * 0.3, 0, w * 0.42, h * 0.5, d * 0.62, stone, "stone");
      add("plinth cornice", 0, h * 0.55, 0, w * 0.5, 0.22, d * 0.7, stone, "stone");
      const y = h * 0.55 + 0.1;
      for (const z of [-0.6, 0.55]) for (const x of [-0.17, 0.17]) add("horse's leg", x, y + 0.45, z, 0.15, 0.9, 0.17, bronze, "iron");
      add("horse's barrel", 0, y + 1.15, 0, 0.55, 0.6, 1.6, bronze, "iron");
      add("horse's neck", 0, y + 1.65, -0.85, 0.3, 0.85, 0.4, bronze, "iron");
      add("horse's head", 0, y + 2, -1.15, 0.24, 0.3, 0.6, bronze, "iron");
      add("rider", 0, y + 1.95, 0.05, 0.5, 1, 0.36, bronze, "iron");
      add("rider's head", 0, y + 2.6, 0.05, 0.26, 0.32, 0.28, bronze, "iron", "cylinder");
      add("rider's lance", 0.4, y + 2.1, -0.1, 0.05, 2.6, 0.05, bronze, "iron");
      break;
    }
  }
  return pieces;
}
