// The ids of the battlefields, for tools that run without a bundler, which
// can't import the cards themselves: a folder each in src/maps, in the order
// src/maps/cards.ts lists them.
import { readFileSync, readdirSync } from "node:fs";

/** Everything that can be fought on, the graybox range too. */
export const mapIds = readdirSync(new URL("../src/maps", import.meta.url), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

/** The cards' ids in their list's order, from the text of src/maps/cards.ts. */
export function listedIds(source) {
  const folder = new Map([...source.matchAll(/import \{ (\w+) \} from "\.\/([\w-]+)\/card"/g)].map(([, name, id]) => [name, id]));
  const list = source.match(/const list = \[([^\]]*)\]/)?.[1] ?? "";
  return list
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => folder.get(name) ?? name);
}
/** What players are offered, in the briefing's order. */
export const offeredMapIds = listedIds(readFileSync(new URL("../src/maps/cards.ts", import.meta.url), "utf8"));

const cardOf = (id) => readFileSync(new URL(`../src/maps/${id}/card.ts`, import.meta.url), "utf8");
const phoneOnly = new Set(offeredMapIds.filter((id) => /^\s*phone: true\b/m.test(cardOf(id))));
// On trial behind ?horde (src/horde/offered.ts).
const trial = /hordeForEverybody: boolean = true/.test(readFileSync(new URL("../src/horde/offered.ts", import.meta.url), "utf8"))
  ? new Set()
  : new Set(offeredMapIds.filter((id) => /^\s*modes: \["horde"\]/m.test(cardOf(id))));
/** What the briefing's picker shows on a computer while `map` is open: one made for phones only, or on trial, only shows there itself. */
export const pickerMapIds = (map) => offeredMapIds.filter((id) => id === map || !(phoneOnly.has(id) || trial.has(id)));
