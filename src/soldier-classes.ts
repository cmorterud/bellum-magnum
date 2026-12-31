// The seven classes a soldier can fight as. Each kit (src/loadouts.ts Loadout)
// belongs to one class; a class is the role, what it carries besides its gun,
// and how it looks across a field (src/class-kit-look.ts). The kit ids stay
// as they were: they go over the co-op wire and into saved settings.
import type { Loadout } from "./loadouts";

export type SoldierClass = "rifleman" | "assault" | "sniper" | "gunner" | "medic" | "sapper" | "spy";
export const soldierClassIds: readonly SoldierClass[] = ["rifleman", "assault", "sniper", "gunner", "medic", "sapper", "spy"];

export const classOfLoadout: Record<Loadout, SoldierClass> = {
  rifleman: "rifleman",
  marksman: "sniper",
  periscope: "sniper",
  support: "gunner",
  emplacement: "gunner",
  mortar: "gunner",
  antiTank: "sapper",
  medic: "medic",
  sapper: "sapper",
  assault: "assault",
  spy: "spy",
};
export const classOf = (p: { loadout?: Loadout }): SoldierClass => classOfLoadout[p.loadout ?? "rifleman"] ?? "rifleman";

export interface ClassRules {
  name: string;
  /** The one big reason to pick it, on its card in the menu. */
  role: string;
  /** Hand grenades each life. */
  grenades: number;
}
export const classRules: Record<SoldierClass, ClassRules> = {
  // Two bombs, as everybody, and three rifle grenades of his own.
  rifleman: { name: "Rifleman", role: "Good at everything. Start here", grenades: 2 },
  // A self-loading rifle, three hits to a kill, and a bag with two bombs more than anybody.
  assault: { name: "Assault", role: "Shoots fast up close", grenades: 4 },
  sniper: { name: "Sniper", role: "Kills from far away", grenades: 2 },
  gunner: { name: "Gunner", role: "Holds a flag with lots of bullets", grenades: 2 },
  // The stretcher bearer (src/medic.ts): his work is the wounded.
  medic: { name: "Medic", role: "Heals and saves friends", grenades: 2 },
  sapper: { name: "Engineer", role: "Builds cover, cuts wire, blows up walls", grenades: 2 },
  // He works by stealth (src/spy.ts): a knife, a pistol and one bomb for a gun.
  spy: { name: "Spy", role: "Walks among the enemy in their coat", grenades: 2 },
};

/** The kits on offer under their classes, in the order the menu shows the classes. A class with nothing on offer is left out. */
export const byClass = (kits: readonly Loadout[]) =>
  soldierClassIds.map((id) => ({ id, kits: kits.filter((kit) => classOfLoadout[kit] === id) })).filter((c) => c.kits.length > 0);

/** Hand grenades a soldier starts a life with. */
export const grenadesFor = (loadout: Loadout | undefined) => classRules[classOfLoadout[loadout ?? "rifleman"]].grenades;

// Three slots a kit (Cody, 2026-12-31): a main weapon, a pistol for some, and
// one piece of equipment that is the kit's own. The pistol goes to those whose
// main weapon is slow, heavy or not in hand. Missions and training give everybody one.
const pistolKits: ReadonlySet<Loadout> = new Set(["marksman", "periscope", "support", "emplacement", "mortar", "medic", "antiTank", "spy"]);
/** The third slot of each kit, by name. */
export const equipmentNames: Record<Loadout, string> = {
  rifleman: "Rifle grenades",
  assault: "Grenade bag",
  marksman: "Scope",
  periscope: "Periscope",
  support: "Ammo box",
  emplacement: "Ammo box",
  mortar: "Ammo box",
  medic: "Bandages",
  sapper: "Tool kit",
  antiTank: "Charges",
  spy: "Enemy coat",
};
export const carriesPistol = (loadout: Loadout) => pistolKits.has(loadout);

/** Besides hand grenades: smoke for everybody, and the rifleman's rifle grenades. */
export const standardSupply = { grenades: 2, smokes: 1, rifleGrenades: 3 };

// A sniper's hit marks the man he hit for his whole side: a diamond over him
// on every friendly screen, and his own side's bots know where he is, for a
// few seconds. Marked is a soldier field (`marked`) so co-op pages see it too.
export const markRules = {
  ticks: 6 * 30,
};
export type Mark = { tick: number; team: "blue" | "red" };
/** Whether q is marked for `team` at tick. */
export const markedFor = (q: { marked?: Mark | null; hp: number }, team: string, tick: number) =>
  !!q.marked && q.hp > 0 && q.marked.team === team && tick - q.marked.tick < markRules.ticks;
