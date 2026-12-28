// The results of a battle played alone: who won and why, the honours, the
// soldier's record, and the way into the next battle. A battle online opens
// its own (showCoopDebrief in coop-page.ts).
import { battleReason, resultWord } from "../battle-reason";
import { countEvent, eventName } from "../analytics";
import { battleEnding } from "../battle-endings";
import { holdHeadline } from "../hold-hud";
import { factionFor, factions } from "../loadouts";
import { offensiveSummary } from "../offensive-hud";
import { ordersSummary } from "../orders-hud";
import { roundHonours } from "../round-honours";
import { honoursHTML } from "../round-honours-ui";
import type { Game } from "../simulation";
import { casualtyReturn } from "../soldier-record";
import { ownThenEnemy } from "../team-colors";
import { headquartersLink, start } from "./battle-flow";
import { game, roundLedger, setPaused } from "./battle-state";
import { battlefieldChoices } from "./kit-choice";
import { fromTheBeginning, keepResume } from "./mission-resume";
import { missionReturn } from "./mission-view";
import { page } from "./page";
import { gameMode, map, training } from "./page-map";
import { setTallyAdded, tallyReporter } from "./reports";
import { endingPassage, holdRunReport, keepSection, lives, serviceEntry, table } from "./soldier";

export function showResults(winner: Game["winner"]) {
  setPaused(true);
  document.exitPointerLock();
  const ending = battleEnding(map, winner);
  const result = resultWord(game);
  if (!training) countEvent(eventName("finish", map.id, gameMode, result));
  if (tallyReporter) {
    tallyReporter.flush(performance.now());
    setTallyAdded({ ...tallyReporter.battle });
  }
  if (game.mission) {
    const told = missionReturn(game);
    keepResume(game);
    page.menu(
      told.title,
      told.subtitle,
      told.from ? `Start again from ${told.from}` : "Play again",
      start,
      (told.from ? `<p><button class="secondary" id="mission-over">Start from the beginning</button></p>` : "") +
        told.html +
        serviceEntry(result, undefined, told.win) +
        battlefieldChoices() +
        `<p class="debrief-leave">${headquartersLink()}</p>` +
        table(),
    );
    document.getElementById("mission-over")?.addEventListener("click", () => {
      fromTheBeginning();
      start();
    });
    return;
  }
  const reason = battleReason(game);
  page.menu(
    game.hold ? holdHeadline(game) : result,
    game.orders
      ? `${reason}. ${ordersSummary(game)}`
      : game.offensive
        ? `${reason}. ${offensiveSummary(game)}`
        : `${reason}. ${ownThenEnemy(game)
            .map((team) => `${factions[factionFor(map, team)].name} ${game.scores[team]}`)
            .join(", ")}`,
    "Play again",
    start,
    holdRunReport() +
      (ending ? endingPassage(ending) : "") +
      (training ? "" : honoursHTML(game, roundHonours(game, roundLedger))) +
      keepSection() +
      serviceEntry(result, ending?.honour) +
      battlefieldChoices() +
      `<p class="debrief-leave">${headquartersLink()}</p>` +
      (lives.length ? casualtyReturn(game, lives) : "") +
      table(),
  );
}
