// The briefing text on each battlefield's start card: its story from
// src/maps/<id>/scene.ts, and the rules worked out here. How many flags
// there are and what wins come from the map itself: written by hand, half of
// them had gone stale as the maps grew.
import { ctfRules } from "./ctf";
import { dominationScoreLimit } from "./domination";
import type { MapDefinition } from "./map";
import { mapScenes } from "./maps/scenes";

const words = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const word = (n: number) => words[n] ?? String(n);
const Word = (n: number) => word(n)[0].toUpperCase() + word(n).slice(1);

export function mapBriefing(map: MapDefinition, teamSize: number): string {
  const flags = map.sectors.length,
    place = mapScenes[map.id]?.briefing?.(Word(flags)),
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
          ? `attack and defend ${map.offensive.lanes ? `down ${word(map.offensive.lanes.length)} lanes` : `in ${word(map.offensive.phases.length)} phases`} · ${place?.attacker ?? "one side"} attacks against the clock`
          : `${word(flags)}-flag domination · first to ${dominationScoreLimit(flags)} or eight minutes`;
  return [
    place?.story,
    map.hold ? undefined : map.offensive ? place?.attack : map.scoring === "ctf" ? undefined : place?.hold,
    `${size} · ${rules}${map.artillery === false ? " · no artillery" : ""}.`,
  ]
    .filter(Boolean)
    .join(" ");
}
