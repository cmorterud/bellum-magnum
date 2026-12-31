// What each kit's player can do that others can't, in one line: said over the
// battle as he comes in with it (src/app/class-view.ts).
import type { MasteryId } from "./class-mastery";
import type { Loadout } from "./loadouts";

export interface AbilityKeys {
  interact: string;
  emplace: string;
  grenade: string;
}
/** A choice that changes what he does (src/class-mastery.ts) says so in the class's place. */
const masteryLines = {
  trenchGun: "GET CLOSE · ONE SHOT KILLS",
};
export const abilityLine = (loadout: Loadout, key: AbilityKeys, mastery?: MasteryId): string =>
  (mastery === "bandageBag"
    ? `${key.emplace} · PUT DOWN YOUR BANDAGE BAG　 FRIENDS BY IT HEAL`
    : masteryLines[mastery as keyof typeof masteryLines]) ??
  {
    rifleman: `AIM, THEN ${key.grenade} · FIRE A RIFLE GRENADE`,
    assault: "CLICK FAST TO SHOOT FAST · 4 GRENADES",
    marksman: "HIT AN ENEMY · YOUR WHOLE SIDE SEES HIM",
    periscope: "SHOOT OVER THE TRENCH · STAY BELOW IT",
    support: "STAY NEAR FRIENDS · YOU GIVE THEM AMMO",
    emplacement: `${key.emplace} · SET UP YOUR GUN　 FRIENDS NEAR YOU GET AMMO`,
    mortar: `${key.emplace} · SET UP YOUR MORTAR　 FRIENDS NEAR YOU GET AMMO`,
    medic: `HOLD ${key.interact} BY A HURT FRIEND · HEAL HIM`,
    sapper: `HOLD ${key.interact} AT WIRE OR BROKEN WALLS · CUT OR REPAIR　 ${key.emplace} · BUILD`,
    spy: `HOLD ${key.interact} BY A DEAD ENEMY · WEAR HIS COAT`,
    antiTank: "YOUR BULLETS AND CHARGES HURT TANKS",
  }[loadout];
