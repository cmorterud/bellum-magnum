// What the page does with what it hears of the horde (src/horde/plan.ts).
import type { HordeEvent } from "../horde/plan";
import { hordeReport } from "../horde/hud";
import { hordeTicks } from "../horde/plan";
import { enterRun } from "../horde/record";
import type { Game } from "../simulation";
import type { BattleAudio } from "../battle-audio";
import { playStandToRattle, playWhistle } from "../charge-audio";
import { playHit } from "../hit-sound";
import { HordeFeet } from "../horde/sound";
import { countHordeTime, hordeBoardHTML } from "./horde-board";
import { hitMark } from "./page-shell";
import { audio, game, renderer } from "./battle-state";

export function hordeHeard(e: HordeEvent) {
  renderer?.hordeView?.heard(e);
  // His own hits are marked as on any enemy.
  if ((e.phase === "hit" || e.phase === "fell") && e.actor === game.localPlayerId) {
    const grade = e.phase === "fell" ? "kill" : e.head ? "head" : "hit";
    hitMark.show(grade, 1);
    if (audio && (e.phase === "hit" || e.by === "shot")) playHit(audio, grade, 1);
  }
  if (!audio) return;
  if (e.phase === "rush") playStandToRattle(audio, null);
  // The whistle sends everybody back to the next line.
  if (e.phase === "fallBack") for (const wait of [0, 900]) window.setTimeout(() => audio && playWhistle(audio, null, 0.14), wait);
}

let feet: { of: BattleAudio; sound: HordeFeet } | undefined;
/** A few times a second: how near they are, for the ear. */
export function hearHorde() {
  if (game.horde) countHordeTime();
  if (!audio?.live || !game.horde || game.tick % 4) return;
  if (feet?.of !== audio) feet = { of: audio, sound: new HordeFeet(audio.context, audio.bus, audio.noise) };
  const mix = audio;
  feet.sound.step(game.phase === "playing" ? renderer?.hordeView?.places() : undefined, game.localPlayer, (call) => mix.men.say(call));
}

// A page that shows the end again keeps what it said the first time.
let run: { of: Game; report: string } | undefined;
/** On the results: how long he held out, against his longest. */
export function hordeRunReport() {
  if (!game.horde) return "";
  if (run?.of !== game) run = { of: game, report: hordeReport(game, enterRun(hordeTicks(game.horde, game.tick))) };
  return run.report + hordeBoardHTML();
}
