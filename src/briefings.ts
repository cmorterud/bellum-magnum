// The briefing text on each battlefield's start card. Content, so it names
// battlefields; shared code asks for mapBriefing(map, teamSize).
import { ctfRules } from "./ctf";
import type { MapDefinition } from "./map";

export function mapBriefing(map: MapDefinition, teamSize: number): string {
  return (
    map.id === "verdun"
      ? `Verdun, 23 June 1916. Under a phosgene barrage, Imperial Germany pushes west through the shattered woods from Fort Douaumont toward Fort Souville. ${map.offensive ? `Germany storms the French forward positions (the Thiaumont work and the Quatre Cheminées shelter), then the Fleury battle zone (the village, the Poudrière and Chapitre Wood), then the Souville rear (the Sainte-Fine crossroads and the fort's glacis). ${teamSize} soldiers per team · attack and defend in three phases · Germany attacks against the clock.` : `Seven flags through the whole wood, from the glacis of Fort Souville in the French rear, through Fleury, Chapitre Wood and the Thiaumont work, to Caillette Wood in the German rear. ${teamSize} soldiers per team · seven-flag domination · first to 300 or eight minutes.`}`
      : map.id === "spring-offensive"
      ? `21 March 1918. Imperial Germany comes out of the morning fog against Britain's defence in depth. ${map.offensive ? `Germany storms the forward zone's redoubts (the chalk quarry, the Hill Redoubt and the sunken lane), then the battle zone (the brickworks, the ruined village and the windmill crossroads), then the rear zone behind the switch line (the keep, brigade HQ and the railhead). ${teamSize} soldiers per team · attack and defend in three phases · Germany attacks against the clock.` : `Nine flags across the whole depth of the field: Britain's rear zone (the keep, brigade HQ and the railhead), the battle zone (the brickworks, the ruined village and the windmill crossroads) and the forward redoubts in front of the German jump-off trench (the chalk quarry, the Hill Redoubt and the sunken lane). ${teamSize} soldiers per team · nine-flag domination · first to 300 or eight minutes.`}`
      : map.id === "gallipoli"
      ? `Anzac, August 1915. Australian and New Zealand troops come up from the beach through the scrub gullies; the Ottoman army holds the ridge above them and the summit behind it. Take Table Top and Owen's Gully, storm the trenches at the Nek and Lone Pine, then climb to Scrubby Knoll and Chunuk Bair. Cliffs too steep to climb funnel the attack into the gullies and spurs. No gas and no tanks on this front. ${teamSize} soldiers per team · ${map.offensive ? "attack and defend in three phases · ANZAC attacks against the clock" : "six-flag domination · first to 300 or eight minutes"}.`
      : map.id === "sawmill"
      ? `The Vosges, 1915. French chasseurs and German mountain troops hold a blockhouse at each end of a narrow valley. Take the enemy's flag from their blockhouse and bring it home to your own; the bridge in the middle is the quick way across. ${teamSize} soldiers per team · first to ${map.ctfCaptureLimit ?? ctfRules.captureLimit} captures or eight minutes · no artillery.`
      : map.id === "headland"
      ? `France pushes out along the headland from the mainland road; Imperial Germany holds the lighthouse on the tip. Take the park, the fountain square and the walled green. Low garden walls and street cover break up the approaches; shellfire clears a path through them. ${teamSize} soldiers per team · three-flag domination · first to 300 or eight minutes.`
      : map.sky
      ? `French boarders hold the stern of a German airship adrift above the clouds; its crew holds the bow. Fight along the keel, the gallery through the gas cells and the walk along the top for both engine stations and the bomb bay. ${teamSize}v${teamSize} · three-flag domination · no artillery.`
      : map.fort
      ? `France and Imperial Germany fight for the flooded cistern under Fort Vaux. The service passage and Sunken Yard connect the barracks and east casemate. ${teamSize}v${teamSize} · three-flag domination · no artillery.`
      : map.id === "village"
      ? `Nimy, Mons, Sunday 23 August 1914. The British Expeditionary Force holds the loop of the Mons-Condé canal against the German First Army. ${map.offensive ? `Germany storms the canal crossings (the railway bridge, the swing bridge and the lock), then Nimy (the pottery works, the church and the town square), then the Mons rear (the station and the slag heap). ${teamSize} soldiers per team · attack and defend in three phases · Germany attacks against the clock.` : `Seven flags through the whole town, from the slag heap and Mons station in the British rear, through the brewery, the church and the pottery works, to the railway and swing bridges on the German bank. ${teamSize} soldiers per team · seven-flag domination · first to 300 or eight minutes.`}`
      : map.id === "night-raid"
      ? `Ypres after dark. You can see about fifteen meters; beyond that, only what a lamp, a flare or a shell burst shows. Capture flags A–D and hold them to score. ${teamSize} soldiers per team · domination · first to 300 or eight minutes.`
      : map.id === "trenches"
      ? `Frezenberg, east of Ypres, 16 August 1917. British battalions go over the top across the flooded Hanebeek toward the German pillboxes at Beck House and Borry Farm. Capture flags A–D in the front trenches and hold them to score. Use smoke and advancing squads to take enemy flags. Step down when pinned. ${teamSize} soldiers per team · domination · first to 300 or eight minutes.`
      : "Capture. Hold. Prevail. Lead Blue Team through an eight-minute fight for three industrial sectors."
  );
}
