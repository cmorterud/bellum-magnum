// The results of a battle played alone: who won and why, the honours, the
// soldier's record, and one next battle to fight (src/next-battle.ts), with
// every other map folded away under it. A battle online opens
// its own (showCoopDebrief in coop-page.ts).
import { countEvent, eventName } from "../analytics";
import { battleEnding } from "../battle-endings";
import { battlefieldInfo } from "../battlefield-info";
import { holdHeadline } from "../hold-hud";
import { factionFor, factions } from "../loadouts";
import { nextBattle, type NextBattle } from "../next-battle";
import { offensiveEndReason, offensiveSummary } from "../offensive-hud";
import { ordersSummary } from "../orders-hud";
import { reinforcementEndReason } from "../reinforcement-hud";
import { roundHonours } from "../round-honours";
import { honoursHTML } from "../round-honours-ui";
import { saveKeys, saveStore } from "../save-store";
import type { Game } from "../simulation";
import { fieldById, fieldPreview, fields } from "../site/catalogue";
import { casualtyReturn } from "../soldier-record";
import { ownThenEnemy } from "../team-colors";
import { headquartersLink, start } from "./battle-flow";
import { game, roundLedger, setPaused } from "./battle-state";
import { battlefieldChoices, difficulty } from "./kit-choice";
import { fromTheBeginning, keepResume } from "./mission-resume";
import { missionReturn } from "./mission-view";
import { page } from "./page";
import { gameMode, map, teamName, training } from "./page-map";
import { setTallyAdded, tallyReporter } from "./reports";
import { career, endingPassage, holdRunReport, keepSection, lives, serviceEntry, table } from "./soldier";

export function showResults(winner: Game["winner"]) {
  setPaused(true);
  document.exitPointerLock();
  const ending = battleEnding(map, winner);
  const result = winner === "draw" ? "Draw" : winner === game.localPlayer.team ? "Victory" : "Defeat";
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
        otherMaps() +
        table(),
    );
    document.getElementById("mission-over")?.addEventListener("click", () => {
      fromTheBeginning();
      start();
    });
    return;
  }
  const next = offeredNext(winner === game.localPlayer.team);
  const reason = offensiveEndReason(game) || reinforcementEndReason(game, teamName);
  page.menu(
    game.hold ? holdHeadline(game) : result,
    game.orders
      ? ordersSummary(game)
      : game.offensive
        ? `${reason ? reason + ". " : ""}${offensiveSummary(game)}`
        : `${reason ? reason + ". " : ""}${ownThenEnemy(game)
            .map((team) => `${factions[factionFor(map, team)].name} ${game.scores[team]}`)
            .join(", ")}`,
    next && !next.again ? `Next: ${next.field.name}` : "Play again",
    next && !next.again ? () => goTo(next) : start,
    holdRunReport() +
      (ending ? endingPassage(ending) : "") +
      (training ? "" : honoursHTML(game, roundHonours(game, roundLedger))) +
      keepSection() +
      nextHTML(next) +
      serviceEntry(result, ending?.honour) +
      otherMaps() +
      (lives.length ? casualtyReturn(game, lives) : "") +
      table(),
  );
  document.getElementById("same-battle")?.addEventListener("click", () => start());
}

const otherMaps = () =>
  `<details class="training-settings other-maps"><summary>Pick another map</summary>${battlefieldChoices()}</details><p class="debrief-leave">${headquartersLink()}</p>`;

function offeredNext(won: boolean) {
  const field = fieldById(map.id);
  if (training || !field) return undefined;
  return nextBattle({ fields, field, won, difficulty, log: career.log });
}

function goTo(next: NextBattle) {
  if (next.difficulty !== difficulty) saveStore.set(saveKeys.difficulty, next.difficulty);
  const query = new URLSearchParams({ map: next.field.id, play: "1" });
  page.leaveFor(query, "Now loading");
}

/** After a win: the battle ahead, and the one just fought as the other choice. */
function nextHTML(next: NextBattle | undefined) {
  if (!next || next.again) return "";
  const harder = next.difficulty !== difficulty ? " You beat the easy bots, so this one is on Normal." : "";
  return `<section class="next-battle"><img src="${fieldPreview(next.field)}" alt="" width="320" height="180"><div><small>NEXT BATTLE</small><h2>${next.field.name}</h2><p>${battlefieldInfo[next.field.id].description}${harder}</p><button class="secondary" id="same-battle">Play again here</button></div></section>`;
}
