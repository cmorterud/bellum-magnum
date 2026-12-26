// Prints a hash of each battlefield as it is laid out and lit, for
// tools/media-stamps.mjs, which bundles and runs this: its map, the shape of
// its ground, its light and its traits. A change to code that leaves the
// battlefield as it was leaves the hash as it was.
import { createHash } from "node:crypto";
import { battlefields, everyField } from "../src/battlefields";
import { groundStamp, guideModes, layoutStamp } from "../src/map-guide-data";
import { mapScenes } from "../src/maps/scenes";
import { mapTraits } from "../src/map-traits";

// Where bots may walk doesn't show in a picture.
const unseen = new Set(["navigationPoints", "navSpacing"]);
const plain = (key: string, value: unknown) =>
  unseen.has(key) ? undefined : typeof value === "number" ? Math.round(value * 1000) / 1000 : value;

const out: Record<string, { hash: string; layouts: Record<string, string> }> = {};
for (const field of everyField) {
  const modes = guideModes(field),
    map = modes[0].map;
  // Reading the ground first lays out a map that is built on first use (src/lazy-map.ts).
  const ground = groundStamp(map);
  const text = [ground, ...[map, mapScenes[field.id as keyof typeof mapScenes], mapTraits(map)].map((part) => JSON.stringify(part, plain))];
  out[field.id] = {
    hash: createHash("sha256").update(text.join("\n")).digest("hex").slice(0, 12),
    // The map guide has no heatmap of a field with only a mission on it.
    layouts: Object.fromEntries((battlefields.includes(field) ? modes : []).map((mode) => [mode.id, layoutStamp(mode.map)])),
  };
}
console.log(JSON.stringify(out));
