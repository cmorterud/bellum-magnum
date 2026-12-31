// Scenery made in Blender (art/), a trial behind `?blender`. A battle is laid
// out once its models have come. If one can't be had, or takes too long, what
// it stands for is drawn as the shape made in code, for good: nothing is
// swapped under a player's eyes.
import { bagModel } from "../bag-walls";
import type { Work } from "../engine/sliced-work";
import { askForModel, blenderShown, modelHere } from "../model-files";
import { type PropPart, propParts } from "../prop-parts";
import { propsModel } from "../scenery-props";
import { treesModel } from "../shelled-trees";
import { trenchModel } from "../trench-walls";

const props = [bagModel, trenchModel, propsModel, treesModel];
/** The longest a battle's making waits for them. */
const patienceMs = 5000;

/** Whether the battle that stands was laid out with them. */
let inTime = false;
export function* awaitPropModels(): Work {
  if (!blenderShown("ground")) return;
  if (!props.every(modelHere))
    yield Promise.race([Promise.all(props.map(askForModel)), new Promise((late) => setTimeout(late, patienceMs))]);
  inTime = props.every(modelHere);
}
const sorted = new Map<string, ReadonlyMap<string, PropPart>>();
/** A model's parts by name, if it is wanted and came in time. */
export function propModel(name: string) {
  const parts = inTime ? modelHere(name) : undefined;
  if (parts && !sorted.has(name)) sorted.set(name, propParts(parts));
  return sorted.get(name);
}
