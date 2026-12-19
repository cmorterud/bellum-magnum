// The five classes a soldier can fight as. Each kit (src/loadouts.ts Loadout)
// belongs to one class; a class is the role, what it carries besides its gun,
// and how it looks across a field (src/class-kit-look.ts). The kit ids stay
// as they were: they go over the co-op wire and into saved settings.
import type { Loadout } from "./loadouts";

export type SoldierClass = "rifleman" | "sniper" | "gunner" | "medic" | "sapper";
export const soldierClassIds: readonly SoldierClass[] = ["rifleman", "sniper", "gunner", "medic", "sapper"];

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
};
export const classOf = (p: { loadout?: Loadout }): SoldierClass => classOfLoadout[p.loadout ?? "rifleman"] ?? "rifleman";

export interface ClassRules {
  name: string;
  /** One line: what the class is for. */
  role: string;
  /** Hand grenades each life. */
  grenades: number;
}
export const classRules: Record<SoldierClass, ClassRules> = {
  // The assault man: the most bombs, to clear a bay.
  rifleman: { name: "Rifleman", role: "Takes and clears trenches", grenades: 4 },
  // Hangs back; one bomb for a man who gets too close.
  sniper: { name: "Sniper", role: "Kills and marks from far off", grenades: 1 },
  gunner: { name: "Gunner", role: "Pins the enemy and holds ground", grenades: 2 },
  // The stretcher bearer (src/medic.ts): his work is the wounded.
  medic: { name: "Stretcher bearer", role: "Gets the wounded back into the fight", grenades: 1 },
  sapper: { name: "Sapper", role: "Opens the way through wire and walls", grenades: 2 },
};

/** Hand grenades a soldier starts a life with (the mortar man carries one: the tube does the rest). */
export const grenadesFor = (loadout: Loadout | undefined) =>
  loadout === "mortar" ? 1 : classRules[classOfLoadout[loadout ?? "rifleman"]].grenades;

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
