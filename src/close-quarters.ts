// The close-quarters weapons: the pump-action trench gun, the MP 18 and the
// trench club. Only the trench gun is ever issued, as the Assault's
// mastery choice (src/class-mastery.ts). A few of each lie waiting near every flag, in
// the lowest or most shut-in ground there (a trench bay, a dugout, a room),
// and some of the bot dead had one slung, so a man who goes in close finds
// the tools for it. Taking one up is the usual Interact (weapon-drops.ts).
//
// The spots are worked out from the ground itself, so every battlefield has
// them without being told.
import { bodyBlocked, groundHeight, offLand, supportHeight, topSurface, type MapDefinition } from "./map";
import { mapTraits } from "./map-traits";
import type { WeaponState } from "./loadouts";
import { weaponProfile } from "./weapons";

export type FoundWeapon = "shotgun" | "smg" | "club";
export const trenchClub = "Trench club";
export const foundWeapons: Record<FoundWeapon, string> = { shotgun: "Trench gun", smg: "MP 18", club: trenchClub };
const order: FoundWeapon[] = ["shotgun", "club", "smg"];

export const closeQuartersRules = {
  // A taken weapon is back on its spot this long after.
  returnSeconds: 60,
  // How far from its flag a weapon may lie.
  near: 4,
  far: 16,
  // Drawn on the corner map from this near.
  shown: 40,
  // The share of bot dead who had one of these slung as well as a rifle.
  slung: 0.1,
};

export function foundWeapon(kind: FoundWeapon): WeaponState {
  const id = foundWeapons[kind],
    profile = weaponProfile({ weapon: kind, weaponId: id });
  return { kind, id, ammo: profile.magazine, reserve: profile.reserve, nextShot: 0, lastShotAt: -1000 };
}
export const isFoundWeapon = (weapon: Pick<WeaponState, "id">) => Object.values(foundWeapons).includes(weapon.id);

export interface FoundSpot {
  id: string;
  kind: FoundWeapon;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

// An airship has decks rather than ground (every height off them is far below).
const floorAt = (x: number, z: number, map: MapDefinition) => (map.sky ? supportHeight(x, z, map, 2) : groundHeight(x, z, map));

// Room to stand and level footing on most sides.
function open(map: MapDefinition, x: number, z: number, y: number) {
  if (bodyBlocked(x, z, y, 0.4, map)) return false;
  let ways = 0;
  for (const [dx, dz] of [
    [0.8, 0],
    [-0.8, 0],
    [0, 0.8],
    [0, -0.8],
  ]) {
    const h = floorAt(x + dx, z + dz, map);
    if (Math.abs(h - y) < 0.4 && !bodyBlocked(x + dx, z + dz, h, 0.3, map)) ways++;
  }
  return ways >= 2;
}

const spots = new WeakMap<MapDefinition["sectors"], FoundSpot[]>();
/** Where the close-quarters weapons of a battlefield lie at the start of a match. */
export function foundSpots(map: MapDefinition): FoundSpot[] {
  const traits = mapTraits(map);
  if (traits.practice || traits.testRange) return [];
  const known = spots.get(map.sectors);
  if (known) return known;
  const area = map.playArea ?? map,
    out: FoundSpot[] = [];
  map.sectors.forEach((flag, i) => {
    let best: { x: number; y: number; z: number; score: number } | undefined;
    for (let r = closeQuartersRules.near; r <= closeQuartersRules.far; r += 2)
      for (let k = 0; k < 16; k++) {
        const a = ((k + (i % 2) / 2) / 16) * Math.PI * 2,
          x = Math.round((flag.x + Math.cos(a) * r) * 2) / 2,
          z = Math.round((flag.z + Math.sin(a) * r) * 2) / 2;
        if (Math.abs(x) > area.width / 2 - 2 || Math.abs(z) > area.depth / 2 - 2 || offLand(x, z, 2, map)) continue;
        const y = floorAt(x, z, map);
        if (map.sky && y < map.sky.fallLimit) continue;
        // Under a roof counts for more than a metre and a half of trench.
        const roofed = topSurface(x, z, map) - y > 1.7 ? 1.8 : 0;
        // How far the ground stands above it all round.
        let sunk = 0;
        for (let d = 0; d < 6; d++) {
          const b = (d / 6) * Math.PI * 2;
          sunk += Math.max(0, Math.min(1.5, floorAt(x + Math.cos(b) * 2.5, z + Math.sin(b) * 2.5, map) - y)) / 6;
        }
        const score = roofed + sunk - r * 0.02;
        if ((best && score <= best.score) || !open(map, x, z, y)) continue;
        best = { x, y, z, score };
      }
    if (best)
      out.push({ id: `found-${flag.id}`, kind: order[i % order.length], x: best.x, y: best.y, z: best.z, yaw: (i * 2.4) % (Math.PI * 2) });
  });
  spots.set(map.sectors, out);
  return out;
}

/** What a bot who fell had slung as well as his rifle, if anything: settled by who and when, not the match's random stream. */
export function slungWeapon(id: number, tick: number): FoundWeapon | undefined {
  const n = Math.sin((id + 1) * 12.9898 + tick * 78.233) * 43758.5453,
    roll = n - Math.floor(n);
  return roll < closeQuartersRules.slung ? order[Math.floor((roll / closeQuartersRules.slung) * order.length)] : undefined;
}
