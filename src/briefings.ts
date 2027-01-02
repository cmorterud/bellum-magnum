// The briefing text on each battlefield's start card: its story from
// src/maps/<id>/scene.ts, then the rules in one line. How many flags
// there are and what wins come from the map itself: written by hand, half of
// them had gone stale as the maps grew.
import type { ControlAction } from "./controls";
import { ctfRules } from "./ctf";
import { ctfBrief } from "./ctf-hud";
import { dominationScoreLimit } from "./domination";
import { holdBrief } from "./hold-hud";
import type { MapDefinition } from "./map";
import { mapScenes } from "./maps/scenes";
import { ordersBrief, ordersRule } from "./orders-hud";
import { ordersToWin } from "./orders";
import { offensiveBrief } from "./offensive-hud";

const words = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const word = (n: number) => words[n] ?? String(n);
const Cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const Word = (n: number) => Cap(word(n));

export function mapBriefing(map: MapDefinition, teamSize: number): string {
  const flags = map.sectors.length,
    place = mapScenes[map.id]?.briefing?.(),
    parts = map.offensive?.phases.length ?? 0;
  const rules =
    map.scoring === "ctf"
      ? `First to ${map.ctfCaptureLimit ?? ctfRules.captureLimit} captures wins.`
      : map.horde
        ? "Hold each line as long as you can, then fall back to the next."
        : map.hold
          ? `Hold ${word(parts)} lines against ${word(map.hold.waves)} waves.`
          : map.offensive
            ? `${place?.attacker ?? "One side"} attacks ${map.offensive.lanes ? `down ${word(map.offensive.lanes.length)} lanes` : `in ${word(parts)} parts`}.`
            : map.orders
              ? `${Cap(ordersRule(map))}. First to win ${word(ordersToWin(map))} wins.`
              : `${Word(flags)} flags. First to ${dominationScoreLimit(flags)} points wins.`;
  const size = map.horde
    ? "You and twenty more."
    : map.hold
      ? "Ten of you, bots included."
      : map.sky || map.fort
        ? `${teamSize}v${teamSize}.`
        : `${teamSize} soldiers a side.`;
  return [place?.story, rules, size, map.artillery === false ? "No artillery." : undefined].filter(Boolean).join(" ");
}

const hordeBrief = [
  "<b>Score</b> The longer you live, the better. Nobody has ever won.",
  "<b>First</b> Stand on the step and shoot them as they cross the open ground. Stay in the trench.",
  "<b>Lose</b> When the line falls, run back to the next one. It ends when you die and nobody can pick you up.",
];

/** The orders in three lines: how to win, what to do first, how you lose. */
export function orderLines(map: MapDefinition, ctf: boolean): string {
  const first = map.sectors[0]?.id,
    last = map.sectors.at(-1)?.id;
  const lines = ctf
    ? ctfBrief({ map })
    : map.horde
      ? hordeBrief
      : map.hold
        ? holdBrief({ map })
        : map.offensive
          ? offensiveBrief(map)
          : map.orders
            ? ordersBrief(map)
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
                  "<b>Lose</b> The enemy gets there first, or has more points after nine minutes.",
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
