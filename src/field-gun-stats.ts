// Crewable field guns (src/field-guns.ts): each army's quick-firing field gun
// laid over open sights, as they were against the first tanks. The German
// 7.7 cm FK 96 n.A., the British QF 18-pounder and the French Canon de 75
// mle 1897. Pure numbers and names, no game state.
import type { ExplosionProfile } from "./destruction";
import type { FactionId } from "./loadouts";

export type FieldGunModel = "fk96" | "qf18" | "m1897";
export type FieldGunShell = "ap" | "he";

export interface FieldGunSpec {
  model: FieldGunModel;
  name: string;
  // The short name used in prompts ("Man the 18-pounder").
  short: string;
  calibre: string;
  // Ticks for a lone gunner to open the breech, load and close it.
  reloadTicks: number;
  // Metres a second the shell is drawn crossing the field. Muzzle velocities
  // were 465 (FK 96), 492 (18-pdr) and 575 m/s (75): kept in that order,
  // slowed a little so the shell can be seen.
  shellSpeed: number;
  // What each round is called on the casualty card.
  rounds: Record<FieldGunShell, string>;
}

export const fieldGunSpecs: Record<FieldGunModel, FieldGunSpec> = {
  fk96: {
    model: "fk96",
    name: "7.7 cm FK 96 n.A.",
    short: "FK 96",
    calibre: "77 mm",
    reloadTicks: 150,
    shellSpeed: 400,
    rounds: { ap: "7.7 cm K-Granate (armour)", he: "7.7 cm Feldkanonengranate" },
  },
  qf18: {
    model: "qf18",
    name: "QF 18-pounder",
    short: "18-pounder",
    calibre: "84 mm",
    reloadTicks: 150,
    shellSpeed: 420,
    rounds: { ap: "18-pdr armour-piercing shot", he: "18-pdr high explosive" },
  },
  // The 75's quick-acting Nordenfelt screw breech and recoil that left the
  // gun laid were the marvel of 1914: it loads a little faster.
  m1897: {
    model: "m1897",
    name: "Canon de 75 mle 1897",
    short: "75",
    calibre: "75 mm",
    reloadTicks: 126,
    shellSpeed: 450,
    rounds: { ap: "Obus de 75 perforant", he: "Obus explosif de 75" },
  },
};

const byFaction: Record<FactionId, FieldGunModel> = {
  british: "qf18",
  anzac: "qf18",
  trainingBlue: "qf18",
  german: "fk96",
  ottoman: "fk96",
  trainingRed: "fk96",
  french: "m1897",
};
export const fieldGunFor = (faction: FactionId | undefined): FieldGunModel => byFaction[faction ?? "british"] ?? "qf18";
export const fieldGunModelOf = (name: string): FieldGunModel | undefined =>
  Object.values(fieldGunSpecs).find((s) => s.name === name)?.model;

export const fieldGunRules = {
  // How far either side of where the trail was dug in a bot's crew lays it.
  // A player swings the whole gun round, trail and all, as far as he likes.
  traverse: 0.62,
  // Radians a tick the gun turns and tips. A player's gun keeps up with his
  // mouse, and only a big swing shows its weight (120° and 60° a second). Bots
  // keep the slow handwheels their battles were balanced with (17° and 7°).
  playerRate: { yaw: (120 * Math.PI) / 180 / 30, pitch: (60 * Math.PI) / 180 / 30 },
  botRate: { yaw: 0.3 / 30, pitch: 0.12 / 30 },
  pitchMin: -0.1,
  pitchMax: 0.24,
  // A second soldier of the gun's side standing at the loader's place behind
  // the shield's right half cuts the time to reload to this share.
  loaderShare: 0.6,
  loaderReach: 1.3,
  // Open sights over the shield: rounds go where they are laid, nearly.
  spread: 0.0035,
  range: 260,
  // Hit points against blasts (src/emplacements.ts damageEmplacements); a gun
  // knocked out is put right this long after.
  durability: 420,
  restoreTicks: 75 * 30,
  // Interact this close to the layer's seat to man the gun.
  mountReach: 2.1,
  // An enemy hull pushing this far over the gun crushes it.
  crushReach: 0.4,
  // Geometry, metres from the middle of the axle on the ground: the trunnion
  // (bore height), barrel ahead of it, shield across in front of the axle.
  boreHeight: 1.04,
  barrelLength: 2.25,
  shield: { forward: 0.16, halfWidth: 0.72, bottom: 0.36, top: 1.52 },
  // The layer kneels left of the trail behind the shield; the loader right.
  seat: { back: 1.02, side: -0.52 },
  loader: { back: 1.02, side: 0.6 },
  // The layer's eye at his sight, just behind the shield's sighting port.
  sight: { back: 0.28, side: -0.4, up: 0.06 },
};

// An armour-piercing round through a tank's plates: two immobilise it (its
// hull falls below tankImmobilizedBelow), three knock it out. One may kill
// or wound the crewman inside.
export const fieldGunArmour = { hull: 200, crew: 0.4, crewDamage: 60, soldier: 220 };

// High explosive: more than a tank's 57 mm shell, far less than a heavy
// battery's; bursts on contact and leaves the ground (and routes) alone.
export const fieldGunHeProfile: ExplosionProfile = {
  kind: "field-gun-he",
  radius: 6.5,
  damage: 170,
  structuralRadius: 3.5,
  structuralDamage: 190,
  craterRadius: 0,
  craterDepth: 0,
  terrainReach: 0,
};
// Solid shot striking anything but armour: it smashes through cover with a
// little splinter, nothing like a burst.
export const fieldGunApProfile: ExplosionProfile = {
  kind: "field-gun-ap",
  radius: 1.6,
  damage: 80,
  structuralRadius: 1.4,
  structuralDamage: 230,
  craterRadius: 0,
  craterDepth: 0,
  terrainReach: 0,
};
// Share of an HE burst's structural damage a tank's plates take.
export const fieldGunHeOnArmour = 0.72;

export const fieldGunReloadTicks = (model: FieldGunModel, loader: boolean) =>
  Math.round(fieldGunSpecs[model].reloadTicks * (loader ? fieldGunRules.loaderShare : 1));
