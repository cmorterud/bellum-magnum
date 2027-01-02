// Stone in the round for Fort Vaux: the cut arches that carry its vaults, with
// their piers down the walls, and the broken lumps lying about. Drawn only:
// the piers stand no further off the wall than a man's shoulder keeps him.
import * as pc from "playcanvas";
import { fallenStones, vaultArches } from "../fort-life";
import { fortLevels, fortVault, fortVaultHeight, inFortRect, type FortLayout } from "../fort-vaux-map";
import type { Renderer } from "../rendering";
import { uploadPainted } from "./painted-show";
import { addStone, type Painted } from "../loose-stone";

export interface StoneSheet {
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
}
const stoneSheet = (): StoneSheet => ({ positions: [], normals: [], uvs: [], indices: [] });

/** The arches, and by itself the parts that fall with a turret (./fort-breach.ts). */
export function vaultArchSheets(fort: FortLayout): { stays: StoneSheet; falls: StoneSheet } {
  const stays = stoneSheet(),
    falls = stoneSheet();
  type V = [number, number, number];
  const quad = (p: V[], n: V, uv: [number, number][], { positions, normals, uvs, indices } = stays) => {
    const first = positions.length / 3,
      e = [0, 1, 2].map((i) => p[1][i] - p[0][i]),
      f = [0, 1, 2].map((i) => p[2][i] - p[0][i]),
      facing = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2];
    p.forEach((v, i) => {
      positions.push(...v);
      normals.push(...n);
      uvs.push(uv[i][0] / 1.6, uv[i][1] / 1.6);
    });
    if (facing > 0) indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    else indices.push(first, first + 2, first + 1, first, first + 3, first + 2);
  };
  for (const room of [...fort.rooms, ...fort.lowRooms].filter((r) => r.vault)) {
    const deep = room.z1 - room.z0,
      middle = (room.x0 + room.x1) / 2;
    for (const offset of vaultArches.offsets) {
      if (Math.abs(offset) > (room.x1 - room.x0) / 2 - 0.45) continue;
      const x0 = middle + offset - vaultArches.width / 2,
        x1 = x0 + vaultArches.width,
        steps = 20,
        at = (i: number) => {
          const f = i / steps;
          return { z: room.z0 + deep * f, y: room.y + fortVaultHeight(f) };
        };
      let run = 0;
      for (let i = 0; i < steps; i++) {
        const a = at(i),
          b = at(i + 1),
          length = Math.hypot(b.z - a.z, b.y - a.y),
          ny = -(b.z - a.z) / length,
          nz = (b.y - a.y) / length,
          la = a.y - vaultArches.drop,
          lb = b.y - vaultArches.drop,
          into =
            room.y > fortLevels.cistern && fort.breaches.some((r) => inFortRect({ x: (x0 + x1) / 2, z: (a.z + b.z) / 2 }, r))
              ? falls
              : stays;
        quad(
          [
            [x0, la, a.z],
            [x1, la, a.z],
            [x1, lb, b.z],
            [x0, lb, b.z],
          ],
          [0, ny, nz],
          [
            [0, run],
            [vaultArches.width, run],
            [vaultArches.width, run + length],
            [0, run + length],
          ],
          into,
        );
        for (const [x, n] of [
          [x0, -1],
          [x1, 1],
        ])
          quad(
            [
              [x, la, a.z],
              [x, lb, b.z],
              [x, b.y + 0.02, b.z],
              [x, a.y + 0.02, a.z],
            ],
            [n, 0, 0],
            [
              [run, 0],
              [run + length, 0],
              [run + length, vaultArches.drop],
              [run, vaultArches.drop],
            ],
            into,
          );
        run += length;
      }
      // The piers it springs from, on a plinth.
      for (const side of [1, -1])
        for (const [grow, foot, head] of [
          [0, 0, fortVault.spring + 0.1],
          [0.05, 0, 0.32],
          [0.05, fortVault.spring - 0.28, fortVault.spring - 0.1],
        ]) {
          const wall = side > 0 ? room.z0 : room.z1,
            face = wall + side * (vaultArches.off + vaultArches.pier + grow),
            y0 = room.y + foot,
            y1 = room.y + head,
            l = x0 - grow,
            r = x1 + grow,
            h = head - foot;
          quad(
            [
              [l, y0, face],
              [r, y0, face],
              [r, y1, face],
              [l, y1, face],
            ],
            [0, 0, side],
            [
              [0, foot],
              [r - l, foot],
              [r - l, foot + h],
              [0, foot + h],
            ],
          );
          for (const [x, n] of [
            [l, -1],
            [r, 1],
          ])
            quad(
              [
                [x, y0, wall],
                [x, y0, face],
                [x, y1, face],
                [x, y1, wall],
              ],
              [n, 0, 0],
              [
                [0, foot],
                [0.4, foot],
                [0.4, foot + h],
                [0, foot + h],
              ],
            );
          if (grow)
            for (const [y, n] of [
              [y0, -1],
              [y1, 1],
            ])
              quad(
                [
                  [l, y, wall],
                  [r, y, wall],
                  [r, y, face],
                  [l, y, face],
                ],
                [0, n, 0],
                [
                  [0, 0],
                  [r - l, 0],
                  [r - l, 0.4],
                  [0, 0.4],
                ],
              );
        }
    }
  }
  return { stays, falls };
}
export function buildVaultArches(self: Renderer) {
  const e = self.joint("vault arches", self.mapRoot),
    mesh = self.modelMesh(`fort:arches:${self.map.fort!.breaches.length}`, () => vaultArchSheets(self.map.fort!).stays);
  e.addComponent("render", {
    meshInstances: [new pc.MeshInstance(mesh, self.surfaceMaterial("fort-stone", "#b3a891"), e)],
    castShadows: false,
    receiveShadows: true,
  });
}

/** Metres across the squares that small things in the fort are drawn by, so that what is behind a man isn't drawn. */
export const fortSquare = 20;
export function buildFallenStones(self: Renderer) {
  const tones = [
      [0.15, 0.13, 0.1],
      [0.11, 0.1, 0.08],
      [0.19, 0.17, 0.13],
    ],
    // A mesh for each square of the fort, the great stones first: from far off the small ones are left out.
    squares = new Map<string, { x: number; z: number; out: Painted; great: number }>();
  const all = fallenStones(self.map);
  for (const great of [true, false])
    for (const s of all) {
      if (s.size > 0.11 !== great) continue;
      const key = `${Math.floor(s.x / fortSquare)}:${Math.floor(s.z / fortSquare)}`;
      let here = squares.get(key);
      if (!here) squares.set(key, (here = { x: s.x, z: s.z, out: { positions: [], normals: [], colors: [], indices: [] }, great: 0 }));
      addStone(here.out, { ...s, y: s.y + s.size * 0.08 }, [s.size * 1.3, s.size * 0.55, s.size], s.seed, tones[s.seed % 3], s.seed);
      if (great) here.great = here.out.indices.length;
    }
  for (const { x, z, out, great } of squares.values()) {
    const e = self.joint("fallen stone", self.mapRoot);
    e.addComponent("render", {
      meshInstances: [new pc.MeshInstance(uploadPainted(self, out, great), self.paintedMaterial(), e)],
      castShadows: false,
      batchGroupId: self.worldBatch(self.mapBatch, x, z, fortSquare),
    });
  }
}
