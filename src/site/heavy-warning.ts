// A big map picked on a basic computer (src/basic-computer.ts) or one with a slow processor (src/slow-build.ts): it says so and
// offers a light one first, until he has chosen to play a big one all the same.
import { touchVisit } from "../device-gate";
import { lightBattle } from "../light-battle";
import { saveKeys, saveStore } from "../save-store";
import { slowProcessor } from "../slow-build";
import { type Field, fields, forces, lightSize } from "./catalogue";
import type { Site } from "./site";

/** The light battlefield to offer: the lightest, or another if that was his last. */
export const lighterField = (last: string | null): Field =>
  fields.find((f) => f.id === lightBattle.map && f.id !== last) ?? fields.find((f) => f.weight === "light" && f.id !== last)!;

/** Goes into the battle on this field, or first says that it may run slowly. */
export async function warnIfHeavy(site: Site, field: Field, go: () => void) {
  // A phone hears that it needs a computer instead.
  if (!(site.choices.now.light || slowProcessor()) || field.weight !== "heavy" || touchVisit.notice || saveStore.get(saveKeys.heavyAnyway))
    return go();
  const offer = await import("./light-offer").catch(() => undefined);
  if (!offer) return go();
  const lighter = lighterField(saveStore.get(saveKeys.lastMap));
  offer.offerLight(
    {
      title: `${field.name} is a big map`,
      text: "It may load and run slowly on this computer. A small map runs much better.",
      light: `Play ${lighter.name}`,
      small: forces(lighter.modes[0], lightSize(lighter)),
      anyway: `Play ${field.name} anyway`,
    },
    () => {
      site.choices.set({ field: lighter.id });
      site.deploy();
    },
    () => {
      saveStore.set(saveKeys.heavyAnyway, "1");
      go();
    },
  );
}
