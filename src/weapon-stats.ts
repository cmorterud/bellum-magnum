// Live balance shared by the faction loadouts, simulation and Armory.
import type { FactionId } from "./loadouts";

export type HitZone = "head" | "chest" | "stomach" | "arms" | "legs";
export const hitZones: { id: HitZone; label: string; where: string }[] = [
  { id: "head", label: "Head", where: "above the shoulders" },
  { id: "chest", label: "Chest", where: "shoulders to the lower ribs" },
  { id: "stomach", label: "Stomach", where: "lower ribs to the hips" },
  { id: "arms", label: "Arms", where: "outside the torso, shoulder to hand" },
  { id: "legs", label: "Legs", where: "below the hips" },
];
const plainNames: Record<string, string> = { "Trench gun": "Shotgun", "Wex-inspired flame kit": "Flamethrower" };
/** A weapon's name as the battle screen says it: its own, or plain words where that means nothing. */
export const weaponName = (id: string) => plainNames[id] ?? id;

export const soldierHealth = 100;
// A tank's hull points (src/tanks.ts), and the share below which it has thrown a track.
export const tankHullPoints = 600;
export const tankImmobilizedBelow = 0.35;

// Bullets fly below real speed (about four fifths), so a running man needs
// leading across a field but not across a street, and a round is still seen on
// its way. They were half as fast until Cody asked for faster ones (2026-12-31). Every weapon an infantryman carries (rifles, carbines, scoped and
// periscope rifles, light machine guns, anti-tank rifles) fires at one speed,
// so leading a target is the same skill whatever kit you picked. Pistols and
// emplaced guns keep their real differences through one scale, which puts the
// SMLE's 744 m/s at the infantry speed.
export const infantryMuzzleVelocity = 600;
export const bulletSpeedScale = infantryMuzzleVelocity / 744;

export type WeaponRole =
  | "rifle"
  | "semiAuto"
  | "carbine"
  | "scoped"
  | "periscope"
  | "pistol"
  | "machineGun"
  | "emplaced"
  | "antiTank"
  // Found on the field, never issued (src/close-quarters.ts).
  | "shotgun"
  | "submachineGun";
export const roleLabels: Record<WeaponRole, string> = {
  rifle: "Bolt-action rifle",
  semiAuto: "Semi-automatic rifle",
  carbine: "Bolt-action carbine",
  scoped: "Scoped rifle",
  periscope: "Periscope rifle",
  pistol: "Pistol",
  machineGun: "Light machine gun",
  emplaced: "Emplaced machine gun",
  antiTank: "Anti-tank",
  shotgun: "Pump-action shotgun",
  submachineGun: "Submachine gun",
};

export interface WeaponStats {
  id: string;
  name: string;
  faction: FactionId;
  // Other armies that carry the same weapon, with the same stats: the
  // Australians and New Zealanders at Gallipoli fought with British rifles.
  alsoIssuedTo?: FactionId[];
  // Shown in the Armory when the game's pick for an army is a best guess.
  approximate?: string;
  role: WeaponRole;
  round: string;
  historical: {
    // Metres per second.
    muzzleVelocity: number;
    // Rounds per minute, as a range where sources differ.
    rate?: [number, number];
    note: string;
  };
  // Rounds fired per minute in play.
  roundsPerMinute: number;
  // Pellets thrown by one shot, each doing `damage`, and the half-angle of the
  // cone they spread through (radians).
  pellets?: number;
  spread?: number;
  // Loaded a round at a time: `reloadSeconds` is for one, and the trigger
  // breaks off the loading.
  shellByShell?: boolean;
  // Rounds loaded by one reload, and carried spare.
  magazine: number;
  reserve: number;
  reloadSeconds: number;
  damage: Record<HitZone, number>;
  // What a hit does when a bot fires it, for the zones where that is less than a player's.
  botDamage?: Partial<Record<HitZone, number>>;
  // Pistols and carbines lose damage past this range (metres).
  falloff?: { start: number; end: number; minimum: number };
  summary: string;
  // Anti-tank weapons: what a round that strikes a tank's plates does. Hull
  // points come off the tank's 600; a round through the vision slits counts
  // `slit` times over. `crew` is the chance a round wounds the crewman inside
  // by `crewDamage` (splinters off the inside of the plate).
  armour?: { hull: number; slit: number; crew: number; crewDamage: number };
}

// A bolt-action rifle's chest hit kills when a player fires it (Cody, 2026-12-29).
// A bot's leaves a man at full health standing (#31), since most of what hits a
// player is a bot's rifle; the head kills from anyone.
const rifleDamage = { head: 150, chest: 120, stomach: 65, arms: 35, legs: 40 };
// The Assault rifles: a shot for every pull of the trigger, so three to the chest
// up close and four across a field (Cody, 2026-12-29).
const semiAutoDamage = { head: 100, chest: 40, stomach: 36, arms: 22, legs: 25 };
const semiAutoFalloff = { start: 40, end: 80, minimum: 0.7 };
const botRifleDamage = { chest: 85 };
// A sniper's rifle also kills with one hit to the stomach when a player fires it, which
// sets it apart from the plain rifle (Cody, 2026-12-29). A bot's still needs two there.
const scopedDamage = { head: 150, chest: 120, stomach: 110, arms: 45, legs: 50 };
const botScopedDamage = { stomach: 80 };
const machineGunDamage = { head: 70, chest: 38, stomach: 34, arms: 20, legs: 22 };
const pistolFalloff = { start: 25, end: 50, minimum: 0.6 };
// A short barrel: full damage across any room or corridor, less across open ground.
const carbineFalloff = { start: 25, end: 60, minimum: 0.7 };
// Carbines are issued for close quarters (Fort Vaux): the same round and
// magazine as the rifle, worked faster, from a shorter weapon.
const carbineRoundsPerMinute = 70;
const everyArmy: FactionId[] = ["german", "french", "anzac", "ottoman"];

export const weaponStats: WeaponStats[] = [
  // Close-quarters weapons, found in the trenches and on the dead by either
  // side on every front, whatever the year (Cody, 2026-12-22: fun first).
  {
    id: "trench-gun",
    name: "Trench gun",
    faction: "british",
    alsoIssuedTo: everyArmy,
    role: "shotgun",
    round: "12-gauge buckshot",
    historical: {
      muzzleVelocity: 380,
      note: "The Winchester M1897 cut down for the trenches: six shells, a slotted heat shield, and a shot for every stroke of the pump while the trigger is held.",
    },
    roundsPerMinute: 62,
    pellets: 9,
    spread: 0.042,
    shellByShell: true,
    magazine: 6,
    reserve: 24,
    reloadSeconds: 0.5,
    damage: { head: 26, chest: 18, stomach: 16, arms: 9, legs: 10 },
    falloff: { start: 9, end: 28, minimum: 0.2 },
    summary: "Nine pellets a shot. Clears a trench bay; useless across open ground. Hold the trigger and work the pump.",
  },
  {
    id: "mp18",
    name: "MP 18",
    faction: "german",
    alsoIssuedTo: ["british", "french", "anzac", "ottoman"],
    role: "submachineGun",
    round: "9×19 mm",
    historical: {
      muzzleVelocity: 380,
      rate: [350, 450],
      note: "The first submachine gun to see real service, fed from a 32-round snail drum on its left side.",
    },
    roundsPerMinute: 450,
    magazine: 32,
    reserve: 128,
    reloadSeconds: 2.2,
    damage: { head: 46, chest: 26, stomach: 23, arms: 15, legs: 16 },
    falloff: { start: 14, end: 40, minimum: 0.4 },
    summary: "Thirty-two rounds as fast as you can hold them down, and handy from the hip. Fades past fifteen metres.",
  },
  // The Assault class's self-loading rifles. All three were real, and rarer
  // than the game has them (Cody, 2026-12-29: fun first).
  {
    id: "farquhar-hill",
    name: "Farquhar-Hill",
    faction: "british",
    alsoIssuedTo: ["anzac"],
    approximate: "Britain ordered these in 1918 and the war ended before they were made.",
    role: "semiAuto",
    round: ".303 British",
    historical: { muzzleVelocity: 732, note: "A self-loading rifle fed from a 19-round drum under the action." },
    roundsPerMinute: 138,
    magazine: 19,
    reserve: 76,
    reloadSeconds: 2.8,
    damage: semiAutoDamage,
    falloff: semiAutoFalloff,
    summary: "Nineteen rounds in the drum: the most shots before a reload, and the longest reload.",
  },
  {
    id: "mondragon",
    name: "Mondragón FSK 15",
    faction: "german",
    alsoIssuedTo: ["ottoman"],
    approximate: "Germany gave these to its airmen; mud stopped them in the trenches.",
    role: "semiAuto",
    round: "7×57 mm",
    historical: { muzzleVelocity: 760, note: "A Mexican design built in Switzerland, gas-worked, with a 10-round box." },
    roundsPerMinute: 150,
    magazine: 10,
    reserve: 80,
    reloadSeconds: 1.9,
    damage: semiAutoDamage,
    falloff: semiAutoFalloff,
    summary: "Ten quick rounds and a quick reload. Hits as hard as the others, and reaches as far.",
  },
  {
    id: "winchester-1907",
    name: "Winchester 1907",
    faction: "french",
    approximate: "France bought a few thousand, mostly for its airmen. Its own RSC 1917 held only five rounds.",
    role: "semiAuto",
    round: ".351 Winchester",
    historical: { muzzleVelocity: 570, note: "An American hunting rifle: a short, heavy self-loader with a 10-round box." },
    roundsPerMinute: 164,
    magazine: 10,
    reserve: 80,
    reloadSeconds: 1.8,
    damage: semiAutoDamage,
    falloff: { start: 30, end: 65, minimum: 0.7 },
    summary: "The fastest of the self-loaders, and the first to fade at range.",
  },
  {
    id: "smle",
    name: "SMLE Mk III",
    faction: "british",
    alsoIssuedTo: ["anzac"],
    role: "rifle",
    round: ".303 British",
    historical: { muzzleVelocity: 744, rate: [15, 30], note: "Two 5-round chargers; trained riflemen fired 15+ aimed rounds a minute." },
    roundsPerMinute: 55,
    magazine: 10,
    reserve: 60,
    reloadSeconds: 2.2,
    damage: rifleDamage,
    botDamage: botRifleDamage,
    summary: "Twice the magazine of its rivals, at the cost of a longer reload.",
  },
  {
    id: "smle-scoped",
    name: "Scoped SMLE",
    faction: "british",
    alsoIssuedTo: ["anzac"],
    role: "scoped",
    round: ".303 British",
    historical: { muzzleVelocity: 744, rate: [10, 15], note: "Sniper conversions with a side-mounted telescopic sight." },
    roundsPerMinute: 40,
    magazine: 10,
    reserve: 40,
    reloadSeconds: 2.4,
    damage: scopedDamage,
    botDamage: botScopedDamage,
    summary: "Slow to cycle; any hit to the head, chest or stomach kills.",
  },
  // Gallipoli, May 1915: Lance Corporal William Beech of the 2nd Battalion
  // built the first at Anzac, an SMLE clamped in a wooden frame with a box
  // periscope, fired by a wire from a lower grip, so the shooter stayed
  // below the parapet. Hundreds were made on the beach.
  {
    id: "smle-periscope",
    name: "Periscope rifle",
    faction: "anzac",
    role: "periscope",
    round: ".303 British",
    historical: {
      muzzleVelocity: 744,
      rate: [6, 10],
      note: "An SMLE in a wooden frame with two mirrors, fired by a wire from a lower grip. Accurate enough to snipe from below the parapet at the Nek and Quinn's Post, where the trenches were metres apart.",
    },
    roundsPerMinute: 30,
    magazine: 10,
    reserve: 40,
    reloadSeconds: 3.2,
    damage: rifleDamage,
    botDamage: botRifleDamage,
    summary: "Fires over the parapet with your head below it. A slow, loose aim, and the top mirror can be shot away.",
  },
  {
    id: "webley",
    name: "Webley Mk VI",
    faction: "british",
    alsoIssuedTo: ["anzac"],
    role: "pistol",
    round: ".455 Webley",
    historical: { muzzleVelocity: 190, rate: [20, 30], note: "Six-round top-break revolver." },
    roundsPerMinute: 120,
    magazine: 6,
    reserve: 24,
    reloadSeconds: 2.5,
    damage: { head: 80, chest: 45, stomach: 40, arms: 25, legs: 25 },
    falloff: pistolFalloff,
    summary: "Heaviest-hitting sidearm, but slow bullets and a slow reload.",
  },
  {
    id: "lewis",
    name: "Lewis Mk I",
    faction: "british",
    role: "machineGun",
    round: ".303 British",
    historical: {
      muzzleVelocity: 744,
      rate: [500, 600],
      note: "13 kg with its cooling shroud, fed from a 47-round pan on top. Fired from the hip on the move by assaulting sections; accurate on its bipod.",
    },
    roundsPerMinute: 450,
    magazine: 47,
    reserve: 282,
    reloadSeconds: 3.5,
    damage: machineGunDamage,
    summary: "A 47-round pan. Wild from the shoulder; set it down prone or on a parapet and it holds a line.",
  },
  {
    id: "gewehr98",
    name: "Gewehr 98",
    faction: "german",
    role: "rifle",
    round: "7.92×57 mm",
    historical: { muzzleVelocity: 878, rate: [12, 15], note: "Five-round stripper clip into an internal magazine." },
    roundsPerMinute: 55,
    magazine: 5,
    reserve: 60,
    reloadSeconds: 1.6,
    damage: { ...rifleDamage, stomach: 70 },
    botDamage: botRifleDamage,
    summary: "Fastest bullet and the hardest stomach hit; five rounds a clip.",
  },
  {
    id: "kar98az",
    name: "Karabiner 98AZ",
    faction: "german",
    role: "carbine",
    round: "7.92×57 mm",
    historical: { muzzleVelocity: 870, rate: [12, 15], note: "Short carbine carried by pioneers and assault troops." },
    roundsPerMinute: carbineRoundsPerMinute,
    magazine: 5,
    reserve: 60,
    reloadSeconds: 1.6,
    damage: { ...rifleDamage, stomach: 70 },
    botDamage: botRifleDamage,
    falloff: carbineFalloff,
    summary: "Short and quick to work in corridors; loses damage across open ground.",
  },
  {
    id: "gewehr98-scoped",
    name: "Scoped Gewehr 98",
    faction: "german",
    role: "scoped",
    round: "7.92×57 mm",
    historical: { muzzleVelocity: 878, rate: [10, 12], note: "Selected rifles fitted with commercial telescopic sights." },
    roundsPerMinute: 40,
    magazine: 5,
    reserve: 40,
    reloadSeconds: 1.8,
    damage: scopedDamage,
    botDamage: botScopedDamage,
    summary: "Flattest shot of the marksman rifles.",
  },
  {
    id: "p08",
    name: "P08 Luger",
    faction: "german",
    role: "pistol",
    round: "9×19 mm",
    historical: { muzzleVelocity: 350, rate: [30, 40], note: "Toggle-locked semi-automatic, eight-round magazine." },
    roundsPerMinute: 150,
    magazine: 8,
    reserve: 32,
    reloadSeconds: 1.5,
    damage: { head: 70, chest: 38, stomach: 34, arms: 20, legs: 22 },
    falloff: pistolFalloff,
    summary: "Quick to fire and reload.",
  },
  {
    id: "mg08-15",
    name: "MG 08/15",
    faction: "german",
    role: "machineGun",
    round: "7.92×57 mm",
    historical: {
      muzzleVelocity: 878,
      rate: [450, 500],
      note: "The MG 08 lightened with a shoulder stock and bipod: still about 18 kg with water in the jacket, fed from a 100-round belt in a drum on its side.",
    },
    roundsPerMinute: 450,
    magazine: 100,
    reserve: 400,
    reloadSeconds: 5,
    damage: machineGunDamage,
    summary: "A 100-round belt and a long reload. Heavy: fire it lying down or rested on cover.",
  },
  {
    id: "berthier",
    name: "Berthier Mle 1916",
    faction: "french",
    role: "rifle",
    round: "8 mm Lebel",
    historical: { muzzleVelocity: 700, rate: [12, 15], note: "Five-round en-bloc clip." },
    roundsPerMinute: 55,
    magazine: 5,
    reserve: 60,
    reloadSeconds: 1.6,
    damage: rifleDamage,
    botDamage: botRifleDamage,
    summary: "Standard French rifle; the slowest rifle bullet.",
  },
  {
    id: "berthier-carbine",
    name: "Berthier Mle 1892 M16",
    faction: "french",
    role: "carbine",
    round: "8 mm Lebel",
    historical: { muzzleVelocity: 637, rate: [12, 15], note: "Short carbine of the cavalry and artillery; five-round clip from 1916." },
    roundsPerMinute: carbineRoundsPerMinute,
    magazine: 5,
    reserve: 60,
    reloadSeconds: 1.6,
    damage: rifleDamage,
    botDamage: botRifleDamage,
    falloff: carbineFalloff,
    summary: "Short and quick to work in corridors; loses damage across open ground.",
  },
  {
    id: "lebel-scoped",
    name: "Scoped Lebel",
    faction: "french",
    role: "scoped",
    round: "8 mm Lebel",
    historical: { muzzleVelocity: 700, rate: [8, 10], note: "Tube magazine loaded one round at a time." },
    roundsPerMinute: 40,
    magazine: 8,
    reserve: 40,
    reloadSeconds: 3,
    damage: scopedDamage,
    botDamage: botScopedDamage,
    summary: "Eight rounds, but a slow round-by-round reload.",
  },
  {
    id: "ruby",
    name: "Ruby",
    faction: "french",
    role: "pistol",
    round: ".32 ACP",
    historical: { muzzleVelocity: 280, rate: [30, 40], note: "Compact semi-automatic, nine-round magazine." },
    roundsPerMinute: 150,
    magazine: 9,
    reserve: 36,
    reloadSeconds: 1.5,
    damage: { head: 60, chest: 32, stomach: 28, arms: 18, legs: 18 },
    falloff: pistolFalloff,
    summary: "The most rounds of the sidearms, and the lightest hit.",
  },
  {
    id: "chauchat",
    name: "Chauchat",
    faction: "french",
    role: "machineGun",
    round: "8 mm Lebel",
    historical: {
      muzzleVelocity: 725,
      rate: [240, 240],
      note: "9 kg, long-recoil action, fed from a half-moon 20-round magazine. Slow and clunking, but light enough to fire walking forward.",
    },
    roundsPerMinute: 240,
    magazine: 20,
    reserve: 240,
    reloadSeconds: 2.5,
    damage: machineGunDamage,
    summary: "Twenty rounds at a slow, steady clunk, with a quick magazine change.",
  },
  {
    id: "vickers",
    name: "Vickers",
    faction: "british",
    role: "emplaced",
    round: ".303 British",
    historical: { muzzleVelocity: 744, note: "Emplacement kit for British Support." },
    roundsPerMinute: 600,
    magazine: 250,
    reserve: 500,
    reloadSeconds: 6,
    damage: machineGunDamage,
    summary: "Long bursts from a fixed mount. The gun keeps its ammunition when you dismount.",
  },
  {
    id: "mg08",
    name: "MG 08",
    faction: "german",
    role: "emplaced",
    round: "7.92×57 mm",
    historical: { muzzleVelocity: 878, note: "Emplacement kit for Imperial German Support." },
    roundsPerMinute: 600,
    magazine: 250,
    reserve: 500,
    reloadSeconds: 6,
    damage: machineGunDamage,
    summary: "High ammunition capacity with the fastest emplaced projectile.",
  },
  {
    id: "hotchkiss",
    name: "Hotchkiss M1914",
    faction: "french",
    role: "emplaced",
    round: "8 mm Lebel",
    historical: { muzzleVelocity: 725, note: "Emplacement kit for French Support." },
    roundsPerMinute: 600,
    magazine: 30,
    reserve: 300,
    reloadSeconds: 3.5,
    damage: machineGunDamage,
    summary: "Shorter bursts and a quicker reload than the other emplacements.",
  },
  // Gallipoli, 1915. ANZAC carries the British rifle, scoped rifle and pistol
  // (above); its machine gun was the older Maxim. The Ottoman army fought with
  // German-pattern Mausers in its own 7.65 mm calibre. Stats follow the roles,
  // so neither side is favoured: the Mauser is worked like the other
  // five-round rifles.
  {
    id: "maxim-303",
    name: "Maxim .303",
    faction: "anzac",
    role: "emplaced",
    round: ".303 British",
    historical: {
      muzzleVelocity: 744,
      note: "The AIF and NZEF landed with Maxim guns converted to .303, two to a battalion; Vickers guns replaced them from 1916. Drawn on the Vickers tripod.",
    },
    roundsPerMinute: 600,
    magazine: 250,
    reserve: 500,
    reloadSeconds: 6,
    damage: machineGunDamage,
    summary: "Long bursts from a fixed mount. The gun keeps its ammunition when you dismount.",
  },
  {
    id: "mauser1903",
    name: "Mauser 1903",
    faction: "ottoman",
    role: "rifle",
    round: "7.65×53 mm",
    historical: {
      muzzleVelocity: 820,
      rate: [12, 15],
      note: "The Ottoman Model 1903, a Mauser built at Oberndorf with a five-round stripper clip; most Ottoman infantry at Gallipoli carried it.",
    },
    roundsPerMinute: 55,
    magazine: 5,
    reserve: 60,
    reloadSeconds: 1.6,
    damage: rifleDamage,
    botDamage: botRifleDamage,
    summary: "A quick five-round clip and a quick reload.",
  },
  {
    id: "mauser1903-scoped",
    name: "Scoped Mauser 1903",
    faction: "ottoman",
    role: "scoped",
    round: "7.65×53 mm",
    historical: {
      muzzleVelocity: 820,
      rate: [10, 12],
      note: "Ottoman snipers worked from the scrub above the gullies; some had telescopic sights.",
    },
    roundsPerMinute: 40,
    magazine: 5,
    reserve: 40,
    reloadSeconds: 1.8,
    damage: scopedDamage,
    botDamage: botScopedDamage,
    summary: "Five rounds a clip and a flat shot down the gullies.",
  },
  {
    id: "c96",
    name: "Mauser C96",
    faction: "ottoman",
    role: "pistol",
    round: "7.63×25 mm Mauser",
    approximate: "Ottoman officers carried a mix of pistols; the C96 stands in for them.",
    historical: {
      muzzleVelocity: 430,
      rate: [30, 40],
      note: 'The "broomhandle" Mauser, loaded from a ten-round charger into a fixed magazine ahead of the trigger.',
    },
    roundsPerMinute: 150,
    magazine: 10,
    reserve: 30,
    reloadSeconds: 1.8,
    damage: { head: 65, chest: 34, stomach: 30, arms: 18, legs: 20 },
    falloff: pistolFalloff,
    summary: "Ten rounds and a fast bullet, but a slow charger reload.",
  },
  {
    id: "maxim-m1909",
    name: "Maxim M1909",
    faction: "ottoman",
    role: "emplaced",
    round: "7.65×53 mm",
    historical: { muzzleVelocity: 820, note: "The Ottoman export Maxim, the German MG 08 in Ottoman calibre on the same sled mount." },
    roundsPerMinute: 600,
    magazine: 250,
    reserve: 500,
    reloadSeconds: 6,
    damage: machineGunDamage,
    summary: "Long bursts from a sled mount. The gun keeps its ammunition when you dismount.",
  },
  // Support's anti-tank kit (src/anti-tank.ts), offered where tanks fight.
  {
    id: "smle-ap",
    name: "SMLE Mk III · AP",
    faction: "british",
    role: "antiTank",
    round: ".303 Mk VII.W armour-piercing",
    historical: {
      muzzleVelocity: 762,
      rate: [15, 30],
      note: "Steel-cored .303, approved in November 1917; proofed to put 70% of rounds through 10 mm of plate at 100 yards.",
    },
    roundsPerMinute: 55,
    magazine: 10,
    reserve: 50,
    reloadSeconds: 2.2,
    damage: rifleDamage,
    botDamage: botRifleDamage,
    armour: { hull: 16, slit: 1.6, crew: 0.08, crewDamage: 25 },
    summary: "A service rifle loaded with steel-cored rounds: many hits wear a tank down, and the vision slits are its weak spot.",
  },
  {
    id: "tankgewehr",
    name: "Tankgewehr M1918",
    faction: "german",
    role: "antiTank",
    round: "13.2 mm TuF",
    historical: {
      muzzleVelocity: 780,
      rate: [10, 10],
      note: "Single-shot Mauser anti-tank rifle, 18.5 kg on its bipod; it went through 15 mm of plate at 300 m. Gunners were taught to aim for drivers and machine gunners.",
    },
    roundsPerMinute: 10,
    magazine: 1,
    reserve: 20,
    reloadSeconds: 3.2,
    damage: { head: 250, chest: 200, stomach: 180, arms: 110, legs: 110 },
    armour: { hull: 55, slit: 1.5, crew: 0.35, crewDamage: 40 },
    summary: "One heavy round at a time. It punches through tank plate and often wounds the crew inside.",
  },
  {
    id: "berthier-ap",
    name: "Berthier Mle 1916 · AP",
    faction: "french",
    role: "antiTank",
    round: "8 mm Lebel armour-piercing",
    historical: {
      muzzleVelocity: 700,
      rate: [12, 15],
      note: "French steel-cored 8 mm; the British copied its design for their .303 Mk VII.F in 1916.",
    },
    roundsPerMinute: 55,
    magazine: 5,
    reserve: 50,
    reloadSeconds: 1.6,
    damage: rifleDamage,
    botDamage: botRifleDamage,
    armour: { hull: 16, slit: 1.6, crew: 0.08, crewDamage: 25 },
    summary: "The service rifle with steel-cored rounds: many hits wear a tank down, and the vision slits are its weak spot.",
  },
];

export const armoryFactions: FactionId[] = ["british", "german", "french", "anzac", "ottoman"];
// Whether an army carries this weapon.
export const issuedTo = (w: Pick<WeaponStats, "faction" | "alsoIssuedTo">, faction: FactionId | undefined) =>
  w.faction === faction || (!!faction && !!w.alsoIssuedTo?.includes(faction));

export function gameMuzzleVelocity(w: WeaponStats) {
  if (w.role !== "pistol" && w.role !== "emplaced") return infantryMuzzleVelocity;
  return Math.round(w.historical.muzzleVelocity * bulletSpeedScale);
}
export const weaponTicksPerSecond = 30;
export const shotInterval = (w: WeaponStats) => Math.round((60 * weaponTicksPerSecond) / w.roundsPerMinute);
export const reloadDuration = (w: WeaponStats) => Math.round(w.reloadSeconds * weaponTicksPerSecond);
export const gameRateOfFire = (w: WeaponStats) => (60 * weaponTicksPerSecond) / shotInterval(w);

export function damageAt(w: WeaponStats, zone: HitZone, distance = 0, byBot = false) {
  const falloff = w.falloff,
    full = (byBot && w.botDamage?.[zone]) || w.damage[zone];
  if (!falloff || distance <= falloff.start) return full;
  const progress = Math.min(1, (distance - falloff.start) / (falloff.end - falloff.start));
  return full * (1 - progress * (1 - falloff.minimum));
}

// Times begin with the first hit; reloads are included if the magazine runs dry.
export function shotsToKill(w: WeaponStats, zone: HitZone, distance = 0) {
  // A shotgun counted with its whole load on the mark.
  return Math.ceil(soldierHealth / (damageAt(w, zone, distance) * (w.pellets ?? 1)));
}
export function timeToKill(w: WeaponStats, zone: HitZone, distance = 0) {
  const intervals = shotsToKill(w, zone, distance) - 1;
  const reloads = Math.floor(intervals / w.magazine);
  const ticks = intervals * shotInterval(w) + reloads * Math.max(0, 1 + reloadDuration(w) - shotInterval(w));
  return ticks / weaponTicksPerSecond;
}

// Anti-tank rounds against a tank's side plates, and through its vision slits.
export function tankHits(w: WeaponStats, slit = false) {
  if (!w.armour) return undefined;
  const hull = w.armour.hull * (slit ? w.armour.slit : 1);
  return {
    immobilize: Math.ceil((tankHullPoints * (1 - tankImmobilizedBelow)) / hull),
    knockOut: Math.ceil(tankHullPoints / hull),
  };
}
