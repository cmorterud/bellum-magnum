import type { MapDefinition } from "./map";
import { publicAsset } from "./public-assets";
import { supportsTanks } from "./tanks";
import { mapTraits } from "./map-traits";
export const battlefieldInfo = {
  "fort-vaux": {
    setting: "Verdun · 1916",
    factions: "France · Imperial Germany",
    description: "Fight through flooded chambers and vaulted galleries for three flags. No artillery.",
  },
  zeppelin: {
    setting: "Western Front · 1917",
    factions: "France · Imperial Germany",
    description:
      "Board a German airship adrift above the clouds at dusk. Fight along its keel, gallery and top walk for both engine stations, the bomb bay and the gun platforms out on the hull, while French scouts attack the raid. No artillery.",
  },
  training: {
    setting: "Field training camp",
    factions: "British, French & German equipment",
    description:
      "Ten guided exercises, including gas and first aid, tank handling, and a final squad exercise. Free practice and resettable stations.",
  },
  verdun: {
    setting: "Verdun · June 1916",
    factions: "France · Imperial Germany",
    description: "Fleury and Thiaumont under a phosgene barrage: cratered woods, five flags and the Thiaumont crossroads at the center.",
  },
  industrial: {
    setting: "Industrial skirmish",
    factions: "Training teams",
    description: "Close lanes and industrial cover. Three control points.",
  },
  trenches: {
    setting: "Ypres salient · August 1917",
    factions: "Britain · Imperial Germany",
    description: "Frezenberg, east of Ypres: flooded farmland, farm pillboxes and exposed trench crossings. Four flags.",
  },
  "night-raid": {
    setting: "Ypres salient · 1917",
    factions: "Britain · Imperial Germany",
    description: "Ypres after dark. You see fifteen meters; lamps, flares and shell bursts show the rest. Four flags.",
  },
  headland: {
    setting: "Atlantic coast · 1917",
    factions: "France · Imperial Germany",
    description: "Graybox preview. A lighthouse headland with a town square between cliff-top parks. Three flags.",
  },
  "spring-offensive": {
    setting: "St. Quentin · March 1918",
    factions: "Britain · Imperial Germany",
    description:
      "Britain's defence in depth in morning fog: forward-zone redoubts, a battle zone round a ruined village and brickworks, a rear zone at the railhead, and a tank lane. Germany storms all three zones; domination fights for all nine flags.",
  },
  gallipoli: {
    setting: "Anzac · August 1915",
    factions: "ANZAC · Ottoman Empire",
    description:
      "Climb from the beach through scrub gullies to Lone Pine, Quinn's Post, the Nek and the summit of Chunuk Bair, 45 m above the sea. Eight flags in four phases; no gas, no tanks.",
  },
  railhead: {
    setting: "Bapaume · March 1918",
    factions: "Britain · Imperial Germany",
    description:
      "A walled railway goods yard: two sidings of wagons and a shell dump in a 44 m square. Constant close-quarters fighting for three flags. No artillery.",
  },
  sawmill: {
    setting: "Vosges · 1915",
    factions: "France · Imperial Germany",
    description:
      "A small mountain valley for capture the flag: one flag in each blockhouse, a ruined sawmill in the middle and a hide on each ridge. Eight a side.",
  },
  village: {
    setting: "Nimy, Mons · August 1914",
    factions: "Britain · Imperial Germany",
    description:
      "The Mons–Condé canal at Nimy: the railway bridge, swing bridge and lock, Nimy church and the town square, back to Mons station and the slag heap. Germany attacks across the canal in three phases. No gas.",
  },
};
// Soldiers a side each battlefield starts with: resolveTeamSize(map) written
// out. Reading map.defaultTeamSize lays an unbuilt battlefield out
// (src/lazy-map.ts), which froze the landing while a card or pin only showed,
// and most maps leave it unset (the simulation falls back to 50), which wrote
// "undefined a side". battlefield-info.test.ts keeps this in step.
export const battlefieldTeamSize: Record<MapDefinition["id"], number> = {
  "fort-vaux": 6,
  zeppelin: 8,
  training: 4,
  verdun: 50,
  industrial: 5,
  trenches: 50,
  "night-raid": 50,
  headland: 25,
  "spring-offensive": 64,
  gallipoli: 50,
  village: 50,
  sawmill: 8,
  railhead: 6,
};
/** "50 a side. " for a battlefield's card, or nothing where a count means nothing. */
export function teamSizeLine(map: Pick<MapDefinition, "id">) {
  const size = battlefieldTeamSize[map.id];
  if (mapTraits(map).practice || !size) return "";
  if (map.id === "fort-vaux") return `Indoor ${size}v${size}. `;
  if (map.id === "zeppelin") return `Airship ${size}v${size}. `;
  if (map.id === "railhead") return `Close quarters ${size}v${size}. `;
  return `${size} a side. `;
}
export function battlefieldCard(map: MapDefinition, href?: string) {
  const info = battlefieldInfo[map.id];
  const roster = map.id === "fort-vaux" || map.id === "zeppelin" || map.id === "railhead" ? teamSizeLine(map) : "";
  // Maps that field tanks say so on their card, over the preview image.
  const tanks = supportsTanks(map) ? `<em class="tank-badge">TANKS</em>` : "";
  const content = `${tanks}<img src="${publicAsset(`previews/${map.id}.jpg`)}" alt="${map.name} battlefield" width="320" height="180" loading="lazy"><strong>${map.name}</strong><small>${info.setting} · ${info.factions}</small><p>${roster}${info.description}</p>`;
  return href
    ? `<a data-battlefield="${map.id}" href="${href}">${content}</a>`
    : `<span data-battlefield="${map.id}" aria-current="page">${content}</span>`;
}
