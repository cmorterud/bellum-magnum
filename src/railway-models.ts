// Railhead's goods yard put together from its models made in Blender
// (art/railway.py): what rolls, and what stands round the sidings, each piece
// where the shapes made in code stand (src/railhead-trains.ts, src/railhead-yard.ts)
// and inside the box the rules know. Those shapes show when no model came.
import type { MapDefinition } from "./map";
import { emptyPainted, joined, type Painted, type PaintedParts as Parts, type PartPlace, stand as standAt } from "./painted-parts";
import { Builder, type CampMesh } from "./painted-builder";
import { powderVanBox, railheadRules, railheadWagonPlacements } from "./railhead-map";
import { powderSigns, powderWreck } from "./railhead-trains";

export { railwayModel } from "./place-models";

const floor = railheadRules.ground,
  half = railheadRules.yard / 2;
/** On the yard's floor, or so far above it. */
const stand = (out: Painted, parts: Parts, group: string, place: PartPlace) =>
  standAt(out, parts, group, { ...place, y: floor + (place.y ?? 0) });

// The War Department's wagons are grey where the French Nord's are oxide brown.
const grey = [0.6, 2.1, 3.3] as const;
/** An engine's buffer beams. */
const red = [1.25, 0.6, 0.6] as const;
const wagonAxle = 1.15,
  engineChimney = { ahead: 2.74, up: 3.36 };

/** The yard's two rakes and the trolley, each standing where the map has it. */
export function modelledTrains(
  parts: Parts,
): { id: string; mesh: Painted; chimney?: { x: number; y: number; z: number }; wagon?: { box: string; mesh: Painted; wreck: CampMesh } }[] {
  const placed = railheadWagonPlacements(),
    rakes = [false, true].map((turned) => {
      const rest = emptyPainted(),
        van = emptyPainted(),
        way = turned ? -1 : 1,
        yaw = turned ? Math.PI : 0;
      let chimney = { x: 0, y: 0, z: 0 },
        wreck = emptyPainted().solid;
      for (const { x, z, type, length, turned: other } of placed) {
        if (other !== turned) continue;
        // The brown and the grey take turns, and the other rake has them the other way about.
        const mesh = type === "van" ? van : rest,
          dye = (type === "van") !== turned ? undefined : grey,
          engine = type === "engine";
        stand(mesh, parts, type, { x, z, yaw, dye });
        for (const end of [0, Math.PI]) {
          const at = end ? -1 : 1;
          stand(mesh, parts, "end", { x, z: z + at * (length / 2 - 0.03), yaw: end, dye: engine ? red : dye });
          if (!engine) stand(mesh, parts, "axle", { x, z: z + at * (length / 2 - wagonAxle), yaw: end });
        }
        if (type === "van") {
          const signs = new Builder();
          powderSigns(signs, { x, z, length });
          van.fine = joined(van.fine, signs.mesh);
          wreck = powderWreck({ x, z, length });
        }
        if (engine) chimney = { x, y: floor + engineChimney.up, z: z - way * engineChimney.ahead };
      }
      return { id: turned ? "east" : "west", mesh: rest, chimney, wagon: { box: powderVanBox(turned), mesh: van, wreck } };
    }),
    trolley = emptyPainted();
  stand(trolley, parts, "trolley", {});
  return [...rakes, { id: "trolley", mesh: trolley }];
}

/** What stands still inside the walls, and the walls. */
export function modelledYard(parts: Parts, map: Pick<MapDefinition, "boxes">): Painted {
  const out = emptyPainted(),
    { sidings, bridge } = railheadRules;
  const sleepers = Math.floor((half * 2) / 0.68);
  for (const x of sidings) {
    // Every other sleeper lies the other way round, so that no two alike lie together.
    for (let i = 0; i < sleepers; i++) stand(out, parts, "track", { x, z: -half + 0.34 + i * 0.68, yaw: (i * 7) % 3 ? Math.PI : 0 });
    for (const side of [-1, 1]) stand(out, parts, "rail", { x: x + side * 0.72, y: 0.08, scale: [1, 1, half * 2] });
  }
  stand(out, parts, "bridge", {});
  for (const side of [1, -1]) stand(out, parts, "flight", { x: side * bridge.reach, yaw: side > 0 ? 0 : Math.PI });
  for (const { id, x, z } of map.boxes) {
    if (id?.startsWith("railhead-store")) stand(out, parts, "store", { x, z, yaw: x < 0 ? 0 : Math.PI });
    if (id?.startsWith("railhead-water-crane")) stand(out, parts, "crane", { x, z, yaw: z > 0 ? 0 : Math.PI });
  }
  for (const side of [-1, 1]) {
    // The sheds stand behind each side's start, the fences across the line.
    const inward = side * -(Math.PI / 2),
      bay = 4.4;
    for (let k = 0; k < 10; k++)
      stand(out, parts, k % 4 === 2 ? "shed_1" : "shed_0", { x: side * half, z: -half + bay / 2 + k * bay, yaw: inward });
    const facing = side > 0 ? Math.PI : 0,
      wide = 2.75;
    for (let k = 0; k < 16; k++)
      stand(out, parts, `fence_${(k * 5) % 7 < 2 ? 1 : 0}`, { x: -Math.cos(facing) * (half - k * wide), z: side * half, yaw: facing });
    for (const x of sidings) stand(out, parts, "gate", { x, z: side * half, yaw: facing });
    for (const other of [-1, 1]) stand(out, parts, "corner", { x: side * (half + 0.5), z: other * (half + 0.5) });
  }
  return out;
}
