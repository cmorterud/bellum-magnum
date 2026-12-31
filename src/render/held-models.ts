// What the player holds, and his own hands, made in Blender (art/): asked for
// as a battle begins to load, and waited for just before his hands are made, so
// that he never sees one gun turn into another. If they can't be had, or take
// too long, he has the ones made in code.
import type { Work } from "../engine/sliced-work";
import { askForModel, blenderShown, modelHere } from "../model-files";
import type { Soldier } from "../sim-types";
import { gunFiles } from "./blender-guns";

/** The longest a battle's making waits for one, from when it was first asked for: one that never comes holds nothing up twice. */
const patienceMs = 5000;
const waits = new Map<string, Promise<unknown>>();
function inTime(file: string) {
  let wait = waits.get(file);
  if (!wait)
    waits.set(file, (wait = Promise.race([askForModel(file), new Promise((late) => setTimeout(() => late(undefined), patienceMs))])));
  return wait;
}

let handsCame = false;
/** Asks for the hands. True once they have come; false if this visit goes on with those made in code. */
export async function handsInTime(): Promise<boolean> {
  if (!blenderShown("held")) return false;
  return (handsCame = !!(await inTime("hands")));
}
/** The hands, if they came in time: the same ones for the whole visit. */
export const handsModel = () => (handsCame && blenderShown("held") ? modelHere("hands")?.[0] : undefined);

type Carrier = Pick<Soldier, "weaponId" | "inventory">;
const filesOf = (p: Carrier) => [...new Set([p.weaponId, p.inventory?.primary.id, p.inventory?.sidearm?.id])].flatMap(gunFiles);
/** Asks for the guns he carries, and the club and knife. */
export function askForGuns(p: Carrier) {
  return blenderShown("held") ? Promise.all([...filesOf(p), "melee"].map(inTime)) : Promise.resolve([]);
}

/** Before his hands and gun are made. */
export function* awaitHeldModels(p: Carrier | undefined): Work {
  yield Promise.all([handsInTime(), p && askForGuns(p)]);
}
