// Prints each battlefield's modes with the stamps the map guide checks
// (src/map-guide-data.ts): the ground an overhead render shows and the
// layout a bot heatmap was played on. tools/map-overheads.mjs and
// tools/map-guide-heat.mjs bundle and run this.
import { battlefields } from "../src/battlefields";
import { groundStamp, guideModes, layoutStamp } from "../src/map-guide-data";

const only = process.argv.slice(2);
const out = battlefields
  .filter((m) => !only.length || only.includes(m.id))
  .map((field) => ({
    id: field.id,
    night: !!field.night,
    modes: guideModes(field).map(({ id, map }) => ({
      id,
      width: map.width,
      depth: map.depth,
      ground: groundStamp(map),
      layout: layoutStamp(map),
    })),
  }));
console.log(JSON.stringify(out));
