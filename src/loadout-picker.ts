// The briefing's loadout screen: the classes the map's army has, side by side,
// each with one reason to pick it. A class with more than one gun (a gunner's
// light, heavy and mortar) lists them once it is picked. Under them the kit,
// with the weapon drawn from its game model, the numbers the game plays by
// (src/weapon-stats.ts), and what else the soldier carries. Replaces the old
// kit dropdown; it keeps the dropdown's small interface (value, disabled,
// onchange), so the briefing, the co-op lobby and the rematch screen drive it
// the same way.
import "./loadout-picker.css";
import { bandageBagRules } from "./bandage-bag";
import {
  emplacedGunName,
  equipLoadout,
  factionFor,
  factions,
  kitFor,
  pistolOnly,
  type FactionId,
  type Kit,
  type Loadout,
} from "./loadouts";
import type { MapDefinition } from "./map";
import type { Soldier } from "./sim-types";
import { weaponProfile, equippedStats, type WeaponKind } from "./weapons";
import { roleLabels, soldierHealth, tankHits, weaponStats, weaponTicksPerSecond, type WeaponStats } from "./weapon-stats";
import { mortarFor, mortarRules, mortarExplosionProfile } from "./mortar-stats";
import { issuedKits } from "./issued-kits";
import { ammoBoxRules } from "./ammo-box";
import {
  fitsKit,
  grenadesCarried,
  lightScopeRules,
  masteryIds,
  masteryOffered,
  masteryRules,
  rifleGrenadesCarried,
  supplyReach,
  type MasteryId,
  type PlayerPick,
  suppliesCarried,
} from "./class-mastery";
import { engineerRules, worksOffered } from "./engineer-works";
import { deedsDone, isEarned, pickMastery, readMastery } from "./mastery-record";
import { masteryWords } from "./mastery-words";
import { allPicks } from "./fitting-record";
import { fittingsBox } from "./fitting-picker";
import type { FittingId } from "./gun-fittings";
import { byClass, classOfLoadout, classRules, equipmentNames, standardSupply, type SoldierClass } from "./soldier-classes";
export { issuedKits };
import { gasMap } from "./gas";
import { factionGrenade, type GrenadeLook } from "./grenade-look";
import { meleeRules } from "./melee";
import { weaponPicture } from "./kit-render";

export interface CarriedWeapon {
  kind: WeaponKind;
  id: string;
  role: string;
  stats?: WeaponStats;
  damage: number;
  roundsPerMinute: number;
  reloadSeconds: number;
  magazine: number;
  reserve: number;
  /** What he has fitted to it (src/gun-fittings.ts). */
  fitting?: FittingId;
}
export interface Stat {
  label: string;
  value: string;
  note: string;
  score: number;
}
export interface Item {
  name: string;
  detail: string;
  icon:
    | "pistol"
    | "grenade"
    | "smoke"
    | "mask"
    | "blade"
    | "emplacement"
    | "mortar"
    | "telephone"
    | "dressing"
    | "ammo"
    | "cutters"
    | "plate"
    | "scope"
    | "bag"
    | "coat";
  count?: number;
}
export interface KitDetail {
  id: Loadout;
  /** The class the kit belongs to (src/soldier-classes.ts). */
  group: string;
  /** What only this class does, shown under the description. */
  signature: string[];
  name: string;
  tagline: string;
  description: string;
  /** What the soldier deploys with in hand (the pistol for the set-up kits). */
  primary: CarriedWeapon;
  /** Not every kit has one. */
  sidearm?: CarriedWeapon;
  /** The one piece of equipment that is this kit's own. */
  own: Item;
  /** The emplaced gun or mortar a set-up kit carries packed on its back. */
  carried?: { name: string; kind: "emplacement" | "mortar"; detail: string; stats: Stat[] };
  stats: Stat[];
  /** What everybody carries. */
  equipment: Item[];
  /** Why the kit can't be taken right now. */
  locked?: string;
}

const carried = (kind: WeaponKind, id: string, fitting?: FittingId): CarriedWeapon => {
  const profile = weaponProfile({ weapon: kind, weaponId: id, fitting }),
    stats = equippedStats({ weapon: kind, weaponId: id });
  return {
    kind,
    id,
    stats,
    role: stats ? roleLabels[stats.role] : kind === "rifle" ? "Semi-automatic trainer" : "Weapon",
    // A shotgun's with every pellet home.
    damage: profile.damage * (stats?.pellets ?? 1),
    roundsPerMinute: (60 * weaponTicksPerSecond) / profile.shotTicks,
    reloadSeconds: profile.reloadTicks / weaponTicksPerSecond,
    magazine: profile.magazine,
    reserve: profile.reserve,
    ...(fitting && { fitting }),
  };
};
// The bars compare against everything an infantryman can carry.
const handWeapons = weaponStats.filter((w) => w.role !== "emplaced");
const best = {
  damage: Math.max(...handWeapons.map((w) => w.damage.chest * (w.pellets ?? 1))),
  rate: Math.max(...handWeapons.map((w) => w.roundsPerMinute)),
  reload: Math.min(...handWeapons.map((w) => w.reloadSeconds)),
  rounds: Math.max(...handWeapons.map((w) => w.magazine + w.reserve)),
};
const clamp01 = (v: number) => Math.max(0.04, Math.min(1, v));
const trim = (n: number, digits = 1) => Number(n.toFixed(digits)).toString();

function reach(w: CarriedWeapon): Stat {
  const role = w.stats?.role,
    falloff = w.stats?.falloff,
    sights = w.fitting === "closeSight" ? "Magnifying sight" : "Iron sights";
  if (role === "scoped") return { label: "Range", value: "Very long", note: "4× telescopic sight", score: 1 };
  if (role === "periscope") return { label: "Range", value: "Long", note: "Aimed through a mirror, loosely", score: 0.72 };
  if (role === "antiTank") return { label: "Range", value: "Long", note: "Iron sights · against plate", score: 0.8 };
  if (falloff)
    return {
      label: "Range",
      value: `${falloff.start} m`,
      note: `Full damage to ${falloff.start} m, ${Math.round(falloff.minimum * 100)}% past ${falloff.end} m`,
      score: role === "pistol" ? 0.3 : 0.45,
    };
  if (role === "machineGun") return { label: "Range", value: "Medium", note: "Iron sights · fire in bursts", score: 0.6 };
  if (role === "rifle") return { label: "Range", value: "Long", note: sights, score: 0.78 };
  return { label: "Range", value: "Medium", note: "Iron sights", score: 0.55 };
}
// Anti-tank rounds: how many it takes to stop a tank, against the most any kit needs.
const fewestTankHits = Math.min(...handWeapons.map((w) => tankHits(w)?.knockOut ?? Infinity));
function armourBar(w: CarriedWeapon): Stat[] {
  const plate = w.stats && tankHits(w.stats),
    slit = w.stats && tankHits(w.stats, true);
  if (!plate || !slit) return [];
  return [
    {
      label: "Against tanks",
      value: `${plate.knockOut} hits`,
      note: `to destroy it · ${slit.knockOut} if you hit the vision slits`,
      score: clamp01(fewestTankHits / plate.knockOut),
    },
  ];
}
export function weaponBars(w: CarriedWeapon): Stat[] {
  const hits = Math.ceil(soldierHealth / w.damage);
  const head = w.stats ? Math.ceil(soldierHealth / w.stats.damage.head) : undefined;
  return [
    {
      label: "Damage",
      value: `${w.damage}`,
      note: w.stats?.pellets
        ? "One shot to the chest kills up close"
        : `${hits === 1 ? `One chest ${w.stats && w.stats.damage.stomach >= soldierHealth ? "or stomach " : ""}hit kills` : `${hits} chest hits to kill`}${head === 1 && hits > 1 ? " · head shots kill" : ""}`,
      score: clamp01(w.damage / best.damage),
    },
    {
      label: "Rate of fire",
      value: `${Math.round(w.roundsPerMinute)}`,
      note: "rounds a minute",
      score: clamp01(Math.sqrt(w.roundsPerMinute / best.rate)),
    },
    reach(w),
    {
      label: "Reload",
      value: `${trim(w.reloadSeconds)} s`,
      note: `${w.magazine} round${w.magazine === 1 ? "" : "s"} a load`,
      score: clamp01(best.reload / w.reloadSeconds),
    },
    {
      label: "Ammunition",
      value: `${w.magazine + w.reserve}`,
      note: `${w.magazine} loaded + ${w.reserve} spare`,
      score: clamp01((w.magazine + w.reserve) / best.rounds),
    },
    ...armourBar(w),
  ];
}

// What each class alone brings, beside its gun (src/soldier-classes.ts).
const signatures: Record<SoldierClass, string[]> = {
  rifleman: ["Rifle grenades: aim, then press the grenade key to fire one up to 90 m", "Bayonet charge while running"],
  assault: [
    "A shot for every click: three chest hits kill, four from far away",
    "Grenade bag: four grenades, where everybody else has two",
    "No pistol and no bayonet",
  ],
  sniper: ["Anyone you wound is marked for your whole side for six seconds", "A cloth hood makes you harder to see"],
  gunner: ["Ammo box: friends within 8 m of you get ammo every 3 s, and a grenade every 30 s"],
  medic: [
    "Saves a downed friend in 1.5 s instead of 4, with 70 health instead of 30",
    "Hold Use beside a hurt friend to heal him to full",
    "Can heal himself to full, as often as he likes",
    "Medic bots run to downed friends from up to 60 m away",
  ],
  sapper: [
    "Builds sandbags to shoot over, and barbed wire that slows and cuts the enemy",
    "Repairs broken sandbag walls: hold Use beside one",
    "Wire cutters: hold Use at barbed wire to cut a gap in 2 s. It shows on your side's map",
    "Charges instead of grenades: they break walls and wire, and hurt tanks",
  ],
  spy: [
    "Hold Use beside a dead enemy to put on his coat and take his rifle",
    "In the coat enemy bots leave you alone, but look twice if you come close, run or crouch",
    "The coat comes off if you shoot, throw a grenade, are hit or are found out. You can't take flags in it",
    "Once a life: hold Use at an enemy machine gun or field gun to set a bomb under it",
    "Hold Use at the enemy's telephone to cut its line: their next artillery comes 30 s late",
    "Only two spies a side",
  ],
};
// The anti-tank man is an engineer who fights tanks: charges, and nothing to build or cut with.
const antiTankSignature = [
  "Bullets that go through a tank's armour",
  "Charges instead of grenades: they hurt tanks, and break walls and wire",
];
const signatureOf = (loadout: Loadout) => (loadout === "antiTank" ? antiTankSignature : signatures[classOfLoadout[loadout]]);
const descriptions: Record<Loadout, { name: string; tagline: string; description: string }> = {
  rifleman: {
    name: "Rifleman",
    tagline: "Good at everything. Start here",
    description: "Take the flags. The rifle kills with one shot to the head or chest. Use the bayonet and grenades up close.",
  },
  assault: {
    name: "Assault",
    tagline: "Shoots fast up close",
    description:
      "Click as fast as you like: no bolt to work. Three hits to the chest kill. Get close, where a Rifleman is too slow. Few soldiers of the real war had such a rifle.",
  },
  marksman: {
    name: "Sniper",
    tagline: "Kills from far away",
    description:
      "Stay back and use the scope. One hit to the head, chest or stomach kills, and anyone you wound is marked for your side. The rifle is slow to reload.",
  },
  periscope: {
    name: "Periscope sniper",
    tagline: "Shoots over the trench, unseen",
    description: "Shoot over the trench wall with your head safe below it. Aiming is slow, and the mirror on top can be shot off.",
  },
  support: {
    name: "Machine gunner",
    tagline: "Pins the enemy down",
    description: "Lots of bullets, to cover friends or hold a flag. Fire in short bursts: the gun jams if it gets too hot.",
  },
  emplacement: {
    name: "Heavy gunner",
    tagline: "Sets up a big gun and holds a flag",
    description:
      "An emplacement gunner. Set the heavy machine gun on a wall and fire long bursts. While you carry it, you only have a pistol.",
  },
  mortar: {
    name: "Trench mortar",
    tagline: "Drops bombs into the next trench",
    description: "Set the mortar down and lob bombs over walls into the next trench. They hurt your side too, so watch your aim.",
  },
  medic: {
    name: "Medic",
    tagline: "Heals and saves friends",
    description: "A stretcher bearer. Saves downed friends fast, and heals anyone hurt who is still on his feet. Has a rifle too.",
  },
  sapper: {
    name: "Engineer",
    tagline: "Builds cover, cuts wire, blows up walls",
    description: "A sapper. Put up sandbags and barbed wire, cut the enemy's wire for your side, and blow open walls. Has a rifle too.",
  },
  antiTank: {
    name: "Anti-tank",
    tagline: "Stops tanks",
    description: "Bullets that go through tanks. Hit the vision slits to hurt a tank most. It still works on soldiers.",
  },
  spy: {
    name: "Spy",
    tagline: "Walks among the enemy in their coat",
    description:
      "Find a dead enemy, put on his coat and walk behind their lines. Knife men from behind, blow up their guns and cut their telephone. You wear no blue, so other players can spot you.",
  },
};

/** A kit's name as the screen shows it ("Machine gunner"). */
export const kitName = (loadout: Loadout) => descriptions[loadout].name;

function ownItem(map: MapDefinition, p: Soldier, loadout: Loadout, charge: Item): Item {
  const name = equipmentNames[loadout];
  switch (loadout) {
    case "rifleman":
      return { name, icon: "grenade", count: rifleGrenadesCarried(p), detail: "Aim, then press the grenade key: fired up to 90 m" };
    case "assault":
      if (p.mastery === "trenchGun") return { name: "Shell bag", icon: "bag", detail: "24 spare shells for the trench gun" };
      return { name, icon: "bag", count: grenadesCarried(p) - standardSupply.grenades, detail: "More grenades than anybody else" };
    case "marksman":
      return p.mastery === "lightScope"
        ? { name: "Light scope", icon: "scope", detail: "Up twice as fast, half the zoom" }
        : { name, icon: "scope", detail: "See and hit enemies from far away" };
    case "periscope":
      return { name, icon: "scope", detail: "Aim over the trench with your head below it" };
    case "medic":
      if (p.mastery === "bandageBag")
        return {
          name: "Bandage bag",
          icon: "dressing",
          detail: `Set-up key: put it down once a life. Hurt friends within ${bandageBagRules.reach} m of it heal`,
        };
      return { name, icon: "dressing", detail: "Save downed friends in 1.5 s, heal hurt ones to full" };
    case "sapper":
      return {
        name,
        icon: "cutters",
        detail: `Hold Use at barbed wire to cut it${worksOffered(map) ? `, or at broken sandbags to repair them for 1. Set-up key: build with ${suppliesCarried(p)} supplies. Sandbags cost ${engineerRules.cost.sandbags}, barbed wire ${engineerRules.cost.wire}` : ""}`,
      };
    case "spy":
      return { name, icon: "coat", detail: "Hold Use beside a dead enemy: his coat, and his rifle with it" };
    case "antiTank":
      return { ...charge, detail: "Thrown like a grenade: hurts tanks, breaks walls" };
    default:
      return {
        name,
        icon: "ammo",
        detail: `Friends within ${p.mastery === "supplyMan" ? supplyReach : ammoBoxRules.reach} m get ammo every 3 s and a grenade every 30 s`,
      };
  }
}

/** Everything the screen says about one kit, read from the game's own data. */
export function kitDetail(
  map: MapDefinition,
  loadout: Loadout,
  tanksOn = true,
  faction = factionFor(map, "blue"),
  kit: Kit = kitFor(map),
  masteries: PlayerPick[] = [],
): KitDetail {
  const soldier = { faction, masteries } as Soldier;
  equipLoadout(soldier, loadout, kit, !masteryOffered(map));
  const inventory = soldier.inventory!;
  const primary = carried(inventory.primary.kind, inventory.primary.id, soldier.fitting),
    sidearm = inventory.sidearm && carried(inventory.sidearm.kind, inventory.sidearm.id);
  primary.reserve = inventory.primary.reserve;
  if (soldier.mastery === "lightScope" && primary.stats)
    primary.stats = { ...primary.stats, damage: { ...primary.stats.damage, stomach: lightScopeRules.stomachDamage } };
  // In his hands is the pistol: his gun stands on the ground, or is an enemy's yet (src/spy.ts).
  const setUp = pistolOnly(soldier);
  const grenade: GrenadeLook = factionGrenade(faction);
  const grenades = grenadesCarried(soldier),
    cls = classOfLoadout[loadout];
  const bayonet = primary.kind === "serviceRifle" && !setUp;
  const charge: Item = {
    name: soldier.mastery === "bigCharge" ? "Big charge" : "Bundled charge",
    icon: "grenade",
    count: grenades,
    detail: "Thrown like a grenade: breaks walls and timber, cuts wire wide, hurts tanks",
  };
  const own: Item = ownItem(map, soldier, loadout, charge);
  // The bag's are counted with the bag.
  const bagged = cls === "assault" ? grenades - standardSupply.grenades : 0;
  const equipment: Item[] = [
    ...(loadout === "antiTank"
      ? []
      : [
          cls === "sapper"
            ? charge
            : { name: grenade.name, icon: "grenade" as const, count: grenades - bagged, detail: "Thrown over cover to clear a bay" },
        ]),
    { name: "Smoke grenade", icon: "smoke", count: standardSupply.smokes, detail: "Hides you for a few seconds" },
    ...(gasMap(map) ? [{ name: "Gas mask", icon: "mask" as const, detail: "Put it on in gas. You can't aim down the sights in it" }] : []),
    ...(map.artillery !== false
      ? [
          {
            name: "Field telephone",
            icon: "telephone" as const,
            detail: gasMap(map) ? "Every class can call artillery or gas, once a minute" : "Every class can call artillery, once a minute",
          },
        ]
      : []),
    {
      name: bayonet ? "Bayonet" : "Butt stroke",
      icon: "blade",
      detail: bayonet
        ? `${meleeRules.bayonet.damage} damage lunge · a running charge kills`
        : `${meleeRules.butt.damage} damage strike at arm's length`,
    },
  ];
  let carriedKit: KitDetail["carried"];
  if (loadout === "emplacement") {
    const gun = weaponStats.find((w) => w.name === emplacedGunName(faction, map.era))!;
    const mounted = carried("machineGun", gun.name);
    carriedKit = {
      name: gun.name,
      kind: "emplacement",
      detail: gun.summary,
      stats: weaponBars(mounted).filter((s) => s.label !== "Range"),
    };
  } else if (loadout === "mortar") {
    const tube = mortarFor(faction);
    carriedKit = {
      name: tube.name,
      kind: "mortar",
      detail: tube.summary,
      stats: [
        { label: "Range", value: `${mortarRules.minRange}–${mortarRules.maxRange} m`, note: "Hold aim at the tube for a map", score: 0.7 },
        {
          label: "Blast",
          value: `${mortarExplosionProfile.radius} m`,
          note: `${mortarExplosionProfile.damage} damage at the burst`,
          score: 0.8,
        },
        { label: "Rate of fire", value: `${mortarRules.loadTicks / weaponTicksPerSecond} s`, note: "between bombs", score: 0.5 },
        { label: "Bombs", value: `${mortarRules.bombs}`, note: "Refilled when you respawn", score: mortarRules.bombs / 10 },
      ],
    };
  }
  const about = descriptions[loadout];
  return {
    id: loadout,
    ...about,
    group: classRules[cls].name,
    // A choice says what it gives and takes; the standard kit's numbers would contradict it.
    signature: soldier.mastery
      ? [
          masteryWords[soldier.mastery].gain,
          masteryWords[soldier.mastery].cost,
          ...signatureOf(loadout).filter(
            (line) =>
              !(
                soldier.mastery === "bandageBag"
                  ? /heal himself/
                  : soldier.mastery === "trenchGun"
                    ? /every click|grenade/i
                    : /grenade|ammo box/i
              ).test(line),
          ),
        ]
      : signatureOf(loadout),
    description:
      loadout === "rifleman" && primary.stats?.role === "carbine"
        ? "Goes forward with the squad and takes the flags. Indoors the army issues a short carbine: quick to work in corridors, weaker across open ground. Bayonet and grenades clear a room."
        : loadout === "rifleman" && primary.kind === "rifle"
          ? "Goes forward with the squad and takes the points with a semi-automatic training rifle."
          : soldier.mastery === "lightScope"
            ? about.description.replace("head, chest or stomach", "head or chest")
            : soldier.mastery === "trenchGun"
              ? "Run in close and fire once. A pump shotgun clears a trench or a room, but hardly hurts anyone across open ground."
              : about.description,
    primary,
    sidearm,
    own,
    carried: carriedKit,
    stats: weaponBars(setUp && sidearm ? sidearm : primary),
    equipment,
    ...(loadout === "antiTank" && !tanksOn ? { locked: "Turn tanks on to take the anti-tank kit" } : {}),
  };
}

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
// Small line drawings for what has no game model on the screen.
export function itemIcon(icon: Item["icon"] | "emplacement" | "mortar" | "rifle", grenade?: GrenadeLook) {
  const body = grenade?.body ?? "#4a5a34",
    fuse = grenade?.fuse ?? "#e6c06b";
  const svg = (inner: string, view = "0 0 48 48") => `<svg viewBox="${view}" aria-hidden="true" focusable="false">${inner}</svg>`;
  switch (icon) {
    case "grenade":
      return svg(
        grenade?.shape === "tin"
          ? `<rect x="15" y="14" width="18" height="26" rx="2" fill="${body}"/><path d="M15 20h18M15 34h18" stroke="#0003" stroke-width="2"/><path d="M24 14c0-4 3-6 6-8" stroke="${fuse}" stroke-width="2.4" fill="none"/>`
          : grenade?.shape === "ball"
            ? `<circle cx="24" cy="28" r="13" fill="${body}"/><circle cx="19" cy="23" r="3" fill="#fff2"/><path d="M24 15c1-4 4-6 7-7" stroke="${fuse}" stroke-width="2.4" fill="none"/>`
            : grenade?.shape === "stick"
              ? `<path d="M12 40L29 19" stroke="#9a7446" stroke-width="5" stroke-linecap="round"/><path d="M25 17l9-11 8 7-9 11z" fill="${body}"/><path d="M11 41l3-3" stroke="${fuse}" stroke-width="6"/>`
              : `<ellipse cx="24" cy="29" rx="11" ry="13" fill="${body}"/><path d="M14 25h20M14 33h20M24 16v26" stroke="#0004" stroke-width="1.6"/><rect x="20" y="10" width="8" height="7" rx="1" fill="#6f7466"/><path d="M28 12l8 3v16" stroke="${fuse}" stroke-width="2.4" fill="none"/>`,
      );
    case "smoke":
      return svg(
        `<rect x="16" y="16" width="16" height="26" rx="2" fill="#7d8478"/><rect x="16" y="22" width="16" height="4" fill="#d8d4c2"/><path d="M20 12c-4-4 2-8 6-6 3-4 10 0 7 5" stroke="#cfd2c8" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
      );
    case "mask":
      return svg(
        `<path d="M10 20c0-8 28-8 28 0v8c0 9-8 14-14 14s-14-5-14-14z" fill="#6c705e"/><circle cx="18" cy="24" r="5" fill="#1b2422" stroke="#c9c39e" stroke-width="2"/><circle cx="30" cy="24" r="5" fill="#1b2422" stroke="#c9c39e" stroke-width="2"/><rect x="20" y="34" width="8" height="10" rx="2" fill="#3c4238"/>`,
      );
    case "telephone":
      return svg(
        `<rect x="9" y="20" width="30" height="20" rx="2" fill="#5a4a32"/><rect x="13" y="24" width="10" height="12" rx="1" fill="#3a3024"/><circle cx="31" cy="30" r="4" fill="#c9b67a"/><path d="M38 28h4v-6" stroke="#6b5a40" stroke-width="2.5" fill="none"/><path d="M10 16c0-5 28-5 28 0" stroke="#2b3231" stroke-width="4" fill="none" stroke-linecap="round"/><rect x="7" y="13" width="7" height="6" rx="2" fill="#2b3231"/><rect x="34" y="13" width="7" height="6" rx="2" fill="#2b3231"/>`,
      );
    case "ammo":
      return svg(
        `<rect x="8" y="18" width="32" height="20" rx="2" fill="#5d6247"/><rect x="8" y="14" width="32" height="6" rx="1" fill="#474b36"/><rect x="20" y="10" width="8" height="5" rx="1" fill="#2e3226"/><path d="M12 24h24" stroke="#0004" stroke-width="2"/><path d="M14 30h3M20 30h3M26 30h3M32 30h3" stroke="#c9a24a" stroke-width="3"/>`,
      );
    case "plate":
      return svg(
        `<rect x="8" y="12" width="32" height="28" rx="2" fill="#3b403c"/><rect x="13" y="24" width="22" height="4" rx="1" fill="#111"/><circle cx="12" cy="16" r="1.4" fill="#6b706a"/><circle cx="36" cy="16" r="1.4" fill="#6b706a"/><path d="M14 40l-4 6M34 40l4 6" stroke="#4a3f35" stroke-width="3"/>`,
      );
    case "scope":
      return svg(
        `<rect x="6" y="20" width="36" height="8" rx="2" fill="#3d4644"/><rect x="4" y="17" width="9" height="14" rx="2" fill="#4a5452"/><rect x="36" y="18" width="8" height="12" rx="2" fill="#4a5452"/><rect x="21" y="15" width="6" height="6" rx="1" fill="#6f7466"/><path d="M16 28v7M32 28v7" stroke="#6f7466" stroke-width="4"/><path d="M5 19v10" stroke="#a9d3d8" stroke-width="2"/>`,
      );
    case "bag":
      return svg(
        `<path d="M14 18c0-14 20-14 20 0" stroke="#8a7650" stroke-width="3" fill="none"/><rect x="8" y="17" width="32" height="24" rx="4" fill="#8d8058"/><path d="M8 21h32v8c-10 5-22 5-32 0z" fill="#a3956a"/><rect x="21" y="28" width="6" height="7" rx="1" fill="#5a4a32"/>`,
      );
    case "coat":
      return svg(
        `<path d="M17 6l7 4 7-4 9 6 3 15-7 2-2-7v21H14V22l-2 7-7-2 3-15z" fill="#7d8468"/><path d="M17 6l7 8 7-8" stroke="#4a5140" stroke-width="2.5" fill="none"/><path d="M24 14v29" stroke="#4a5140" stroke-width="2"/><path d="M27 20v.1M27 27v.1M27 34v.1" stroke="#d6b45e" stroke-width="3" stroke-linecap="round"/><path d="M14 30h20" stroke="#4a3a28" stroke-width="3"/>`,
      );
    case "cutters":
      return svg(
        `<path d="M14 40l12-16M34 40L22 24" stroke="#4a3a28" stroke-width="5" stroke-linecap="round"/><path d="M26 24l-6-14M22 24l6-14" stroke="#7d8478" stroke-width="3.5" stroke-linecap="round"/><circle cx="24" cy="23" r="2.4" fill="#2b3231"/>`,
      );
    case "dressing":
      return svg(
        `<rect x="10" y="14" width="28" height="22" rx="3" fill="#d9d3bf"/><rect x="21" y="17" width="6" height="16" fill="#b3261e"/><rect x="16" y="22" width="16" height="6" fill="#b3261e"/><path d="M10 36c4 4 24 4 28 0" stroke="#a8a08a" stroke-width="2" fill="none"/>`,
      );
    case "blade":
      return svg(
        `<path d="M6 30L36 22l6 1-6 3L8 32z" fill="#b9c0bb"/><rect x="34" y="18" width="3" height="12" fill="#6d7570"/><rect x="37" y="22" width="9" height="4" rx="1" fill="#6b4a2a"/>`,
      );
    case "rifle":
      return svg(
        `<path d="M4 30l26-6h50l2 4H40l-8 4-24 6z" fill="#6b4a2a"/><rect x="34" y="20" width="50" height="4" fill="#4a5452"/><rect x="40" y="16" width="16" height="6" fill="#4a5452"/><rect x="46" y="28" width="8" height="12" fill="#3d4644"/>`,
        "0 0 90 48",
      );
    case "pistol":
      return svg(`<path d="M8 16h32v8H22l-3 14h-8l3-14H8z" fill="#55605d"/><rect x="8" y="14" width="30" height="3" fill="#7c8783"/>`);
    case "emplacement":
      return svg(
        `<rect x="14" y="16" width="44" height="10" rx="3" fill="#5c6764"/><rect x="58" y="19" width="22" height="4" fill="#3d4644"/><rect x="6" y="18" width="10" height="7" rx="2" fill="#3d4644"/><rect x="26" y="26" width="6" height="8" fill="#3d4644"/><path d="M29 34L14 58M29 34l18 24M29 34v24" stroke="#6b5a40" stroke-width="4" stroke-linecap="round"/>`,
        "0 0 84 62",
      );
    case "mortar":
      return svg(
        `<path d="M30 52L48 10" stroke="#55605d" stroke-width="10" stroke-linecap="round"/><path d="M45 8l6 2" stroke="#2b3231" stroke-width="10"/><path d="M38 34L22 54M38 34l14 20" stroke="#6b5a40" stroke-width="3.5" stroke-linecap="round"/><rect x="14" y="52" width="40" height="6" rx="2" fill="#3d4644"/>`,
        "0 0 64 62",
      );
  }
}

function bars(stats: Stat[]) {
  return `<dl class="kit-stats">${stats.map((s) => `<div><dt>${s.label}</dt><dd><span class="kit-bar" style="--score:${s.score.toFixed(3)}"></span><b>${escape(s.value)}</b><small>${escape(s.note)}</small></dd></div>`).join("")}</dl>`;
}
function picture(w: CarriedWeapon, size: "large" | "thumb" | "item") {
  // One scale per size, so a pistol looks small beside a rifle; the equipment list draws the sidearm on its own scale.
  const url =
    size === "large"
      ? weaponPicture(w.kind, w.id, 560, 190, 1.3)
      : size === "item"
        ? weaponPicture(w.kind, w.id, 80, 50, 0.38)
        : weaponPicture(w.kind, w.id, 150, 44, 1.4);
  return url ? `<img src="${url}" alt="${escape(w.id)}" draggable="false">` : itemIcon(w.kind === "pistol" ? "pistol" : "rifle");
}

/** The kit in its three slots: main weapon, pistol, equipment. */
function slotsMarkup(kit: KitDetail, grenade: GrenadeLook) {
  const slot = (label: string, art: string, name: string, detail = "", none = false) =>
    `<li${none ? ' class="none"' : ""}><small class="slot-label">${label}</small><span class="slot-art">${art}</span><b>${name}</b>${detail ? `<small>${escape(detail)}</small>` : ""}</li>`;
  const main = kit.carried ?? kit.primary,
    spy = kit.id === "spy";
  return `<ol class="kit-slots" aria-label="What you carry">${slot(
    "Main weapon",
    kit.carried ? itemIcon(kit.carried.kind) : spy ? itemIcon("rifle") : picture(kit.primary, "thumb"),
    spy ? "An enemy's rifle" : escape("name" in main ? main.name : main.id),
    kit.carried ? "Set it up to fire" : spy ? "Comes with his coat" : kit.primary.role,
  )}${kit.sidearm ? slot("Pistol", picture(kit.sidearm, "item"), escape(kit.sidearm.id)) : slot("Pistol", "", "None", "", true)}${slot(
    "Equipment",
    itemIcon(kit.own.icon, grenade),
    `${escape(kit.own.name)}${kit.own.count ? ` <em>×${kit.own.count}</em>` : ""}`,
    kit.own.detail,
  )}</ol>`;
}

export function detailMarkup(kit: KitDetail, faction: FactionId) {
  const grenade = factionGrenade(faction);
  const hero = kit.carried
    ? `<div class="kit-hero carried">${itemIcon(kit.carried.kind)}${kit.sidearm ? `<div class="kit-hero-sidearm">${picture(kit.sidearm, "large")}<small>In hand: ${escape(kit.sidearm.id)}</small></div>` : ""}</div>`
    : `<div class="kit-hero">${kit.id === "spy" ? itemIcon("coat") : picture(kit.primary, "large")}</div>`;
  const inHand = ((kit.carried || kit.id === "spy") && kit.sidearm) || kit.primary;
  return `${slotsMarkup(kit, grenade)}<div class="kit-col"><div class="kit-title"><div class="eyebrow">${kit.group.toUpperCase()} · ${escape(factions[faction].name.toUpperCase())}</div><h3>${kit.name}</h3><p class="kit-tagline">${kit.tagline}</p></div>
    ${hero}
    <p class="kit-description">${kit.description}</p>${kit.signature.length ? `<ul class="kit-signature">${kit.signature.map((line) => `<li>${escape(line)}</li>`).join("")}</ul>` : ""}</div><div class="kit-col">
    ${kit.carried ? `<section class="kit-gun"><h4><span>Carried</span>${escape(kit.carried.name)}</h4><p>${escape(kit.carried.detail)}</p>${bars(kit.carried.stats)}</section>` : ""}
    <section class="kit-gun"><h4><span>${kit.carried || kit.id === "spy" ? "In hand" : inHand.role}</span>${escape(inHand.id)}${inHand.stats ? `<small>${escape(inHand.stats.round)}</small>` : ""}</h4>${inHand.stats ? `<p>${escape(inHand.stats.summary)}</p>` : ""}${bars(kit.stats)}</section>
    <section class="kit-equipment"><h4><span>Everybody also carries</span></h4><ul>${kit.equipment
      .map(
        (i) =>
          `<li><span class="item-art">${itemIcon(i.icon, grenade)}</span><div><b>${escape(i.name)}${i.count ? ` <em>×${i.count}</em>` : ""}</b><small>${escape(i.detail)}</small></div></li>`,
      )
      .join("")}</ul></section></div>`;
}

// Three classes have the rifleman's rifle or none: their tool says more on their card.
const classEmblems: Partial<Record<SoldierClass, Item["icon"]>> = { medic: "dressing", sapper: "cutters", spy: "coat" };

// Number keys pick a class while the briefing shows it, and the same key again
// its next gun (the death card's own number keys only work in battle, with the
// briefing hidden).
let activePicker: LoadoutPicker | undefined;
/** Whether a key goes into something of its own there. The keys that touch and controllers press come from the window, which is no element. */
export const takesKeys = (target: EventTarget | null) =>
  !!(target as Partial<Element> | null)?.closest?.(
    "input:not([type=radio]):not([type=checkbox]):not([type=range]), select, textarea, dialog",
  );
if (typeof window !== "undefined")
  window.addEventListener("keydown", (event) => {
    const picker = activePicker;
    if (!picker?.element.isConnected || picker.element.offsetParent === null || picker.disabled || document.pointerLockElement) return;
    if (event.ctrlKey || event.metaKey || event.altKey || takesKeys(event.target)) return;
    if (picker.chooseClass(Number(event.key) - 1)) event.preventDefault();
  });

export interface LoadoutPickerOptions {
  map: MapDefinition;
  chosen: Loadout;
  caption: string;
  tanksOn: boolean;
  faction?: FactionId;
  /** The training camp's own screen: its id, the kits it lends, the rifle it issues, and a plain heading. */
  id?: string;
  kits?: Loadout[];
  kit?: Kit;
  heading?: string;
}
/** The loadout screen, with the old dropdown's interface: value, disabled, onchange. */
export class LoadoutPicker {
  readonly element: HTMLElement;
  onchange: ((event?: Event) => void) | null = null;
  private kits: Loadout[] = [];
  private faction: FactionId;
  private current: Loadout = "rifleman";
  private tanksOn: boolean;
  private details = new Map<Loadout, KitDetail>();
  /** The gun he last took in each class: coming back to the class brings it back. */
  private lastIn = new Map<SoldierClass, Loadout>();
  constructor(private setup: LoadoutPickerOptions) {
    this.faction = setup.faction ?? factionFor(setup.map, "blue");
    this.tanksOn = setup.tanksOn;
    const el = (this.element = document.createElement("section"));
    const id = setup.id ?? "loadout";
    el.className = "loadout-screen";
    el.id = id;
    el.setAttribute("aria-labelledby", `${id}-title`);
    this.render();
    this.value = setup.chosen;
    this.fillThumbnails();
    activePicker = this;
  }
  private render() {
    const { setup, element: el } = this,
      id = setup.id ?? "loadout";
    this.kits = (setup.kits ?? issuedKits(setup.map, this.faction)).filter((kit) => issuedKits(setup.map, this.faction).includes(kit));
    el.innerHTML = `<div class="loadout-head"><h2 id="${id}-title" class="step-head">${setup.heading ? escape(setup.heading) : `<span class="step" aria-hidden="true"></span> Choose your kit`}</h2><small>${escape(factions[this.faction].name)} · ${escape(setup.caption)}</small></div>
      <div class="loadout-body"><div class="class-list" role="radiogroup" aria-label="Class">${byClass(this.kits)
        .map((c, i) => this.card(c.id, c.kits, i))
        .join("")}</div>
      <div class="kit-list" role="radiogroup" aria-label="Gun">${this.kits.map((kit) => this.tile(kit)).join("")}</div>
      <div class="mastery" role="radiogroup" aria-label="Class mastery" hidden></div>
      <div class="mastery fittings" role="radiogroup" aria-label="Fitted to your gun" hidden></div>
      <article class="kit-detail" aria-live="polite"></article></div>`;
    for (const input of Array.from(el.querySelectorAll<HTMLInputElement>('input[name="loadout"]')))
      input.addEventListener("change", () => {
        if (input.checked) this.pick(input.value as Loadout, true);
      });
    for (const input of this.classInputs())
      input.addEventListener("change", () => {
        if (input.checked) this.pick(this.gunFor(input.value as SoldierClass), true);
      });
    this.setTanks(this.tanksOn);
    if (this.disabled) this.disabled = true;
  }
  /** Re-issue the kits in another army's equipment, keeping the kit where that army has it. */
  setFaction(faction: FactionId) {
    if (faction === this.faction) return;
    const keep = this.current;
    this.faction = faction;
    this.details.clear();
    this.render();
    const kept = this.kits.includes(keep) && !this.input(keep)?.disabled;
    this.pick(kept ? keep : "rifleman", !kept);
    this.fillThumbnails();
  }
  /** Pick the nth class as the player would, telling onchange; the class he has gives its next gun. */
  chooseClass(index: number) {
    const picked = byClass(this.kits)[index];
    if (!picked) return false;
    const open = picked.kits.filter((kit) => !this.input(kit)?.disabled);
    if (!open.length) return false;
    const id = classOfLoadout[this.current] === picked.id ? open[(open.indexOf(this.current) + 1) % open.length] : this.gunFor(picked.id);
    if (id !== this.current) this.pick(id, true);
    this.classInputs()
      .find((input) => input.checked)
      ?.focus({ preventScroll: true });
    return true;
  }
  /** What a class starts with: the gun he last had in it, or its first that can be taken. */
  private gunFor(cls: SoldierClass): Loadout {
    const open = this.kits.filter((kit) => classOfLoadout[kit] === cls && !this.input(kit)?.disabled),
      last = this.lastIn.get(cls);
    return last && open.includes(last) ? last : (open[0] ?? "rifleman");
  }
  private classInputs() {
    return Array.from(this.element.querySelectorAll<HTMLInputElement>('input[name="soldier-class"]'));
  }
  private detail(id: Loadout) {
    let d = this.details.get(id);
    if (!d)
      this.details.set(
        id,
        (d = kitDetail(this.setup.map, id, this.tanksOn, this.faction, this.setup.kit ?? kitFor(this.setup.map), this.picked)),
      );
    return d;
  }
  private card(id: SoldierClass, kits: Loadout[], index: number) {
    const { name, role } = classRules[id],
      emblem = classEmblems[id];
    return `<label class="class-card" data-class="${id}"><input type="radio" name="soldier-class" value="${id}"><span class="kit-index">${index + 1}</span><span class="class-art"${emblem ? "" : ` data-thumb="${kits[0]}"`}>${emblem ? itemIcon(emblem) : ""}</span><span class="class-name">${name}</span><span class="class-role">${role}</span><span class="class-own">${equipmentNames[kits[0]]}</span>${kits.length > 1 ? `<span class="class-guns">${kits.length} guns</span>` : ""}</label>`;
  }
  private tile(id: Loadout) {
    const d = this.detail(id);
    const weapon = d.carried?.name ?? d.primary.id;
    return `<label class="kit-tile" data-kit="${id}" data-class="${classOfLoadout[id]}"><input type="radio" name="loadout" value="${id}"><span class="kit-thumb" data-thumb="${id}">${d.carried ? itemIcon(d.carried.kind) : ""}</span><span class="kit-name">${d.name}</span><span class="kit-weapon">${escape(weapon)}</span><span class="kit-lock"></span></label>`;
  }
  // Weapon thumbnails draw one per idle moment, so the briefing never stalls.
  private fillThumbnails() {
    const queue = this.kits.filter((id) => !this.detail(id).carried);
    const idle = (fn: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(fn, { timeout: 400 }) : setTimeout(fn, 30));
    const next = () => {
      const id = queue.shift();
      if (!id) return;
      for (const slot of Array.from(this.element.querySelectorAll(`[data-thumb="${id}"]`)))
        if (!slot.innerHTML) slot.innerHTML = picture(this.detail(id).primary, "thumb");
      idle(next);
    };
    idle(next);
  }
  /** What the class he has can be made into (src/class-mastery.ts): each choice, what it gives and takes, or what earns it. */
  private showMastery() {
    const box = this.element.querySelector<HTMLElement>(".mastery")!,
      cls = classOfLoadout[this.current],
      ids = this.masteries ? masteryIds.filter((id) => masteryRules[id].soldierClass === cls) : [];
    // Not every class has a choice.
    box.hidden = !ids.length;
    if (!ids.length) return box.replaceChildren();
    const record = readMastery(),
      had = document.activeElement !== null && box.contains(document.activeElement);
    const card = (id: MasteryId | "", on: boolean, open: boolean, body: string) =>
      `<label class="mastery-card${on ? " selected" : ""}${open ? "" : " locked"}"><input type="radio" name="mastery" value="${id}"${on ? " checked" : ""}${open && !this.disabled ? "" : " disabled"}>${body}</label>`;
    const taken = ids.find((id) => record.picked.includes(id) && fitsKit(id, this.current));
    box.innerHTML = `<h3>${classRules[cls].name} mastery <small>Swap one thing for another</small></h3><div>${card("", !taken, true, `<b>Standard</b><span>The usual kit</span>`)}${ids
      .map((id) => {
        const { name, gain, cost, deed, only } = masteryWords[id],
          { need } = masteryRules[id],
          done = deedsDone(record, id),
          earned = isEarned(record, id),
          fits = fitsKit(id, this.current);
        const foot = !earned
          ? `<span class="mastery-deed">${deed} · ${done} of ${need}</span><i class="mastery-bar" style="--done:${done / need}"></i>`
          : fits
            ? ""
            : `<span class="mastery-deed">${only}</span>`;
        return card(
          id,
          id === taken,
          earned && fits,
          `<b>${name}</b><span class="mastery-gain">${gain}</span><span class="mastery-cost">${cost}</span>${foot}`,
        );
      })
      .join("")}</div>`;
    for (const input of Array.from(box.querySelectorAll<HTMLInputElement>("input")))
      input.addEventListener("change", () => {
        if (!input.checked) return;
        pickMastery(cls, (input.value || undefined) as MasteryId | undefined);
        this.picksChanged();
      });
    if (had) box.querySelector<HTMLInputElement>("input:checked")?.focus({ preventScroll: true });
  }
  /** What he can fit to the gun he has (src/gun-fittings.ts). */
  private showFittings() {
    const { primary, carried: packed } = this.detail(this.current);
    fittingsBox(
      this.element.querySelector<HTMLElement>(".fittings")!,
      this.masteries && !packed && this.current !== "spy" ? primary.stats : undefined,
      this.disabled,
      () => this.picksChanged(),
    );
  }
  private picksChanged() {
    this.details.clear();
    this.pick(this.current, false);
    this.element.dispatchEvent(new CustomEvent("masterychange", { bubbles: true }));
  }
  /** The training camp lends its own kit, and so do the missions. */
  private get masteries() {
    return !this.setup.kits && masteryOffered(this.setup.map);
  }
  private get picked() {
    return this.masteries ? allPicks() : [];
  }
  private input(id: string) {
    return this.element.querySelector<HTMLInputElement>(`input[name="loadout"][value="${id}"]`);
  }
  private pick(id: Loadout, fromUser: boolean) {
    const input = this.input(id);
    if (!input || input.disabled) id = "rifleman";
    this.current = id;
    this.input(id)!.checked = true;
    for (const tile of Array.from(this.element.querySelectorAll<HTMLElement>(".kit-tile")))
      tile.classList.toggle("selected", tile.dataset.kit === id);
    const cls = classOfLoadout[id];
    this.lastIn.set(cls, id);
    for (const input of this.classInputs()) {
      input.checked = input.value === cls;
      input.closest(".class-card")!.classList.toggle("selected", input.checked);
    }
    // Only the guns of the class he has, and none to choose from where there is one.
    const guns = this.kits.filter((kit) => classOfLoadout[kit] === cls);
    for (const tile of Array.from(this.element.querySelectorAll<HTMLElement>(".kit-tile")))
      tile.hidden = !guns.includes(tile.dataset.kit as Loadout);
    this.element.querySelector<HTMLElement>(".kit-list")!.hidden = guns.length < 2;
    this.showMastery();
    this.showFittings();
    this.element.querySelector(".kit-detail")!.innerHTML = detailMarkup(this.detail(id), this.faction);
    this.element.dispatchEvent(new CustomEvent("kitchange", { bubbles: true, detail: this.detail(id) }));
    if (fromUser) this.onchange?.(new Event("change"));
  }
  get value(): Loadout {
    return this.current;
  }
  set value(id: string) {
    this.pick(id as Loadout, false);
  }
  get disabled() {
    return this.element.classList.contains("disabled");
  }
  set disabled(off: boolean) {
    this.element.classList.toggle("disabled", off);
    for (const input of Array.from(this.element.querySelectorAll<HTMLInputElement>('input[name="loadout"]')))
      input.disabled = off || (input.value === "antiTank" && !this.tanksOn);
    for (const input of this.classInputs()) input.disabled = off;
    this.showMastery();
    this.showFittings();
  }
  get selected(): KitDetail {
    return this.detail(this.current);
  }
  /** A side has only so many spies (src/spy.ts); one who is a spy already keeps his place. */
  setSpies(full: boolean) {
    const input = this.classInputs().find((i) => i.value === "spy"),
      card = input?.closest<HTMLElement>(".class-card");
    if (!input || !card) return;
    input.disabled = full || this.disabled;
    this.input("spy")!.disabled = input.disabled;
    card.classList.toggle("locked", full);
    card.querySelector(".class-own")!.textContent = full ? "Your side has two spies already" : equipmentNames.spy;
    if (full && this.current === "spy") this.pick("rifleman", true);
  }
  /** The anti-tank kit is only issued where tanks fight. */
  setTanks(on: boolean) {
    this.tanksOn = on;
    this.details.delete("antiTank");
    const input = this.input("antiTank");
    if (!input) return;
    input.disabled = !on || this.disabled;
    const tile = input.closest<HTMLElement>(".kit-tile")!;
    tile.classList.toggle("locked", !on);
    tile.querySelector(".kit-lock")!.textContent = on ? "" : "Tanks on only";
    if (!on && this.current === "antiTank") this.pick("rifleman", true);
  }
}
