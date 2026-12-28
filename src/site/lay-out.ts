// Lays out the battlefield a visitor has picked while they read. The battle
// opens in this same page and finds the map ready; one that is half done is
// carried on from there. Fetched on its own, as the website itself needs none of it.
import { everyField } from "../battlefields";
import { WorkCancelled } from "../engine/sliced-work";
import { prepareMap } from "../lazy-map";

/** `cancelled`: another battlefield was picked, or a battle is opening. `pause`: waits for an idle moment. */
export async function layOut(id: string, cancelled: () => boolean, pause: () => Promise<void>) {
  const map = everyField.find((field) => field.id === id);
  try {
    if (map) await prepareMap(map, { cancelled, pause });
  } catch (error) {
    if (!(error instanceof WorkCancelled)) console.warn("The battle lays its own map out", error);
  }
}
