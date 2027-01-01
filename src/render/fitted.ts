// What a player has fitted to his gun (src/gun-fittings.ts), on the gun in his
// own hands: a strap, a deeper magazine, a lens before the front sight. Only
// his own view has them; across a field none of them would be seen.
import type * as pc from "playcanvas";
import { fittingOn } from "../gun-fittings";
import type { Soldier } from "../sim-types";
import { sightHeight, weaponDesign, type WeaponDesign } from "../weapon-design";
import { equippedStats } from "../weapons";
import type { Renderer } from "../rendering";
import type { OwnGun } from "./blender-guns";

type At = readonly [number, number, number];

/** A leather strap from the front swivel to the butt, hanging slack and a little to the left, clear of the hand. */
function hangSling(self: Renderer, rifle: pc.Entity, from: At, to: At) {
  const pieces = 9,
    slack = 0.06,
    at = (t: number): At => {
      const low = 4 * t * (1 - t);
      return [
        from[0] + (to[0] - from[0]) * t - 0.085 * low,
        from[1] + (to[1] - from[1]) * t - slack * low,
        from[2] + (to[2] - from[2]) * t,
      ];
    };
  for (let i = 0; i < pieces; i++) {
    const a = at(i / pieces),
      b = at((i + 1) / pieces),
      [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      long = Math.hypot(dx, dy, dz);
    const strap = self.riflePart(
      "fitted sling",
      ...([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2] as const),
      ...([0.026, 0.005, long * 1.06] as const),
      "walnut",
      rifle,
      "slot",
    );
    strap.setLocalEulerAngles((-Math.atan2(dy, dz) * 180) / Math.PI, (Math.atan2(dx, dz) * 180) / Math.PI, 0);
  }
}

/** Where the strap is tied, front and butt: the guns made in Blender are slimmer than the ones made in code. */
function swivels(design: WeaponDesign, own: OwnGun | undefined): [At, At] {
  const heavy = design.kind === "machineGun";
  if (!own)
    return [
      [0, -0.085, heavy ? -0.55 : -0.38],
      [0, -0.13, 0.38],
    ];
  if (heavy)
    return [
      [0, -0.03, -0.5],
      [0, -0.055, 0.33],
    ];
  return [
    [0, /gewehr|mauser/.test(design.family) ? 0.046 : 0.008, -0.36],
    [0, -0.032, 0.33],
  ];
}

/** A magazine that comes out, made larger: deeper below the gun, or a wider drum or pan. */
function growMagazine(magazine: pc.Entity, design: WeaponDesign, own: OwnGun | undefined) {
  const size = magazine.getLocalScale().clone(),
    at = magazine.getLocalPosition().clone(),
    flat = design.reload === "pan" || design.reload === "belt";
  const drum = flat || design.family === "farquhar",
    grow = drum ? 1.18 : design.reload === "crescent" ? 1.3 : 1.5;
  magazine.setLocalScale(drum ? size.x * grow : size.x, drum ? size.y : size.y * grow, drum ? size.z * grow : size.z);
  // Its top stays in the gun.
  const top = own ? (design.reload === "crescent" ? -0.05 : 0.016) : at.y + (drum ? size.x : size.y) / 2;
  if (!flat) magazine.setLocalPosition(at.x, top + grow * (at.y - top), at.z);
}

/** Puts it on the gun in view, before its parts are drawn together. */
export function fitOwnGun(self: Renderer, p: Soldier | undefined, rifle: pc.Entity, own: OwnGun | undefined) {
  const design = p && weaponDesign(p);
  if (!p?.fitting || !design || !fittingOn(p, equippedStats(p))) return;
  if (p.fitting === "sling") return hangSling(self, rifle, ...swivels(design, own));
  if (p.fitting === "closeSight") {
    const y = own?.sight ?? design.sight ?? sightHeight,
      z = design.front,
      across = 0.08,
      bore = own?.bore ?? 0.03,
      foot = y - across / 2 - bore;
    // Round the front sight, so that the post stands in the middle of the lens.
    self.riflePart("fitted lens ring", 0, y, z, 0.012, across, across, "dark", rifle, "sling").setLocalEulerAngles(0, 90, 0);
    if (foot > 0) self.riflePart("fitted lens foot", 0, bore + foot / 2, z, 0.008, foot, 0.01, "dark", rifle, "slot");
    return;
  }
  // Loaded from above with clips: the deeper box stays on the rifle.
  if (design.kind === "serviceRifle") {
    const top = 0.03,
      low = own ? (/smle|berthier/.test(design.family) ? -0.125 : -0.085) : -0.19,
      z = design.feed[2];
    self.riflePart("fitted magazine", 0, (top + low) / 2, z, 0.034, top - low, 0.084, "steel", rifle, "slot");
    self.riflePart("fitted magazine floor", 0, low, z, 0.04, 0.008, 0.092, "edge", rifle, "slot");
    return;
  }
  const magazine = rifle.findByName("weapon magazine") as pc.Entity | null;
  if (magazine) growMagazine(magazine, design, own);
}
