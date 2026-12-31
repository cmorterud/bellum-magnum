// Scenery made in Blender (art/). A battle is laid out
// once its models have come. If one can't be had, or takes too long, what
// it stands for is drawn as the shape made in code, for good: nothing is
// swapped under a player's eyes.
import { bagModel } from "../bag-walls";
import type { Work } from "../engine/sliced-work";
import { inGoodTime } from "../in-good-time";
import type { MapDefinition } from "../map";
import { type Dressing, mapTraits } from "../map-traits";
import { askForModel, blenderShown, modelHere } from "../model-files";
import { airshipModel, garrisonModel, railwayModel } from "../place-models";
import { type PropPart, propParts } from "../prop-parts";
import { propsModel } from "../scenery-props";
import { treesModel } from "../shelled-trees";
import { trenchModel } from "../trench-walls";

const everywhere = [bagModel, trenchModel, propsModel, treesModel];
/** What only one place shows is fetched only there. */
const of: Partial<Record<Dressing, string>> = { "railhead-yard": railwayModel };

/** Those that the battle that stands was laid out with. */
let inTime: ReadonlySet<string> = new Set();
export function* awaitPropModels(map: Pick<MapDefinition, "id" | "zeppelin" | "fort">): Work {
  if (!blenderShown("ground")) return;
  const props = [
    ...everywhere,
    ...(mapTraits(map).dressing ?? []).flatMap((place) => of[place] ?? []),
    ...(map.zeppelin ? [airshipModel] : []),
    ...(map.fort ? [garrisonModel] : []),
  ];
  if (!props.every(modelHere)) yield inGoodTime(Promise.all(props.map(askForModel)));
  inTime = new Set(props.filter(modelHere));
}
const sorted = new Map<string, ReadonlyMap<string, PropPart>>();
/** A model's parts by name, if it is wanted and came in time. */
export function propModel(name: string) {
  const parts = inTime.has(name) ? modelHere(name) : undefined;
  if (parts && !sorted.has(name)) sorted.set(name, propParts(parts));
  return sorted.get(name);
}
