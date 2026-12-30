import { groundHeight, type Box, type MapDefinition } from "./map";
import type { V3, Vec } from "./engine/vec";

// The great guns some battlefields are known by: the 42 cm howitzer behind
// the German line at Verdun and the railway gun in the cutting at the British
// railhead on 21 March 1918. Each is a solid thing to fight round, and fires
// over the field on a fixed timetable read from the match's tick, so every
// page sees and hears the same shot. The shot itself is presentation: its
// shell is bound for something miles away and nothing in the match is hit.

export type SiegeGunModel = "howitzer-42cm" | "railway-gun";
export interface SiegeGun extends Vec {
  model: SiegeGunModel;
  /** 1 fires toward +x, -1 toward -x. Colliders are axis-aligned, so are the guns. */
  facing: 1 | -1;
  /** Seconds into the match of its first shot, and between shots. */
  first: number;
  every: number;
}

interface GunRules {
  // Height of the trunnions over the ground, and where along the gun they sit.
  trunnion: { x: number; y: number };
  // Trunnions to muzzle.
  barrel: number;
  // Degrees above level.
  elevation: number;
  // How far the barrel runs back, metres, and for how long, ticks.
  recoil: number;
  recoilTicks: number;
  // Solid parts: [along the gun, across, length, width, height, height of its foot].
  solid: [along: number, across: number, length: number, width: number, height: number, foot?: number][];
}
export const siegeGunRules: Record<SiegeGunModel, GunRules> = {
  "howitzer-42cm": {
    trunnion: { x: 0.2, y: 2.7 },
    barrel: 6.6,
    elevation: 56,
    recoil: 0.9,
    recoilTicks: 60,
    solid: [
      [0.3, 0, 3.4, 4.6, 2.5],
      [-3.2, 0, 3.8, 1.4, 1.3],
    ],
  },
  "railway-gun": {
    trunnion: { x: 1.4, y: 3.3 },
    barrel: 12.5,
    elevation: 36,
    recoil: 1.2,
    recoilTicks: 75,
    solid: [[0, 0, 17, 2.5, 3.1]],
  },
};

export const siegeGunBase = (gun: SiegeGun, map: MapDefinition) => {
  const r = siegeGunRules[gun.model].solid;
  return Math.min(
    ...r.flatMap(([along, across, length, width]) =>
      [-1, 1].flatMap((a) =>
        [-1, 1].map((b) => groundHeight(gun.x + gun.facing * (along + (a * length) / 2), gun.z + across + (b * width) / 2, map)),
      ),
    ),
  );
};

/** The guns' colliders, counted on from `first`; what is drawn is src/siege-gun-view.ts's. */
export function siegeGunBoxes(guns: readonly SiegeGun[], map: MapDefinition, first = 0): Box[] {
  return guns.flatMap((gun, n) => {
    const baseY = siegeGunBase(gun, map) - 0.04;
    return siegeGunRules[gun.model].solid.map(
      ([along, across, w, d, h, foot = 0], i): Box => ({
        id: `siege-gun-${first + n}-${i}`,
        kind: "barrier",
        x: gun.x + gun.facing * along,
        z: gun.z + across,
        w,
        d,
        h,
        baseY: baseY + foot,
      }),
    );
  });
}

/** The tick of the gun's latest shot at or before `tick`, if it has fired. */
export function siegeShotAt(gun: SiegeGun, tick: number): number | undefined {
  const first = gun.first * 30,
    every = gun.every * 30;
  return tick < first ? undefined : first + Math.floor((tick - first) / every) * every;
}

/** The mouth of the gun and the way it points. */
export function siegeMuzzle(gun: SiegeGun, base: number): { at: V3; dir: V3 } {
  const r = siegeGunRules[gun.model],
    e = (r.elevation * Math.PI) / 180,
    dir = { x: Math.cos(e) * gun.facing, y: Math.sin(e), z: 0 };
  return {
    dir,
    at: { x: gun.x + gun.facing * r.trunnion.x + dir.x * r.barrel, y: base + r.trunnion.y + dir.y * r.barrel, z: gun.z },
  };
}

/** Seconds its report takes to reach an ear, and how loud it is there. */
export function siegeHeard(gun: Vec, ear: Vec) {
  const d = Math.hypot(gun.x - ear.x, gun.z - ear.z);
  return { delay: d / 340, level: 1 / (1 + (d / 55) ** 1.5) };
}

type Blown = { blown: { gun: number; at: number }[] };
/** The guns gone up: in Changing Orders, for a flag (src/flag-jobs.ts), or by a co-op squad. */
export const gunsBlown = (g: { orders?: Blown; flagJobs?: Blown; job?: Blown }) =>
  [g.orders, g.flagJobs, g.job].flatMap((by) => by?.blown ?? []);

/** Which guns this page has heard, by the tick of the shot. */
const heard = new WeakMap<SiegeGun, number>();
/** The reports of guns that have fired since this was last asked, for an ear. */
export function siegeReports(guns: readonly SiegeGun[] | undefined, tick: number, ear: Vec, blown: readonly { gun: number }[] = []) {
  return (guns ?? []).flatMap((gun, n) => {
    if (blown.some((b) => b.gun === n)) return [];
    const shot = siegeShotAt(gun, tick);
    // One long gone when the page came to it (a match joined late) is let go.
    if (shot === undefined || shot === heard.get(gun) || tick - shot > 5) return [];
    heard.set(gun, shot);
    return [siegeHeard(gun, ear)];
  });
}
