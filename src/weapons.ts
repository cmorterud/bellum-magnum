import { fittingOn, type FittedGun, type FittingRules } from "./gun-fittings";
import { gameMuzzleVelocity, infantryMuzzleVelocity, reloadDuration, shotInterval, weaponStats, type WeaponStats } from "./weapon-stats";

export type WeaponKind = "rifle" | "serviceRifle" | "machineGun" | "pistol" | "flamethrower" | "shotgun" | "smg" | "club";
// Fires on while the trigger is held. (The trench gun has no disconnector:
// held down, it goes off with every stroke of the pump.)
export const automaticWeapon = (weapon: WeaponKind) => weapon === "machineGun" || weapon === "smg" || weapon === "shotgun";
export const weaponProfiles = {
  pistol: {
    magazine: 8,
    reserve: 40,
    shotTicks: 6,
    reloadTicks: 36,
    damage: 25,
    projectileSpeed: infantryMuzzleVelocity,
    muzzle: 0.7,
    label: "PISTOL",
  },
  flamethrower: {
    magazine: 240,
    reserve: 0,
    shotTicks: 1,
    reloadTicks: 30,
    damage: 1,
    projectileSpeed: 30,
    muzzle: 1,
    label: "FLAMETHROWER",
  },
  rifle: {
    magazine: 30,
    reserve: 120,
    shotTicks: 6,
    reloadTicks: 30,
    damage: 25,
    projectileSpeed: infantryMuzzleVelocity,
    muzzle: 1.08,
    label: "AR-01 / SEMI-AUTO RIFLE",
  },
  serviceRifle: {
    magazine: 5,
    reserve: 60,
    shotTicks: 18,
    reloadTicks: 48,
    damage: 50,
    projectileSpeed: infantryMuzzleVelocity,
    muzzle: 1.2,
    label: "SERVICE RIFLE / BOLT ACTION",
  },
  machineGun: {
    magazine: 60,
    reserve: 240,
    shotTicks: 3,
    reloadTicks: 45,
    damage: 25,
    projectileSpeed: infantryMuzzleVelocity,
    muzzle: 1.27,
    label: "LIGHT MACHINE GUN",
  },
  shotgun: {
    magazine: 6,
    reserve: 24,
    shotTicks: 22,
    reloadTicks: 15,
    damage: 18,
    projectileSpeed: infantryMuzzleVelocity,
    muzzle: 0.9,
    label: "SHOTGUN",
  },
  smg: {
    magazine: 32,
    reserve: 128,
    shotTicks: 4,
    reloadTicks: 66,
    damage: 26,
    projectileSpeed: infantryMuzzleVelocity,
    muzzle: 0.8,
    label: "SUBMACHINE GUN",
  },
  // Lies on the ground as a weapon does, but hangs from the belt once taken
  // up (Soldier.club) and is swung with the melee key; never held as a weapon.
  club: { magazine: 0, reserve: 0, shotTicks: 1, reloadTicks: 1, damage: 0, projectileSpeed: 1, muzzle: 0, label: "TRENCH CLUB" },
};

const kindOf = (role: WeaponStats["role"]): WeaponKind =>
  role === "pistol"
    ? "pistol"
    : role === "machineGun" || role === "emplaced"
      ? "machineGun"
      : role === "shotgun"
        ? "shotgun"
        : role === "submachineGun"
          ? "smg"
          : role === "semiAuto"
            ? "rifle"
            : "serviceRifle";
const factionProfiles = new Map(
  weaponStats.map((stats) => {
    const kind = kindOf(stats.role);
    return [
      stats.name,
      {
        kind,
        stats,
        profile: {
          ...weaponProfiles[kind],
          magazine: stats.magazine,
          reserve: stats.reserve,
          shotTicks: shotInterval(stats),
          reloadTicks: reloadDuration(stats),
          damage: stats.damage.chest,
          projectileSpeed: gameMuzzleVelocity(stats),
          label: stats.name,
        },
      },
    ] as const;
  }),
);

type EquippedWeapon = { weapon: WeaponKind; weaponId?: string } & FittedGun;
function factionProfile({ weapon, weaponId }: EquippedWeapon) {
  const faction = weaponId ? factionProfiles.get(weaponId === "P08" ? "P08 Luger" : weaponId) : undefined;
  return faction?.kind === weapon ? faction : undefined;
}
type Profile = (typeof weaponProfiles)[WeaponKind];
// Asked for many times a tick: each fitted gun's numbers are worked out once.
const fittedProfiles = new Map<Profile, Map<FittingRules, Profile>>();
function fittedProfile(plain: Profile, rules: FittingRules): Profile {
  let fitted = fittedProfiles.get(plain);
  if (!fitted) fittedProfiles.set(plain, (fitted = new Map()));
  let profile = fitted.get(rules);
  if (!profile)
    fitted.set(
      rules,
      (profile = {
        ...plain,
        magazine: Math.round(plain.magazine * (rules.magazine ?? 1)),
        reloadTicks: Math.round(plain.reloadTicks * (rules.reload ?? 1)),
      }),
    );
  return profile;
}
/** A weapon's numbers; given the soldier who holds it, with what is fitted to it. */
export function weaponProfile(p: EquippedWeapon): Profile {
  const gun = factionProfile(p);
  if (!gun) return weaponProfiles[p.weapon];
  const rules = p.fitting && fittingOn(p, gun.stats);
  return rules ? fittedProfile(gun.profile, rules) : gun.profile;
}
/** What is fitted to the gun in his hands does, if anything. */
export const heldFitting = (p: EquippedWeapon): FittingRules | undefined => (p.fitting ? fittingOn(p, equippedStats(p)) : undefined);
export function equippedStats(p: EquippedWeapon): WeaponStats | undefined {
  return factionProfile(p)?.stats;
}

/**
 * The places in a side's roster that carry the light machine gun: one man in
 * twenty, about what a platoon of 1918 had (Cody, 2026-12-31), and one in the
 * small sides from twelve men up.
 */
export function gunnerSlots(teamSize: number): number[] {
  const count = teamSize < 12 ? 0 : Math.max(1, Math.round(teamSize / 20));
  return Array.from({ length: count }, (_, i) => Math.floor(((i + 0.5) * teamSize) / count));
}
export function rosterWeapon(index: number, teamSize: number, human: boolean, trenches = false, lightMachineGuns = true): WeaponKind {
  if (human || !lightMachineGuns) return trenches ? "serviceRifle" : "rifle";
  if (gunnerSlots(teamSize).includes(index)) return "machineGun";
  return trenches ? "serviceRifle" : "rifle";
}

export const weaponMount = { x: 0.18, y: 0.36, z: -0.5 };
export const armLengths = { upper: 0.34, forearm: 0.36 };
export function boltMotion(p: { weapon: WeaponKind; weaponId?: string; lastShotAt: number; reloadAt: number; hp: number }, tick: number) {
  if ((p.weapon !== "serviceRifle" && p.weapon !== "shotgun") || p.reloadAt || p.hp <= 0) return null;
  // Keep the original pose curve, scaled to the current mechanical cycle.
  const age = ((tick - p.lastShotAt) / weaponProfile(p).shotTicks) * 36;
  if (age < 5 || age >= 33) return null;
  const ease = (a: number, b: number) => {
    const t = Math.max(0, Math.min(1, (age - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  // A pump is worked by the hand already on it, back and forward.
  if (p.weapon === "shotgun") return { lift: 0, pull: ease(6, 15) * (1 - ease(17, 27)), reach: 0, pump: true };
  return {
    lift: ease(5, 9) * (1 - ease(27, 32)),
    pull: ease(9, 17) * (1 - ease(20, 27)),
    reach: ease(5, 9) * (1 - ease(28, 33)),
    pump: false,
  };
}

// Mechanical sounds/events follow the same normalized phases as the animations.
export function serviceRifleAction(
  p: { weapon: WeaponKind; weaponId?: string; lastShotAt: number; reloadAt: number; hp: number },
  tick: number,
) {
  if ((p.weapon !== "serviceRifle" && p.weapon !== "shotgun") || p.hp <= 0) return null;
  const profile = weaponProfile(p);
  // Shells pushed into the tube have a cue of their own (weapon-handling.ts).
  if (p.weapon === "shotgun" && p.reloadAt) return null;
  if (p.reloadAt) {
    const remaining = p.reloadAt - tick;
    return remaining === Math.round((profile.reloadTicks * 90) / 96)
      ? "boltOpen"
      : remaining === Math.round(profile.reloadTicks / 2)
        ? "clip"
        : remaining === Math.round((profile.reloadTicks * 12) / 96)
          ? "boltClose"
          : null;
  }
  const age = tick - p.lastShotAt;
  return age === Math.round((profile.shotTicks * 9) / 36)
    ? "boltOpen"
    : age === Math.round((profile.shotTicks * 28) / 36)
      ? "boltClose"
      : null;
}
