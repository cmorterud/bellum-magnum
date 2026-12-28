// The bombs that fly: Mills bomb, French F1, German stick grenade, jam tin,
// cricket ball, smoke canister, rifle grenade and the sapper's bundled charge.
// Each is a few shapes in two or three plain colours, in real metres about
// the point it tumbles round, its fuse end up (+y).
import { gridMesh, type FigureMesh } from "./figure-geometry";

export type BombShape = "egg" | "pineapple" | "stick" | "tin" | "ball" | "canister" | "rifle" | "charge";
export interface BombPart {
  name: string;
  tint: string;
  mesh: () => FigureMesh;
}
export interface BombModel {
  parts: BombPart[];
  /** The end the fuse smoke comes from, metres up from the middle. */
  fuse: number;
}

type Ring = [y: number, radius: number];
// A turned shape: `rings` from bottom to top, closed at both ends.
export function turned(rings: Ring[], sides = 12, x = 0, z = 0): FigureMesh {
  const all: Ring[] = [[rings[0][0], 0], ...rings, [rings[rings.length - 1][0], 0]];
  return gridMesh(sides, all.length - 1, (u, v) => {
    const [y, r] = all[Math.round(v * (all.length - 1))],
      a = u * Math.PI * 2;
    return [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
  });
}
const rod = (from: number, to: number, radius: number, sides = 8, x = 0, z = 0) =>
  turned(
    [
      [from, radius * 0.85],
      [from + radius * 0.2, radius],
      [to - radius * 0.2, radius],
      [to, radius * 0.85],
    ],
    sides,
    x,
    z,
  );
// Cast iron cut into squares: an egg with grooves round it and down it.
function cast(height: number, radius: number, round: number, down: number): FigureMesh {
  const groove = (t: number) => Math.max(0, 1 - Math.abs((t % 1) - 0.5) * 7);
  return gridMesh(round * 4, down * 4, (u, v) => {
    const a = u * Math.PI * 2,
      y = Math.cos((1 - v) * Math.PI) * (height / 2),
      open = Math.sin(v * Math.PI),
      cut = 1 - 0.13 * Math.max(groove(u * round), groove(v * down)) * open,
      r = radius * Math.min(1, open * 1.12) * cut;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  });
}
export function joined(...meshes: FigureMesh[]): FigureMesh {
  const all: FigureMesh = { positions: [], normals: [], indices: [], uvs: [] };
  for (const m of meshes) {
    const base = all.positions.length / 3;
    for (const v of m.positions) all.positions.push(v);
    for (const v of m.normals) all.normals.push(v);
    for (const v of m.uvs) all.uvs.push(v);
    for (const i of m.indices) all.indices.push(base + i);
  }
  return all;
}
// The striker lever: a bent strip down the bomb's side.
function lever(top: number, radius: number, length: number): FigureMesh {
  return gridMesh(8, 4, (u, v) => {
    const a = u * Math.PI * 2,
      out = radius * (0.35 + 0.75 * Math.min(1, (1 - v) * 2.2));
    return [out + Math.cos(a) * 0.004, top - (1 - v) * length, Math.sin(a) * 0.009];
  });
}

const steel = "#8b8f8c",
  wood = "#9a7446",
  cord = "#d9c9a0";

export function bombModel(shape: BombShape, body: string, fuse: string): BombModel {
  switch (shape) {
    case "stick":
      // The Stielhandgranate: a steel can on a turned beech handle.
      return {
        fuse: -0.17,
        parts: [
          { name: "can", tint: body, mesh: () => joined(rod(0.06, 0.165, 0.036, 14), rod(0.045, 0.062, 0.022, 10)) },
          {
            name: "handle",
            tint: wood,
            mesh: () =>
              turned(
                [
                  [-0.17, 0.0165],
                  [-0.16, 0.0185],
                  [-0.05, 0.0135],
                  [0.05, 0.0145],
                ],
                9,
              ),
          },
          { name: "cap", tint: steel, mesh: () => rod(-0.186, -0.166, 0.0175, 10) },
        ],
      };
    case "tin":
      return {
        fuse: 0.12,
        parts: [
          { name: "tin", tint: body, mesh: () => rod(-0.055, 0.055, 0.04, 14) },
          { name: "wire", tint: "#6d5f47", mesh: () => joined(rod(-0.03, -0.022, 0.0425, 14), rod(0.025, 0.033, 0.0425, 14)) },
          { name: "fuse", tint: cord, mesh: () => rod(0.05, 0.12, 0.005, 6, 0.012) },
        ],
      };
    case "ball":
      return {
        fuse: 0.085,
        parts: [
          { name: "ball", tint: body, mesh: () => cast(0.09, 0.045, 6, 4) },
          { name: "neck", tint: fuse, mesh: () => rod(0.04, 0.06, 0.012) },
          { name: "fuse", tint: cord, mesh: () => rod(0.055, 0.085, 0.005, 6) },
        ],
      };
    case "canister":
      return {
        fuse: 0.08,
        parts: [
          { name: "can", tint: body, mesh: () => rod(-0.07, 0.065, 0.034, 14) },
          { name: "band", tint: "#4f6b45", mesh: () => rod(-0.012, 0.014, 0.0355, 14) },
          { name: "cap", tint: steel, mesh: () => rod(0.062, 0.08, 0.014) },
        ],
      };
    case "charge":
      // Six stick-grenade heads wired round a seventh, its handle out of the bundle.
      return {
        fuse: -0.2,
        parts: [
          {
            name: "heads",
            tint: body,
            mesh: () =>
              joined(
                rod(-0.05, 0.06, 0.036, 10),
                ...[0, 1, 2, 3, 4, 5].map((i) =>
                  rod(-0.05, 0.055, 0.036, 10, Math.cos((i * Math.PI) / 3) * 0.072, Math.sin((i * Math.PI) / 3) * 0.072),
                ),
              ),
          },
          { name: "binding", tint: "#6d5f47", mesh: () => rod(-0.01, 0.008, 0.11, 12) },
          { name: "handle", tint: wood, mesh: () => rod(-0.2, -0.045, 0.016, 9) },
        ],
      };
    case "rifle":
      // Fired from the cup: the bomb on its flat gas check.
      return {
        fuse: -0.06,
        parts: [
          { name: "body", tint: body, mesh: () => cast(0.095, 0.031, 8, 5) },
          { name: "gas check", tint: steel, mesh: () => joined(rod(-0.062, -0.05, 0.032, 14), rod(0.042, 0.06, 0.012)) },
        ],
      };
    default: {
      // The Mills bomb, and the French F1 with its long ribs.
      const long = shape === "pineapple";
      return {
        fuse: 0.06,
        parts: [
          { name: "body", tint: body, mesh: () => cast(long ? 0.09 : 0.095, long ? 0.029 : 0.031, 8, long ? 4 : 5) },
          { name: "fittings", tint: long ? "#b08a4a" : steel, mesh: () => joined(rod(0.04, 0.062, 0.012), lever(0.058, 0.033, 0.085)) },
        ],
      };
    }
  }
}
