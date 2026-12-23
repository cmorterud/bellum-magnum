// The briefing's loadout screen: every kit the map's army issues, side by side,
// with the weapon drawn from its game model, the numbers the game plays by
// (src/weapon-stats.ts), and what else the soldier carries. Replaces the old
// kit dropdown; it keeps the dropdown's small interface (value, disabled,
// onchange), so the briefing, the co-op lobby and the rematch screen drive it
// the same way.
import "./loadout-picker.css";
import { emplacedGunName, equipLoadout, factionFor, factions, kitFor, type FactionId, type Kit, type Loadout } from "./loadouts";
import type { MapDefinition } from "./map";
import type { Soldier } from "./sim-types";
import { weaponProfile, equippedStats, type WeaponKind } from "./weapons";
import { roleLabels, soldierHealth, tankHits, weaponStats, weaponTicksPerSecond, type WeaponStats } from "./weapon-stats";
import { mortarFor, mortarRules, mortarExplosionProfile } from "./mortar-stats";
import { issuedKits } from "./issued-kits";
import { classOfLoadout, classRules, grenadesFor, type SoldierClass } from "./soldier-classes";
import { rifleGrenadeRules } from "./rifle-grenade";
export { issuedKits };
import { gasMap } from "./gas";
import { factionGrenade, type GrenadeLook } from "./grenade-look";
import { smokeRules } from "./smoke";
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
    | "plate";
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
  sidearm: CarriedWeapon;
  /** The emplaced gun or mortar a set-up kit carries packed on its back. */
  carried?: { name: string; kind: "emplacement" | "mortar"; detail: string; stats: Stat[] };
  stats: Stat[];
  equipment: Item[];
  /** Why the kit can't be taken right now. */
  locked?: string;
}

const carried = (kind: WeaponKind, id: string): CarriedWeapon => {
  const profile = weaponProfile({ weapon: kind, weaponId: id }),
    stats = equippedStats({ weapon: kind, weaponId: id });
  return {
    kind,
    id,
    stats,
    role: stats ? roleLabels[stats.role] : kind === "rifle" ? "Semi-automatic trainer" : "Weapon",
    damage: profile.damage,
    roundsPerMinute: (60 * weaponTicksPerSecond) / profile.shotTicks,
    reloadSeconds: profile.reloadTicks / weaponTicksPerSecond,
    magazine: profile.magazine,
    reserve: profile.reserve,
  };
};
// The bars compare against everything an infantryman can carry.
const handWeapons = weaponStats.filter((w) => w.role !== "emplaced");
const best = {
  damage: Math.max(...handWeapons.map((w) => w.damage.chest)),
  rate: Math.max(...handWeapons.map((w) => w.roundsPerMinute)),
  reload: Math.min(...handWeapons.map((w) => w.reloadSeconds)),
  rounds: Math.max(...handWeapons.map((w) => w.magazine + w.reserve)),
};
const clamp01 = (v: number) => Math.max(0.04, Math.min(1, v));
const trim = (n: number, digits = 1) => Number(n.toFixed(digits)).toString();

function reach(w: CarriedWeapon): Stat {
  const role = w.stats?.role,
    falloff = w.stats?.falloff;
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
  if (role === "rifle") return { label: "Range", value: "Long", note: "Iron sights", score: 0.78 };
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
      note: `to knock out through the plates (${plate.immobilize} throw a track) · ${slit.knockOut} through the vision slits`,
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
      note: `${hits === 1 ? "One chest hit kills" : `${hits} chest hits to kill`}${head === 1 && hits > 1 ? " · head shots kill" : ""}`,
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
  rifleman: [
    "Rifle grenades: with the sights up, the grenade key fires a bomb from the muzzle cup, out to about 90 m, bursting where it lands",
    "Bomber: four hand grenades, the most of any class",
    "Bayonet charge from a sprint",
  ],
  sniper: [
    "Every man you hit and leave alive is marked for your whole side for six seconds, and your side's bots know where he is",
    "Loophole plate: the set-up key props a steel plate in front of you; lie behind it and fire through the slit",
    "A pale sacking cover hides the helmet's shine and outline",
    "One grenade: you are meant to be far from the bombing",
  ],
  gunner: ["Ammunition box: every 3 s each comrade within 8 m gets a magazine of reserve back, and every 30 s a grenade", "Two grenades"],
  medic: [
    "Bandages a downed man in 1.5 s instead of 4, and he gets up with 70 health instead of 30",
    "Hold Interact beside a hurt comrade on his feet to dress him back to full",
    "Dresses his own wounds as often as he likes, back to full",
    "Your side's bots send him first when a man goes down, from up to 60 m",
  ],
  sapper: [
    "Wire cutters: hold Interact at a wire belt to cut a lane through it in 2 s",
    "Bundled charges instead of grenades: bring down timber and walls, cut wire wide and hurt tanks",
  ],
};
const descriptions: Record<Loadout, { name: string; tagline: string; description: string }> = {
  rifleman: {
    name: "Rifleman",
    tagline: "Takes and clears trenches",
    description:
      "Goes forward with the squad and takes the flags. The service rifle kills with a head shot and drops a man with two body hits; the bayonet and grenades clear a trench bay.",
  },
  marksman: {
    name: "Sniper",
    tagline: "Kills and marks from far off",
    description:
      "Hangs back on a firing step or in a ruin and works through a 4× scope. Any chest or head hit kills, and a man you only wound is marked for your side. The bolt is slow and the scope narrows your view.",
  },
  periscope: {
    name: "Periscope sniper",
    tagline: "Fires over the parapet unseen",
    description:
      "A rifle in a frame with a mirror periscope: it fires over the parapet while your head stays below it. The aim is slow and loose, and the top mirror can be shot away.",
  },
  support: {
    name: "Machine gunner",
    tagline: "Pins the enemy down",
    description:
      "Carries a light machine gun to cover an advance or hold a flag. Long bursts heat the barrel until it jams, so fire in bursts and let it cool.",
  },
  emplacement: {
    name: "Emplacement gunner",
    tagline: "Holds a sector with a mounted gun",
    description:
      "Carries a heavy machine gun packed on the back, sets it on the parapet or a wall and sweeps a lane with long bursts. Only the pistol is in hand while the gun is packed.",
  },
  mortar: {
    name: "Trench mortar",
    tagline: "Drops bombs into the next trench",
    description:
      "Carries a one-man trench mortar. Set it down, wind the range card in or out and lob bombs into the next trench line, out of sight. It hurts both sides; mind your own men.",
  },
  medic: {
    name: "Stretcher bearer",
    tagline: "Gets the wounded back into the fight",
    description:
      "Follows the attack with field dressings and a Red Cross brassard. Kneel by a downed man to bandage him fast and stand him up fit to fight, and patch up anyone hurt who is still on his feet. Carries the service rifle, but his work is the wounded.",
  },
  sapper: {
    name: "Sapper",
    tagline: "Opens the way through wire and walls",
    description:
      "A pioneer with wire cutters and bundled charges. Cut lanes through the belts in front of the enemy line, and blow in the walls and dugouts the riflemen can't get into. Carries the service rifle.",
  },
  antiTank: {
    name: "Anti-tank",
    tagline: "Stops tanks",
    description:
      "Armour-piercing rounds that wear a tank down: put them into its plates, and into the vision slits for the most harm. Still a rifle against infantry.",
  },
};

/** A kit's name as the screen shows it ("Machine gunner"). */
export const kitName = (loadout: Loadout) => descriptions[loadout].name;

/** Everything the screen says about one kit, read from the game's own data. */
export function kitDetail(
  map: MapDefinition,
  loadout: Loadout,
  tanksOn = true,
  faction = factionFor(map, "blue"),
  kit: Kit = kitFor(map),
): KitDetail {
  const soldier = { faction } as Soldier;
  equipLoadout(soldier, loadout, kit);
  const inventory = soldier.inventory!;
  const primary = carried(inventory.primary.kind, inventory.primary.id),
    sidearm = carried(inventory.sidearm.kind, inventory.sidearm.id);
  const setUp = loadout === "emplacement" || loadout === "mortar";
  const grenade: GrenadeLook = factionGrenade(faction);
  const grenades = grenadesFor(loadout),
    cls = classOfLoadout[loadout];
  const bayonet = primary.kind === "serviceRifle" && !setUp;
  const equipment: Item[] = [
    { name: sidearm.id, icon: "pistol", detail: `${sidearm.role} · ${sidearm.magazine} rounds · ${sidearm.damage} damage` },
    {
      name: cls === "sapper" ? "Bundled charge" : grenade.name,
      icon: "grenade",
      count: grenades,
      detail:
        cls === "sapper"
          ? "Grenade heads wired round one: breaks walls and timber, cuts wire wide, hurts tanks"
          : loadout === "mortar"
            ? "One bomb; the mortar does the rest"
            : grenades === 1
              ? "One bomb, for a man who gets too close"
              : "Thrown over cover to clear a bay",
    },
    { name: "Smoke grenade", icon: "smoke", count: smokeRules.perSpawn, detail: "Screens a crossing for a few seconds" },
    ...(cls === "rifleman" && primary.kind === "serviceRifle"
      ? [
          {
            name: "Rifle grenades",
            icon: "grenade" as const,
            count: rifleGrenadeRules.perLife,
            detail: "Sights up and the grenade key: fired from the muzzle cup to about 90 m",
          },
        ]
      : []),
    ...(cls === "medic"
      ? [{ name: "Field dressings", icon: "dressing" as const, detail: "Bandage the downed in 1.5 s; dress the standing back to full" }]
      : []),
    ...(cls === "gunner"
      ? [{ name: "Ammunition box", icon: "ammo" as const, detail: "Comrades within 8 m draw rounds every 3 s and a grenade every 30 s" }]
      : []),
    ...(cls === "sniper"
      ? [
          {
            name: "Loophole plate",
            icon: "plate" as const,
            detail: "Set-up key: a steel plate with a firing slit, once a life; shells and bombs knock it over",
          },
        ]
      : []),
    ...(cls === "sapper"
      ? [{ name: "Wire cutters", icon: "cutters" as const, detail: "Hold Interact at a wire belt: a lane through it in 2 s" }]
      : []),
    ...(gasMap(map)
      ? [{ name: "Gas mask", icon: "mask" as const, detail: "Put it on when the shells hiss; no sights through the eyepieces" }]
      : []),
    ...(map.artillery !== false
      ? [
          {
            name: "Field telephone",
            icon: "telephone" as const,
            detail: gasMap(map)
              ? "Every kit: call a barrage or gas shells from the tactical map, once a minute"
              : "Every kit: call a barrage from the tactical map, once a minute",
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
        { label: "Range", value: `${mortarRules.minRange}–${mortarRules.maxRange} m`, note: "About one trench line ahead", score: 0.7 },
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
    signature: signatures[cls],
    description:
      loadout === "rifleman" && primary.stats?.role === "carbine"
        ? "Goes forward with the squad and takes the flags. Indoors the army issues a short carbine: quick to work in corridors, weaker across open ground. Bayonet and grenades clear a room."
        : loadout === "rifleman" && primary.kind === "rifle"
          ? "Goes forward with the squad and takes the points with a semi-automatic training rifle."
          : about.description,
    primary,
    sidearm,
    carried: carriedKit,
    stats: weaponBars(setUp ? sidearm : primary),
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

export function detailMarkup(kit: KitDetail, faction: FactionId) {
  const grenade = factionGrenade(faction);
  const hero = kit.carried
    ? `<div class="kit-hero carried">${itemIcon(kit.carried.kind)}<div class="kit-hero-sidearm">${picture(kit.sidearm, "large")}<small>In hand: ${escape(kit.sidearm.id)}</small></div></div>`
    : `<div class="kit-hero">${picture(kit.primary, "large")}</div>`;
  const inHand = kit.carried ? kit.sidearm : kit.primary;
  return `<div class="kit-col"><div class="kit-title"><div class="eyebrow">${kit.group.toUpperCase()} · ${escape(factions[faction].name.toUpperCase())}</div><h3>${kit.name}</h3><p class="kit-tagline">${kit.tagline}</p></div>
    ${hero}
    <p class="kit-description">${kit.description}</p>${kit.signature.length ? `<ul class="kit-signature">${kit.signature.map((line) => `<li>${escape(line)}</li>`).join("")}</ul>` : ""}</div><div class="kit-col">
    ${kit.carried ? `<section class="kit-gun"><h4><span>Carried</span>${escape(kit.carried.name)}</h4><p>${escape(kit.carried.detail)}</p>${bars(kit.carried.stats)}</section>` : ""}
    <section class="kit-gun"><h4><span>${kit.carried ? "In hand" : inHand.role}</span>${escape(inHand.id)}${inHand.stats ? `<small>${escape(inHand.stats.round)}</small>` : ""}</h4>${inHand.stats ? `<p>${escape(inHand.stats.summary)}</p>` : ""}${bars(kit.stats)}</section>
    <section class="kit-equipment"><h4><span>Equipment</span></h4><ul>${kit.equipment
      .filter((i) => !(kit.carried && i.icon === "pistol"))
      .map(
        (i) =>
          `<li>${i.icon === "pistol" ? `<span class="item-art wide">${picture(kit.sidearm, "item")}</span>` : `<span class="item-art">${itemIcon(i.icon, grenade)}</span>`}<div><b>${escape(i.name)}${i.count ? ` <em>×${i.count}</em>` : ""}</b><small>${escape(i.detail)}</small></div></li>`,
      )
      .join("")}</ul></section></div>`;
}

// Number keys pick a kit while the briefing shows it (the death card's own
// number keys only work in battle, with the briefing hidden).
let activePicker: LoadoutPicker | undefined;
if (typeof window !== "undefined")
  window.addEventListener("keydown", (event) => {
    const picker = activePicker,
      target = event.target as HTMLElement | null;
    if (!picker?.element.isConnected || picker.element.offsetParent === null || picker.disabled || document.pointerLockElement) return;
    if (
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      target?.closest("input:not([type=radio]):not([type=checkbox]):not([type=range]), select, textarea, dialog")
    )
      return;
    const index = Number(event.key) - 1;
    const kit = Number.isInteger(index) ? picker.options[index] : undefined;
    if (!kit || kit.disabled) return;
    event.preventDefault();
    picker.choose(kit.value);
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
      <div class="loadout-body"><div class="kit-list" role="radiogroup" aria-label="Kit">${this.kits.map((kit, i) => this.tile(kit, i)).join("")}</div>
      <article class="kit-detail" aria-live="polite"></article></div>`;
    for (const input of Array.from(el.querySelectorAll<HTMLInputElement>('input[name="loadout"]')))
      input.addEventListener("change", () => {
        if (input.checked) this.pick(input.value as Loadout, true);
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
  /** Pick a kit as the player would, telling onchange. */
  choose(id: Loadout) {
    if (this.input(id)?.disabled) return;
    this.pick(id, true);
    this.input(id)?.focus({ preventScroll: true });
  }
  private detail(id: Loadout) {
    let d = this.details.get(id);
    if (!d) this.details.set(id, (d = kitDetail(this.setup.map, id, this.tanksOn, this.faction, this.setup.kit ?? kitFor(this.setup.map))));
    return d;
  }
  private tile(id: Loadout, index: number) {
    const d = this.detail(id);
    const weapon = d.carried?.name ?? d.primary.id;
    return `<label class="kit-tile" data-kit="${id}" data-class="${classOfLoadout[id]}"><input type="radio" name="loadout" value="${id}"><span class="kit-index">${index + 1}</span><span class="kit-thumb" data-thumb="${id}">${d.carried ? itemIcon(d.carried.kind) : ""}</span><span class="kit-name">${d.name}</span><span class="kit-weapon">${escape(weapon)}</span><span class="kit-lock"></span></label>`;
  }
  // Weapon thumbnails draw one per idle moment, so the briefing never stalls.
  private fillThumbnails() {
    const queue = this.kits.filter((id) => !this.detail(id).carried);
    const idle = (fn: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(fn, { timeout: 400 }) : setTimeout(fn, 30));
    const next = () => {
      const id = queue.shift();
      if (!id) return;
      const slot = this.element.querySelector(`[data-thumb="${id}"]`);
      if (slot && !slot.innerHTML) slot.innerHTML = picture(this.detail(id).primary, "thumb");
      idle(next);
    };
    idle(next);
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
  }
  /** The kits on offer, with whether each can be taken. */
  get options(): { value: Loadout; name: string; disabled: boolean }[] {
    return this.kits.map((id) => ({ value: id, name: this.detail(id).name, disabled: !!this.input(id)?.disabled }));
  }
  get selected(): KitDetail {
    return this.detail(this.current);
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
