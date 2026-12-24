// The briefing text on each battlefield's start card: its story from
// src/maps/<id>/scene.ts, and the rules worked out here. How many flags
// there are and what wins come from the map itself: written by hand, half of
// them had gone stale as the maps grew.
import type { ControlAction } from "./controls";
import { ctfRules } from "./ctf";
import { ctfBrief } from "./ctf-hud";
import { dominationScoreLimit } from "./domination";
import { holdBrief } from "./hold-hud";
import type { MapDefinition } from "./map";
import { mapScenes } from "./maps/scenes";
import { offensiveBrief } from "./offensive-hud";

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

/** The orders in three lines: how to win, what to do first, how you lose. */
export function orderLines(map: MapDefinition, ctf: boolean): string {
  const first = map.sectors[0]?.id,
    last = map.sectors.at(-1)?.id;
  const lines = ctf
    ? ctfBrief({ map })
    : map.hold
      ? holdBrief({ map })
      : map.offensive
        ? offensiveBrief(map)
        : map.scoring === "eliminations"
          ? [
              "<b>Win</b> Get more kills than the enemy.",
              "<b>First</b> Stand on the step to shoot over the trench wall. Step down to hide.",
              "<b>Lose</b> The enemy gets more kills.",
            ]
          : [
              map.scoring === "domination"
                ? `<b>Win</b> Get to ${dominationScoreLimit(map.sectors.length)} points first. Every flag your side holds scores points.`
                : `<b>Win</b> Hold flags ${first} to ${last}. They score points.`,
              "<b>First</b> Stand on a flag to take it. It goes faster with friends.",
              "<b>Lose</b> The enemy gets there first, or has more points after eight minutes.",
            ];
  return `<ul class="order-lines">${lines.map((line) => `<li>${line}</li>`).join("")}</ul>`;
}

/** Artillery, the map and being hurt, in as few words as they take. */
export function survivalLine(map: MapDefinition, key: (action: ControlAction) => string): string {
  const guns =
    map.artillery === false
      ? `Press ${key("tactical")} for the map.`
      : `Artillery: press ${key("glasses")}, put the circle on the enemy and click. The first shell lands in 3 seconds. You can call it once a minute.${map.navalGunfire ? " Dark squares on the map can't be hit." : ""}`;
  const down = map.mission
    ? ""
    : ` Down? Crawl to a friend, or hold ${key("interact")} to give up. Hold ${key("interact")} next to a downed friend to help them.`;
  return guns + down;
}
