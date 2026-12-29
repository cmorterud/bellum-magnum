// What the loading cover tells someone in his first battles, in place of the
// field notes: what he is there to do, and the six keys he needs. The keys are
// the game's own (the test holds them to src/controls.ts, whose code the website
// does without), so they are left out for a controller or a changed key.
import { loadRecord } from "../career";
import { inputNames } from "../input-names";
import type { CoverCard } from "../loading-cover";
import { stillNew } from "../newcomer";
import { saveKeys, type SaveStore } from "../save-store";
import { holdBrief, modeOf, roleOf, type Field, type ModeId, type Side } from "./catalogue";

export const firstKeys = [
  ["WASD", "Move"],
  ["Shift", "Run"],
  ["Right click", "Aim"],
  ["Left click", "Shoot"],
  ["R", "Reload"],
  ["C", "Crouch"],
] as const;

const goals: Record<string, string> = {
  Attacking: "Your side attacks. Run to a flag and stay beside it until it is yours.",
  Defending: "Your side defends. Stay near your flags and shoot anyone who comes.",
};
const holdGoal = "Run to a flag and stay beside it until it is yours. Hold more flags than the enemy to win.";

export function firstCover(store: Pick<SaveStore, "getItem" | "setItem">, field: Field, mode: ModeId, side: Side): CoverCard["first"] {
  // A mission briefs its own squad.
  if (!stillNew(loadRecord(store)) || modeOf(field, mode).mission) return undefined;
  return {
    goal: goals[roleOf(field, mode, side)] ?? (modeOf(field, mode).brief === holdBrief ? holdGoal : modeOf(field, mode).brief),
    keys: inputNames.pad || store.getItem(saveKeys.controls) ? [] : firstKeys,
  };
}
