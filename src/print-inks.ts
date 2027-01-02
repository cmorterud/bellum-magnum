import type { MapDefinition } from "./map";
import { hexColor } from "./map-look";
import type { PrintInks } from "./engine/render/print-look";
import { comicLook } from "./art-look";
import { snowy } from "./snow";
import { printStrength } from "./print-strength";

// The art style: every battlefield is a plate from one portfolio of war
// posters, printed in seven inks (docs/ART_STYLE.md). Two are the same on
// every plate, which is most of what makes them a set: the blue-black key and
// the warm paper. The rest belong to the place.
//
// The land's colour also tells the war: harvest gold in 1914, scorched and
// green in 1915, the sap gone at Verdun in 1916, sulphur and slime at Ypres in
// 1917, and the first pale green of 1918.

const key = "#1b222e",
  paper = "#f4e9cf";

interface Plate {
  /** Shaded ground, leaves and walls. */
  land: string;
  /** The same in the sun. */
  light: string;
  /** The sky, and all that is far off. */
  sky: string;
  /** Brick, tile and rust. */
  warm: string;
  /** The sun, or the moon. */
  disc: string;
  lift: number;
  own?: number;
}

export const plates: Record<MapDefinition["id"], Plate> = {
  // Nimy, August 1914: dusty straw and brick, and a pale sky.
  village: { land: "#5b6450", light: "#cdbf98", sky: "#a9b4af", warm: "#94604c", disc: "#efcf94", lift: 0.9 },
  // Anzac, August 1915: dry clay against a hazy Aegean.
  gallipoli: { land: "#85695a", light: "#d6c4a2", sky: "#9aaeae", warm: "#93604c", disc: "#fff3d6", lift: 1.0 },
  // The Vosges, June 1915: pine and hay.
  sawmill: { land: "#41604f", light: "#c2bb88", sky: "#a9cdbd", warm: "#a8603c", disc: "#f8d47c", lift: 0.95 },
  // Verdun, June 1916: moss and a flushed dawn.
  verdun: { land: "#5a5a40", light: "#d9a273", sky: "#eba583", warm: "#a9533a", disc: "#fff0c4", lift: 0.9 },
  // Its west, for phones.
  souville: { land: "#5a5a40", light: "#d9a273", sky: "#eba583", warm: "#a9533a", disc: "#fff0c4", lift: 0.9 },
  // Fort Vaux, June 1916: lamplight on stone.
  "fort-vaux": { land: "#5a4c3c", light: "#d2944a", sky: "#9a9a86", warm: "#9d5236", disc: "#f3dfa0", lift: 0.68, own: 0.7 },
  // Ypres, August 1917: slime under a sulphur sky.
  trenches: { land: "#565d49", light: "#c3ba84", sky: "#cdb566", warm: "#96553c", disc: "#f7ecc4", lift: 0.62 },
  // The same field by night: Prussian blue.
  "night-raid": { land: "#23506b", light: "#7fb0b4", sky: "#1f4a63", warm: "#7d5a55", disc: "#dfe6d2", lift: 0.74, own: 0.9 },
  // The dead by a green moon.
  "last-trench": { land: "#33483e", light: "#9fb58c", sky: "#25382f", warm: "#6e4f45", disc: "#dbe8c2", lift: 0.7, own: 0.9 },
  // St Eloi, April 1916: wet clay under a covered moon.
  "st-eloi": { land: "#3a5a5c", light: "#9db39a", sky: "#22405a", warm: "#86604c", disc: "#e9ead2", lift: 0.74, own: 0.9 },
  // Above the clouds, 1917: plum and coral.
  zeppelin: { land: "#5b4570", light: "#ea9f70", sky: "#e08b78", warm: "#b5533f", disc: "#ffc765", lift: 0.85 },
  // The Lys, April 1918: dawn from the air.
  "flanders-sky": { land: "#4d7a66", light: "#e6c085", sky: "#8cc0bd", warm: "#b5583a", disc: "#f9c56c", lift: 0.95 },
  // Beersheba, October 1917: burnt sand under a copper evening.
  beersheba: { land: "#8a5a38", light: "#efbd72", sky: "#e59a62", warm: "#a8472c", disc: "#ffe3a6", lift: 0.98 },
  // St. Quentin, March 1918: chalk, fog and the first green.
  "spring-offensive": { land: "#66745f", light: "#d2c79c", sky: "#b7c4bd", warm: "#a4604a", disc: "#f3c98a", lift: 0.92 },
  // Bapaume, March 1918: coal smoke and rust.
  railhead: { land: "#634c45", light: "#d6a15c", sky: "#e3b274", warm: "#a94c30", disc: "#fdf0cc", lift: 0.88 },
  // The depot: khaki, before any of it.
  training: { land: "#6a6f4b", light: "#d0bd88", sky: "#cfd0ae", warm: "#a8583c", disc: "#fbf0cf", lift: 0.95 },
  "test-yard": { land: "#6a6f4b", light: "#d0bd88", sky: "#cfd0ae", warm: "#a8583c", disc: "#fbf0cf", lift: 0.95 },
};

// Sawmill Valley at Christmas: snow, with fir green in its shade.
export const christmasPlate: Plate = { land: "#4a6358", light: "#d3d9d8", sky: "#a3b7c8", warm: "#a8603c", disc: "#fbe0a8", lift: 0.98 };

const mixed = new Map<string, PrintInks>();

export function printInksFor(map: Pick<MapDefinition, "id">): PrintInks {
  let inks = mixed.get(map.id);
  if (!inks) {
    const p = snowy(map) ? christmasPlate : (plates[map.id] ?? plates.training);
    const [k, land, light, sky, warm, white, disc] = [key, p.land, p.light, p.sky, p.warm, paper, p.disc].map(hexColor);
    inks = { key: k, land, light, sky, warm, paper: white, disc, lift: p.lift, own: p.own };
    mixed.set(map.id, inks);
  }
  return inks;
}

/**
 * The strength to start at: the player's (Controls), unless the address asks
 * for another to compare. `?style=natural` keeps the scene's own colours, and
 * `?style=0` to `100` prints at that strength.
 */
export function artStrength(
  chosen = printStrength,
  asked = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("style"),
): number {
  if (asked === "natural") return 0;
  // The comic look is all or nothing (src/engine/render/comic-look.ts).
  if (asked ? asked === "comic" : comicLook()) return 1;
  const percent = asked ? Number(asked) : Number.NaN;
  return Number.isNaN(percent) ? chosen : Math.min(1, Math.max(0, percent / 100));
}
/** What the renderer prints at now; the slider moves it (src/app/controls.ts). */
export const printSettings = { strength: artStrength() };
