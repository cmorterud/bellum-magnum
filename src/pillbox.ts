import { groundHeight, type Box, type MapDefinition } from "./map";
import type { MapNest } from "./map-armoury";
import type { Vec } from "./engine/vec";

// A closed German pillbox (a MEBU), as they stood round Frezenberg in 1917:
// four concrete walls under a thick slab, a wide embrasure for a machine gun in
// the face toward the enemy, a rifle slit in each flank and one low door behind.
// From the front there is only the slit to shoot at; the way to take one is
// round the back. Its outside is a plain block with no pockets for a man to walk
// into between the trenches.
export const pillboxRules = {
  // Outside, x by z; the roof overhangs a little.
  w: 6.2,
  d: 4.8,
  wall: 0.75,
  roof: 0.6,
  eaves: 0.2,
  // Headroom, and the slits: from here to here above the floor.
  height: 2.2,
  gun: { from: 0.8, to: 1.6, width: 2.4 },
  rifle: { from: 1.2, to: 1.75, width: 1.5 },
  door: 1.25,
  // How far the walls go down into the ground, for shell holes dug against them.
  footing: 1.6,
  // How much each part takes, against 340 for a ruin's concrete: four direct
  // hits by a shell in the same place, so a strike keeps the crew in but seldom
  // opens the box, and it is taken from behind (Cody, 2026-12-23: shells and
  // pillboxes have to fit together).
  strength: 1000,
  // The gun stands this far in from the outer face, so its barrel lies in the embrasure.
  gunBack: 1.55,
};

/**
 * The parts of a pillbox facing `facing` (-1 west, 1 east) on a floor at `floor`. `foot` gives the
 * lowest ground under a wall, so none stands clear of the mud.
 */
export function pillboxParts(
  c: Vec,
  flag: string,
  id: string,
  facing: 1 | -1,
  floor: number,
  foot: (b: Vec & { w: number; d: number }) => number,
) {
  const R = pillboxRules,
    boxes: Box[] = [],
    carriers: string[] = [],
    X = R.w / 2 - R.wall / 2,
    Z = R.d / 2 - R.wall / 2;
  // `x` runs toward the enemy.
  const add = (name: string, x: number, z: number, w: number, d: number, from: number, to: number, supports?: string[]) => {
    const at = { x: c.x + x * facing, z: c.z + z, w, d },
      baseY = from ? floor + from : Math.min(floor, foot(at)) - R.footing,
      part = `landmark-${id}-concrete-${name}`;
    boxes.push({
      id: part,
      landmark: flag,
      kind: "concrete",
      founded: true,
      maxHp: R.strength,
      ...at,
      h: floor + to - baseY,
      baseY,
      ...(supports ? { supports } : {}),
    });
    return part;
  };
  // The gun's face: a sill under the embrasure, a cheek either side and the lintel over it.
  const side = (R.d - R.gun.width) / 2;
  const cheeks = [-1, 1].map((s) => add(`front-${s < 0 ? "n" : "s"}`, X, s * (R.d / 2 - side / 2), R.wall, side, 0, R.height));
  add("sill", X, 0, R.wall, R.gun.width, 0, R.gun.from);
  add("lintel", X, 0, R.wall, R.gun.width, R.gun.to, R.height, cheeks);
  // The flanks, between the front cheeks and the rear wall.
  const run = R.w - R.wall * 2,
    end = (run - R.rifle.width) / 2;
  for (const s of [-1, 1]) {
    const name = s < 0 ? "north" : "south";
    const piers = [-1, 1].map((e) => add(`${name}-${e < 0 ? "back" : "fore"}`, e * (run / 2 - end / 2), s * Z, end, R.wall, 0, R.height));
    add(`${name}-sill`, 0, s * Z, R.rifle.width, R.wall, 0, R.rifle.from);
    add(`${name}-lintel`, 0, s * Z, R.rifle.width, R.wall, R.rifle.to, R.height, piers);
  }
  // The rear wall, either side of the door.
  const leaf = (R.d - R.door) / 2;
  for (const s of [-1, 1]) carriers.push(add(`rear-${s < 0 ? "n" : "s"}`, -X, s * (R.d / 2 - leaf / 2), R.wall, leaf, 0, R.height));
  boxes.push({
    id: `landmark-${id}-roof`,
    landmark: flag,
    kind: "concrete",
    founded: true,
    maxHp: R.strength,
    ...c,
    w: R.w + R.eaves * 2,
    d: R.d + R.eaves * 2,
    h: R.roof,
    baseY: floor + R.height,
    supports: [...cheeks, ...carriers],
  });
  return boxes;
}

/** The ways in and through, for the bots' routes: the ground behind the door, the threshold and the gunner's place. */
export const pillboxWays = (c: Vec, facing: 1 | -1): Vec[] =>
  [
    -pillboxRules.w / 2 - 3.2,
    -pillboxRules.w / 2 - 1.6,
    -pillboxRules.w / 2 + pillboxRules.wall / 2,
    -0.8,
    pillboxRules.w / 2 - pillboxRules.gunBack - 0.8,
  ].map((x) => ({
    x: c.x + x * facing,
    z: c.z,
  }));

/** The machine gun behind the embrasure. */
export const pillboxNest = (c: Vec, id: string, facing: 1 | -1, team: "blue" | "red"): MapNest => ({
  id: `pillbox-${id}`,
  x: c.x + (pillboxRules.w / 2 - pillboxRules.gunBack) * facing,
  z: c.z,
  yaw: (facing * Math.PI) / 2,
  garrison: team,
});

/** Whether a pillbox can stand at `c`: firm ground, near enough level, and clear of `others`. */
export function pillboxSite(map: MapDefinition, c: Vec, others: Box[], margin = 0.4) {
  const R = pillboxRules;
  let low = Infinity,
    high = -Infinity;
  for (let x = c.x - R.w / 2 - margin; x <= c.x + R.w / 2 + margin; x += 0.5)
    for (let z = c.z - R.d / 2 - margin; z <= c.z + R.d / 2 + margin; z += 0.5) {
      const y = groundHeight(x, z, map);
      low = Math.min(low, y);
      high = Math.max(high, y);
    }
  if (low < (map.terrain?.bankHeight ?? 0) - 0.5 || high - low > 0.6) return null;
  if (others.some((q) => Math.abs(q.x - c.x) < (q.w + R.w) / 2 + margin && Math.abs(q.z - c.z) < (q.d + R.d) / 2 + margin)) return null;
  return { floor: high, level: high - low };
}
