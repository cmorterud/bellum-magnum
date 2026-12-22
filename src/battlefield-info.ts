import type { MapDefinition } from "./map";
import { publicAsset } from "./public-assets";
import { mapTraits } from "./map-traits";
export const battlefieldInfo: Record<string, { setting: string; factions: string; description: string }> = {
  "fort-vaux": {
    setting: "Verdun · 1916",
    factions: "France · Imperial Germany",
    description: "Fight through flooded chambers, vaulted galleries and a breached court for five flags. No artillery.",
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
      "Basic training with Sergeant Hobbs, from your first step to your first assault in about seven minutes. Then a timed course of ten stations, and free practice with every weapon.",
  },
  verdun: {
    setting: "Verdun · June 1916",
    factions: "France · Imperial Germany",
    description:
      "Fleury and Thiaumont under a phosgene barrage: cratered woods, seven flags and the Thiaumont crossroads at the center. Germany attacks in three phases.",
  },
  trenches: {
    setting: "Ypres salient · August 1917",
    factions: "Britain · Imperial Germany",
    description:
      "Frezenberg, east of Ypres: flooded farmland, farm pillboxes and exposed trench crossings. Britain attacks in three phases; domination fights for seven flags.",
  },
  "night-raid": {
    setting: "Ypres salient · 1917",
    factions: "Britain · Imperial Germany",
    description: "Ypres after dark. You see fifteen meters; lamps, flares and shell bursts show the rest. Seven flags.",
  },
  "spring-offensive": {
    setting: "St. Quentin · March 1918",
    factions: "Britain · Imperial Germany",
    description:
      "Britain's defence in depth in morning fog: forward-zone redoubts, a battle zone round a ruined village and brickworks, a rear zone at the railhead, and a tank lane. Germany storms all three zones; domination fights for ten flags from the railhead to the German support line.",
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
      "A walled railway goods yard: two sidings of wagons and a shell dump in a 44 m square. Constant close-quarters fighting for five flags. No artillery.",
  },
  sawmill: {
    setting: "Vosges · 1915",
    factions: "France · Imperial Germany",
    description:
      "A small mountain valley for capture the flag: one flag in each blockhouse, a ruined sawmill in the middle, and a hide and a sunken lane under each ridge. Eight a side.",
  },
  "flanders-sky": {
    setting: "Flanders · April 1918",
    factions: "Britain · Imperial Germany",
    description:
      "Two of you in one Bristol Fighter at first light: one flies, one mans the gun in the back. Cross the lines, burn three balloons, bomb an ammunition train and bring her home. A mission for one or two.",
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
export const battlefieldTeamSize: Record<string, number> = {
  "fort-vaux": 6,
  zeppelin: 8,
  training: 4,
  verdun: 50,
  trenches: 50,
  "night-raid": 50,
  "spring-offensive": 64,
  gallipoli: 50,
  village: 50,
  sawmill: 8,
  railhead: 6,
  "flanders-sky": 2,
};
/** "50 a side. " for a battlefield's card, or nothing where a count means nothing. */
export function teamSizeLine(map: Pick<MapDefinition, "id">) {
  const size = battlefieldTeamSize[map.id];
  if (mapTraits(map).practice || mapTraits(map).missionOnly || !size) return "";
  if (map.id === "fort-vaux") return `Indoor ${size}v${size}. `;
  if (map.id === "zeppelin") return `Airship ${size}v${size}. `;
  if (map.id === "railhead") return `Close quarters ${size}v${size}. `;
  return `${size} a side. `;
}
export function battlefieldCard(map: MapDefinition, href?: string) {
  const info = battlefieldInfo[map.id];
  const roster = map.id === "fort-vaux" || map.id === "zeppelin" || map.id === "railhead" ? teamSizeLine(map) : "";
  // Maps that field tanks say so on their card, over the preview image.
  const tanks = mapTraits(map).tanks ? `<em class="tank-badge">TANKS</em>` : "";
  const content = `${tanks}<img src="${publicAsset(`previews/${map.id}.jpg`)}" alt="${map.name} battlefield" width="320" height="180" loading="lazy"><strong>${map.name}</strong><small>${info.setting} · ${info.factions}</small><p>${roster}${info.description}</p>`;
  return href
    ? `<a data-battlefield="${map.id}" href="${href}">${content}</a>`
    : `<span data-battlefield="${map.id}" aria-current="page">${content}</span>`;
}
