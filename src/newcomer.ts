// Someone's first battle. A visitor who has fought nothing and chosen nothing
// starts where the game is easiest to understand: on the side that attacks,
// so there is a flag to go and take, and against easy bots. Both are written
// down as if he had picked them, so the website shows them, the battle reads
// them as it reads any choice, and he can change them like any other.
//
// In timed test battles on the Spring Offensive the attacker's first flag fell
// 71 s in; a defender had none to take until his own side lost one.
import { loadRecord, type ServiceRecord } from "./career";
import { saveKeys, type SaveStore } from "./save-store";
import { fields } from "./site/catalogue";
import { gameParams } from "./visit";

type Store = Pick<SaveStore, "get" | "set" | "getItem" | "setItem">;

/** Nobody has fought a battle in this browser yet. */
export const isNewcomer = (store: Store) => loadRecord(store).battles === 0;

/** The help for his first battles runs for this many at most, taken a flag or not. */
export const newcomerBattles = 3;
/** He still gets it: no flag taken yet, in his first few battles. */
export const stillNew = (record: Pick<ServiceRecord, "battles" | "captures">) => record.captures === 0 && record.battles < newcomerBattles;

// Any of these means the visitor has chosen for himself, or has been here a while.
const chosen = [
  saveKeys.side,
  saveKeys.difficulty,
  saveKeys.loadout,
  saveKeys.lastMap,
  saveKeys.trainingTimes,
  saveKeys.shootHouseTimes,
] as const;

/** Run once a page load, before anything reads the choices. Scripted runs keep the game's own defaults. */
export function welcomeNewcomer(store: Store, params = new URLSearchParams()) {
  if (gameParams.some((name) => name !== "play" && params.has(name))) return false;
  if (!isNewcomer(store) || chosen.some((key) => store.get(key) !== null)) return false;
  // Blue is the default, and stays unwritten (src/site/choices.ts).
  store.set(saveKeys.side, JSON.stringify(Object.fromEntries(fields.filter((f) => f.attacker === "red").map((f) => [f.id, "red"]))));
  store.set(saveKeys.difficulty, "recruit");
  return true;
}
