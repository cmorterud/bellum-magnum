import { kitStory } from "./house-kit";
import { cityFront } from "./city-dressing";
import type { Box, MapDefinition } from "./map";
import { rowHouseRules, type RowPlacement } from "./row-house";

// The houses of a city street that you cannot enter: brick shells of the same
// frontage, height and roof as the ones you can (src/row-house.ts), with their
// windows and doors drawn on. They close the block, stop bullets, and leave
// gutted cover once shells bring a front down. About seven boxes each. Two or
// three storeys, so that the roofs of a street are not one line.
const R = rowHouseRules;

export function buildShells(map: MapDefinition, at: RowPlacement): Box[] {
  const turns = at.turns ?? 0,
    odd = turns % 2 === 1,
    turn = (u: number, v: number) => (turns === 0 ? [u, v] : turns === 1 ? [-v, u] : turns === 2 ? [-u, -v] : [v, -u]),
    boxes: Box[] = [];
  for (let i = 0; i < at.count; i++) {
    const id = `shell-${at.id}-${i + 1}`,
      variant = (at.variant ?? 0) + i,
      stories = at.stories ?? (variant % 5 === 1 || variant % 5 === 3 ? 3 : 2),
      height = stories * kitStory,
      first = i === 0,
      last = i === at.count - 1,
      [ox, oz] = turn((i - (at.count - 1) / 2) * R.width, 0),
      arch = { building: id, level: 0, style: cityFront(variant) };
    const add = (name: string, x: number, z: number, w: number, d: number, y: number, h: number, rest: Partial<Box>) => {
      const b: Box = { id: `${id}-${name}`, x: at.x + ox + x, z: at.z + oz + z, w, d, h, baseY: at.baseY + y, kind: "masonry", ...rest };
      boxes.push(b);
      return b.id!;
    };
    const wall = (name: string, u: number, v: number, w: number, d: number, extra: Partial<NonNullable<Box["architecture"]>>) => {
      const [x, z] = turn(u, v);
      return add(name, x, z, odd ? d : w, odd ? w : d, 0, height, {
        maxHp: 240,
        architecture: { ...arch, part: "wall", wallRow: 0, ...extra },
      });
    };
    const outward = (u: number, v: number) => {
      const [x, z] = turn(u, v);
      return Math.sign(x + z) as -1 | 1;
    };
    const west = first ? R.wall / 2 : 0,
      east = last ? R.wall / 2 : 0;
    const fronts = ([-1, 1] as const).map((side) =>
      wall(side < 0 ? "front" : "back", (east - west) / 2, side * (R.depth / 2 - R.wall / 2), R.width + west + east, R.wall, {
        exterior: outward(0, side),
        facade: { stories, bays: side < 0 ? 3 : 2, back: side > 0, ...(side < 0 ? { door: variant % 3 } : {}) },
      }),
    );
    const sides = ([-1, 1] as const)
      .filter((side) => side > 0 || first)
      .map((side) =>
        wall(side < 0 ? "west" : "east", (side * R.width) / 2, 0, R.wall, R.depth - 2 * R.wall, {
          ...((side < 0 && first) || (side > 0 && last)
            ? { exterior: outward(side, 0), facade: { stories, bays: 2, back: true } }
            : { exterior: outward(side, 0) }),
        }),
      );
    // The ridge runs north to south in the world, as on every roof.
    const span = (odd ? R.depth : R.width) / 2,
      run = (odd ? R.width : R.depth) / 2,
      rise = Math.tan(R.pitch) * span;
    for (const side of [-1, 1] as const)
      add(
        `roof-${side < 0 ? "w" : "e"}`,
        (side * span) / 2,
        0,
        span / Math.cos(R.pitch) + (odd ? 0.3 : 0.04),
        2 * run + (odd ? 0.04 : 0.3),
        height + rise / 2 - 0.05,
        0.25,
        {
          kind: "wood",
          maxHp: 60,
          supports: fronts,
          architecture: {
            ...arch,
            part: "roof",
            level: 1,
            roofPitch: -side * R.pitch,
            ...(odd ? { eave: side } : {}),
            ...(side === 1 ? { ridge: -span / Math.cos(R.pitch) / 2 + 0.09 } : {}),
          },
        },
      );
    for (const end of [-1, 1] as const) {
      // A house that shows its gable to the street has one at each end; a row
      // of eaves has one at each end of the row.
      if (odd && !(outward(-1, 0) === end ? first : last)) continue;
      const on = odd ? [sides[outward(-1, 0) === end ? 0 : sides.length - 1]] : [fronts[outward(0, -1) === end ? 0 : 1]];
      for (const side of [-1, 1] as const)
        add(
          `gable-${end < 0 ? "n" : "s"}-${side < 0 ? "w" : "e"}`,
          (side * span) / 2,
          end * (odd ? R.width / 2 : R.depth / 2 - R.wall / 2),
          span,
          R.wall,
          height,
          rise + 0.1,
          {
            maxHp: 160,
            supports: on,
            architecture: { ...arch, part: "wall", level: 1, exterior: end, gableSlope: -side * Math.tan(R.pitch) },
          },
        );
    }
  }
  map.boxes.push(...boxes);
  return boxes;
}
