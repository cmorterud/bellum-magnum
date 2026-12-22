// The briefing text on each battlefield's start card. Content, so it names
// battlefields; shared code asks for mapBriefing(map, teamSize). How many flags
// there are and what wins come from the map itself: written by hand, half of
// them had gone stale as the maps grew.
import { ctfRules } from "./ctf";
import { dominationScoreLimit } from "./domination";
import type { MapDefinition } from "./map";

const words = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const word = (n: number) => words[n] ?? String(n);
const Word = (n: number) => word(n)[0].toUpperCase() + word(n).slice(1);

type Place = { story: string; attacker?: string; attack?: string; hold?: string };
const places: Record<string, (flags: string) => Place> = {
  verdun: (flags) => ({
    story:
      "Verdun, 23 June 1916. Under a phosgene barrage, Imperial Germany pushes west through the shattered woods from Fort Douaumont toward Fort Souville.",
    attacker: "Germany",
    attack:
      "Germany storms the French forward positions (the Thiaumont work and the Quatre Cheminées shelter), then the Fleury battle zone (the village, the Poudrière and Chapitre Wood), then the Souville rear (the Sainte-Fine crossroads and the fort's glacis).",
    hold: `${flags} flags through the whole wood, from the glacis of Fort Souville in the French rear, through Fleury, Chapitre Wood and the Thiaumont work, to Caillette Wood in the German rear.`,
  }),
  "spring-offensive": (flags) => ({
    story: "21 March 1918. Imperial Germany comes out of the morning fog against Britain's defence in depth.",
    attacker: "Germany",
    attack:
      "Germany storms the forward zone's redoubts (the chalk quarry, the Hill Redoubt and the sunken lane), then the battle zone (the brickworks, the ruined village and the windmill crossroads), then the rear zone behind the switch line (the keep, brigade HQ and the railhead).",
    hold: `${flags} flags across the whole depth of the field: Britain's rear zone (the keep, brigade HQ and the railhead), the battle zone (the brickworks, the ruined village and the windmill crossroads) and the forward redoubts in front of the German jump-off trench (the chalk quarry, the Hill Redoubt and the sunken lane).`,
  }),
  gallipoli: () => ({
    story:
      "Anzac, August 1915. Australian and New Zealand troops come up from the beach through the scrub gullies; the Ottoman army holds the ridge above them and the summit behind it. Take Table Top and Owen's Gully, then Quinn's Post and Lone Pine, storm the Nek and Baby 700, then climb to Scrubby Knoll and Chunuk Bair. Cliffs too steep to climb funnel the attack into the gullies and spurs. No gas and no tanks on this front.",
    attacker: "ANZAC",
  }),
  sawmill: () => ({
    story:
      "The Vosges, 1915. French chasseurs and German mountain troops hold a blockhouse at each end of a narrow valley. Take the enemy's flag from their blockhouse and bring it home to your own. The road over the bridge is the quick way across; the sunken lane under each ridge is the hidden one.",
  }),
  railhead: () => ({
    story:
      "Bapaume, March 1918. Britain and Imperial Germany fight over a walled railway goods yard, 44 meters across. Hold the shell dump, the gates at either end and your own siding. You come back at whichever corner of your end is furthest from the enemy.",
  }),
  "flanders-sky": () => ({
    story:
      "First light over the Lys, April 1918. The German armies are pushing for the Channel ports, and their balloons see every road behind our lines. One Bristol Fighter goes over to put that right.",
  }),
  zeppelin: () => ({
    story:
      "French boarders hold the stern of a German airship adrift above the clouds; its crew holds the bow. Fight along the keel, the gallery through the gas cells and the walk along the top for both engine stations, the gun platforms and the bomb bay.",
  }),
  "fort-vaux": () => ({
    story:
      "France and Imperial Germany fight for the flooded cistern under Fort Vaux. The cistern opens north to the service gallery and south to the breached court, and both lead round to the barracks and the east casemate.",
  }),
  village: (flags) => ({
    story:
      "Nimy, Mons, Sunday 23 August 1914. The British Expeditionary Force holds the loop of the Mons-Condé canal against the German First Army.",
    attacker: "Germany",
    attack:
      "Germany storms the canal crossings (the railway bridge, the swing bridge and the lock), then Nimy (the pottery works, the church and the town square), then the Mons rear (the station and the slag heap).",
    hold: `${flags} flags through the whole town, from the slag heap and Mons station in the British rear, through the brewery, the church and the pottery works, to the railway and swing bridges on the German bank.`,
  }),
  "night-raid": () => ({
    story:
      "Ypres after dark. You can see about fifteen meters; beyond that, only what a lamp, a flare or a shell burst shows. Capture the flags and hold them to score.",
  }),
  trenches: (flags) => ({
    story:
      "Frezenberg, east of Ypres, 16 August 1917. British battalions go over the top across the flooded Hanebeek toward the German pillboxes at Beck House and Borry Farm. Use smoke and advancing squads. Step down when pinned.",
    attacker: "Britain",
    attack:
      "Britain storms the German front trench (Potsdam and Vampir), then the pillboxes at Beck House and Borry Farm, then the Frezenberg ridge.",
    hold: `${flags} flags, from the British reserve line at Wieltje to the Frezenberg ridge.`,
  }),
};

export function mapBriefing(map: MapDefinition, teamSize: number): string {
  const flags = map.sectors.length,
    place = places[map.id]?.(Word(flags)),
    size = map.hold
      ? "You, your squad and bots to make ten"
      : map.sky || map.fort
        ? `${teamSize}v${teamSize}`
        : `${teamSize} soldiers per team`;
  const rules =
    map.scoring === "ctf"
      ? `first to ${map.ctfCaptureLimit ?? ctfRules.captureLimit} captures or eight minutes`
      : map.hold
        ? `hold ${word(map.offensive!.phases.length)} lines against ${word(map.hold.waves)} waves`
        : map.offensive
          ? `attack and defend in ${word(map.offensive.phases.length)} phases · ${place?.attacker ?? "one side"} attacks against the clock`
          : `${word(flags)}-flag domination · first to ${dominationScoreLimit(flags)} or eight minutes`;
  return [
    place?.story,
    map.hold ? undefined : map.offensive ? place?.attack : map.scoring === "ctf" ? undefined : place?.hold,
    `${size} · ${rules}${map.artillery === false ? " · no artillery" : ""}.`,
  ]
    .filter(Boolean)
    .join(" ");
}
