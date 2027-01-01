import { beginWeaponChange, switchRules } from "./weapon-handling";
import { fittingFor } from "./gun-fittings";
import { gunOf, masteryFor, reserveCarried } from "./class-mastery";
import type { Soldier } from "./sim-types";
import { carriesPistol } from "./soldier-classes";
import { equippedStats, gunnerSlots, weaponProfile, type WeaponKind } from "./weapons";
import { issuedTo, weaponStats, type WeaponRole } from "./weapon-stats";
import { mapTraits } from "./map-traits";
export type FactionId = "british" | "german" | "french" | "anzac" | "ottoman" | "trainingBlue" | "trainingRed";
export type Loadout =
  "rifleman" | "marksman" | "periscope" | "support" | "emplacement" | "antiTank" | "mortar" | "medic" | "sapper" | "assault" | "spy";
export const loadoutIds: Loadout[] = [
  "rifleman",
  "marksman",
  "periscope",
  "support",
  "emplacement",
  "antiTank",
  "mortar",
  "medic",
  "sapper",
  "assault",
  "spy",
];
export type WeaponSlot = "primary" | "sidearm";
export interface WeaponState {
  kind: WeaponKind;
  id: string;
  ammo: number;
  reserve: number;
  nextShot: number;
  lastShotAt: number;
}
function factionWeapons(faction: FactionId) {
  const find = (role: WeaponRole) => weaponStats.find((w) => issuedTo(w, faction) && w.role === role)?.name;
  const name = (role: WeaponRole) => find(role)!;
  // Only the armies that fight indoors have a carbine; the Gallipoli armies
  // have no light machine gun and no anti-tank kit (no tanks before 1916).
  return {
    rifle: name("rifle"),
    semiAuto: find("semiAuto"),
    carbine: find("carbine"),
    scoped: name("scoped"),
    periscope: find("periscope"),
    support: find("machineGun"),
    antiTank: find("antiTank"),
    pistol: name("pistol"),
  };
}
export const factions = {
  british: { name: "Britain", shirt: "#77745a", trousers: "#68644f", helmet: "#62644e", ...factionWeapons("british") },
  german: { name: "Imperial Germany", shirt: "#66776c", trousers: "#58645d", helmet: "#4e5d53", ...factionWeapons("german") },
  french: { name: "France", shirt: "#728d9a", trousers: "#627f8c", helmet: "#526c79", ...factionWeapons("french") },
  // Gallipoli, 1915. Sun-faded khaki drill and a felt hat for the Australians
  // and New Zealanders; khaki-brown wool and the cloth kabalak for the Ottomans.
  // `helmet` is the hat's colour: neither army had steel helmets in 1915.
  anzac: { name: "ANZAC", shirt: "#8f8160", trousers: "#7d7154", helmet: "#76654a", ...factionWeapons("anzac") },
  ottoman: { name: "Ottoman Empire", shirt: "#776c4c", trousers: "#6a6045", helmet: "#94855d", ...factionWeapons("ottoman") },
  trainingBlue: {
    name: "Blue training",
    shirt: "#597f91",
    trousers: "#4d5853",
    helmet: "#586c68",
    rifle: "AR-01",
    semiAuto: undefined,
    carbine: undefined,
    scoped: "Scoped training rifle",
    periscope: undefined,
    support: "Training LMG",
    antiTank: undefined,
    pistol: "Training pistol",
  },
  trainingRed: {
    name: "Red training",
    shirt: "#9f685a",
    trousers: "#62594b",
    helmet: "#796d57",
    rifle: "AR-01",
    semiAuto: undefined,
    carbine: undefined,
    scoped: "Scoped training rifle",
    periscope: undefined,
    support: "Training LMG",
    antiTank: undefined,
    pistol: "Training pistol",
  },
};
// A debug override (?factions=anzac,ottoman) that dresses both sides of any
// map in other armies, to try a faction's kit on familiar ground.
export const factionOverride: Partial<Record<"blue" | "red", FactionId>> = {};
export function parseFactionOverride(value: string | null): Partial<Record<"blue" | "red", FactionId>> {
  if (!value) return {};
  const ids = value === "gallipoli" ? ["anzac", "ottoman"] : value.split(",");
  const known = (id?: string): id is FactionId => !!id && id in factions;
  return { ...(known(ids[0]) ? { blue: ids[0] } : {}), ...(known(ids[1]) ? { red: ids[1] } : {}) };
}
export function factionFor(map: { id: string }, team: "blue" | "red"): FactionId {
  const override = factionOverride[team];
  if (override) return override;
  return mapTraits(map).armies[team];
}
// How a side's bots split across the roles. Most carry the plain service
// rifle; the rest are spread through the roster so every squad has a mix:
// light machine gunners (the roster's machine-gun slots, src/weapons.ts
// rosterWeapon), gunners who set up an emplaced gun, marksmen with scoped
// rifles, where tanks fight, the anti-tank kit, and on maps with artillery,
// a trench mortar or two (src/bot-mortar.ts), stretcher bearers (src/medic.ts) and
// sappers with wire cutters and charges (src/sapper.ts). One bot of a side may come
// back as a spy (src/bot-spy.ts). No bot is an assault man: hardly a soldier of the
// real war had a self-loading rifle, so only players carry one (Cody, 2026-12-31).
export const rosterShares = { emplacement: 0.06, marksman: 0.06, antiTank: 0.06, mortar: 0.04, medic: 0.04, sapper: 0.04 };
const rosterCache = new Map<string, Loadout[]>();
export function rosterRoles(size: number, tanks = false, mortars = false): Loadout[] {
  const key = `${size}:${tanks}:${mortars}`;
  const cached = rosterCache.get(key);
  if (cached) return cached;
  const roles: Loadout[] = Array.from({ length: size }, () => "rifleman");
  for (const i of gunnerSlots(size)) roles[i] = "support";
  const count = (share: number, from: number) => (size >= from ? Math.max(1, Math.round(size * share)) : 0);
  const spread: [Loadout, number, number][] = [
    ["marksman", count(rosterShares.marksman, 12), 0.2],
    ["emplacement", count(rosterShares.emplacement, 10), 0.7],
    ["antiTank", tanks ? count(rosterShares.antiTank, 8) : 0, 0.45],
    ["mortar", mortars ? count(rosterShares.mortar, 16) : 0, 0.85],
    ["medic", count(rosterShares.medic, 10), 0.55],
    // Where tanks fight one man is enough: the anti-tank men have charges for the wire too.
    ["sapper", tanks ? (size >= 24 ? 1 : 0) : count(rosterShares.sapper, 10), 0.3],
  ];
  for (const [role, n, phase] of spread)
    for (let i = 0; i < n; i++) {
      // Slot 0 is the player's on the blue side; step past taken slots.
      let at = Math.max(1, Math.floor(((i + phase) * size) / n));
      for (let tries = 0; roles[at] !== "rifleman" && tries < size; tries++) at = 1 + (at % (size - 1));
      if (roles[at] === "rifleman") roles[at] = role;
    }
  rosterCache.set(key, roles);
  return roles;
}
export function rosterLoadout(index: number, size: number, kind: WeaponKind, tanks = false, mortars = false): Loadout {
  if (kind === "machineGun") return "support";
  const role = rosterRoles(size, tanks, mortars)[index] ?? "rifleman";
  // A machine-gun slot without the gun (a human's, say) carries a rifle.
  return role === "support" ? "rifleman" : role;
}
// What a map issues its riflemen: the service rifle, the Training Grounds'
// semi-automatic trainer, or a carbine for fighting inside a fort.
// "1914": the service rifle, but no light machine gun (MapDefinition.era).
export type Kit = "service" | "trainer" | "carbine" | "1914";
export const kitFor = (map: { id: string; fort?: unknown; sky?: unknown; era?: 1914 }): Kit =>
  mapTraits(map).testRange ? "trainer" : map.fort || map.sky ? "carbine" : map.era === 1914 ? "1914" : "service";
// In August 1914 neither army had a light machine gun: the Lewis gun and the
// MG 08/15 came in 1915-16. Machine guns were Maxims, two to a battalion.
export const lightMachineGuns = (map: { era?: 1914 }, faction: FactionId) => map.era !== 1914 && !!factions[faction].support;
// The emplaced gun a side sets up: the BEF of 1914 still had the Maxim, which
// the Vickers was replacing.
export function emplacedGunName(faction: FactionId | undefined, era?: 1914) {
  if (era === 1914 && faction === "british") return weaponStats.find((w) => w.id === "maxim-303")!.name;
  return weaponStats.find((w) => w.role === "emplaced" && w.faction === faction)?.name ?? weaponStats.find((w) => w.id === "vickers")!.name;
}
export const riflemanWeapon = (faction: FactionId, kit: Kit) => (kit === "carbine" && factions[faction].carbine) || factions[faction].rifle;
/** `everyPistol`: whatever his class, as in missions and training; a battle gives one only to the kits that carry it. */
export function equipLoadout(p: Soldier, loadout: Loadout, kit: Kit = "service", everyPistol = true) {
  const trainer = kit === "trainer";
  p.loadout = loadout;
  p.pendingLoadout = loadout;
  p.mastery = masteryFor(p.masteries, loadout);
  p.fitting = undefined;
  p.equippedSlot = "primary";
  p.scavenged = false;
  p.club = p.slung = undefined;
  p.weaponDropped = false;
  const f = factions[p.faction ?? "british"];
  const make = (kind: WeaponKind, id: string): WeaponState => {
    const profile = weaponProfile({ weapon: kind, weaponId: id });
    return { kind, id, ammo: profile.magazine, reserve: profile.reserve, nextShot: 0, lastShotAt: -1000 };
  };
  const antiTank = loadout === "antiTank" ? f.antiTank : undefined;
  // Only ANZAC has a periscope rifle; anyone else asking gets the scoped rifle.
  const periscope = loadout === "periscope" ? (f.periscope ?? f.scoped) : undefined;
  // An army without a light machine gun (Gallipoli, 1915) sends Support out
  // with the service rifle.
  const gunner = loadout === "support" && !!f.support && kit !== "1914";
  const semiAuto = loadout === "assault" ? f.semiAuto : undefined;
  const chosen = gunOf(p);
  p.inventory = {
    primary: chosen
      ? make(chosen.kind, chosen.id)
      : make(
          gunner ? "machineGun" : semiAuto || (trainer && loadout === "rifleman") ? "rifle" : "serviceRifle",
          gunner
            ? f.support!
            : loadout === "marksman"
              ? f.scoped
              : (semiAuto ?? periscope ?? antiTank ?? riflemanWeapon(p.faction ?? "british", kit)),
        ),
    ...((everyPistol || carriesPistol(loadout)) && { sidearm: make("pistol", f.pistol) }),
  };
  p.inventory.primary.reserve = reserveCarried(p, p.inventory.primary.reserve);
  // A player's own gun in a battle, and none that is not his kit's from the start (a spy's, or a packed gun's rifle).
  const main = { weapon: p.inventory.primary.kind, weaponId: p.inventory.primary.id };
  if (!everyPistol && !pistolOnly(p)) p.fitting = fittingFor(p.masteries, equippedStats(main));
  p.inventory.primary.ammo = weaponProfile({ ...main, fitting: p.fitting }).magazine;
  // The set-up kits leave only the pistol in hand, and a spy has no rifle but the one he takes.
  if (pistolOnly(p)) p.equippedSlot = "sidearm";
  const primary = p.inventory[p.equippedSlot]!;
  p.ammo = primary.ammo;
  p.reserve = primary.reserve;
  p.nextShot = primary.nextShot;
  p.lastShotAt = primary.lastShotAt;
  p.weapon = primary.kind;
  p.weaponId = primary.id;
  p.reloadAt = 0;
  p.aimSince = -1;
  p.weaponChange = undefined;
  p.aimMotion = undefined;
  // A fresh life brings a whole mirror.
  p.periscope = undefined;
}
/** Carries no main gun he could take in hand: a set-up kit, or a spy before he has taken a rifle. */
export const pistolOnly = (p: Pick<Soldier, "loadout" | "scavenged">) =>
  p.loadout === "emplacement" || p.loadout === "mortar" || (p.loadout === "spy" && !p.scavenged);
/** Whether his kit leaves him a weapon there to draw. Slots come from player input: only the two a soldier carries. */
export function canDraw(p: Pick<Soldier, "loadout" | "scavenged" | "inventory">, slot: WeaponSlot) {
  if (slot !== "primary" && slot !== "sidearm") return false;
  if (pistolOnly(p) && slot === "primary" && p.inventory?.primary.kind !== "flamethrower") return false;
  return !!p.inventory?.[slot];
}
export function switchWeapon(p: Soldier, slot: WeaponSlot, tick: number) {
  if (!p.inventory || !canDraw(p, slot) || p.equippedSlot === slot || p.hp <= 0 || p.mantle || p.melee || tick < p.throwUntil) return false;
  beginWeaponChange(p, tick);
  const old = p.inventory[p.equippedSlot ?? "primary"]!;
  Object.assign(old, { ammo: p.ammo, reserve: p.reserve, nextShot: p.nextShot, lastShotAt: p.lastShotAt });
  const next = p.inventory[slot]!;
  p.equippedSlot = slot;
  p.weapon = next.kind;
  p.weaponId = next.id;
  p.ammo = next.ammo;
  p.reserve = next.reserve;
  p.lastShotAt = next.lastShotAt;
  p.nextShot = Math.max(next.nextShot, tick + switchRules.readyTicks);
  p.reloadAt = 0;
  p.triggerHeld = true;
  p.triggerPressed = false;
  p.aimSince = -1;
  p.recoilPitch = p.recoilYaw = p.recoilShots = 0;
  return true;
}
export const scoped = (p: Pick<Soldier, "loadout" | "weapon" | "equippedSlot">) =>
  p.loadout === "marksman" && p.weapon === "serviceRifle" && p.equippedSlot !== "sidearm";
