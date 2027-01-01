// What the loading cover tells someone in his first battles, in place of the
// field notes: what he is there to do, and the six keys he needs. The keys are
// the game's own (the test holds them to src/controls.ts, whose code the website
// does without), so they are left out for a controller or a changed key.
import { loadRecord } from "../career";
import { inputNames } from "../input-names";
import type { CoverCard } from "../loading-cover";
import type { MissionId } from "../missions/types";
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

const flying = [
    ["Mouse", "Steer"],
    ["W", "Faster"],
    ["S", "Slower"],
    ["Left click", "Shoot"],
  ] as const,
  gunning = [
    ["Mouse", "Aim"],
    ["Left click", "Shoot"],
    ["E", "Circle where you look"],
    ["S", "Climb away"],
  ] as const,
  riding = [
    ["Mouse", "Turn"],
    ["W", "Faster"],
    ["S", "Slower"],
    ["Space", "Jump"],
    ["Left click", "Sabre"],
  ] as const;
/** Where he starts in the air or on a horse, the keys for that. */
const missionKeys: Partial<Record<MissionId, readonly (readonly [string, string])[]>> = {
  "dawn-patrol": flying,
  "eye-in-the-sky": gunning,
  charge: riding,
};
const goals: Record<string, string> = {
  Attacking: "Your side attacks. Run to a flag and stay beside it until it is yours.",
  Defending: "Your side defends. Stay near your flags and shoot anyone who comes.",
};
const holdGoal = "Run to a flag and stay beside it until it is yours. Hold more flags than the enemy to win.";

export function firstCover(store: Pick<SaveStore, "getItem" | "setItem">, field: Field, mode: ModeId, side: Side): CoverCard["first"] {
  if (!stillNew(loadRecord(store))) return undefined;
  const { mission, brief } = modeOf(field, mode);
  return {
    goal: mission ? brief : (goals[roleOf(field, mode, side)] ?? (brief === holdBrief ? holdGoal : brief)),
    keys: inputNames.pad || store.getItem(saveKeys.controls) ? [] : ((mission && missionKeys[mission.id]) ?? firstKeys),
  };
}
