// The results of a battle played alone: who won and why, the honours, the
// soldier's record, and what to fight next (next-battle-view.ts), with every
// other map folded away under it. A battle online opens
// its own (showCoopDebrief in coop-page.ts).
import { battleReason, resultWord } from "../battle-reason";
import { countEvent, eventName } from "../analytics";
import { battleEnding } from "../battle-endings";
import { countDiscord, discordPanel } from "../discord";
import { holdHeadline } from "../hold-hud";
import { factionFor, factions } from "../loadouts";
import { offensiveSummary } from "../offensive-hud";
import { ordersSummary } from "../orders-hud";
import { phoneVisit } from "../phone-visit";
import { roundHonours } from "../round-honours";
import { honoursHTML } from "../round-honours-ui";
import type { Game } from "../simulation";
import { casualtyReturn } from "../soldier-record";
import { ownThenEnemy } from "../team-colors";
import { startAgain } from "./battle-again";
import { headquartersLink } from "./battle-flow";
import { game, roundLedger, setPaused } from "./battle-state";
import { bindClip, clipHTML } from "./clip-view";
import { bindHordeBoard } from "./horde-board";
import { hordeRunReport } from "./horde-events";
import { frontSlot, tellFront } from "./front-slot";
import { offerInvite } from "./invite-view";
import { battlefieldChoices } from "./kit-choice";
import { fromTheBeginning, keepResume } from "./mission-resume";
import { masteryReport } from "./mastery-view";
import { fittingReport } from "./fitting-view";
import { missionReturn } from "./mission-view";
import { offerNext } from "./next-battle-view";
import { page } from "./page";
import { gameMode, map, training } from "./page-map";
import { setTallyAdded, surveyEndpoint, tallyReporter } from "./reports";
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
  const invite = offerInvite(result),
    clip = clipHTML(true);
  if (game.mission) {
    const told = missionReturn(game);
    keepResume(game);
    const next = offerNext(!!told.win, result, told.from && `Start again from ${told.from}`);
    page.menu(
      told.title,
      told.subtitle,
      next.label,
      next.go,
      (told.from ? `<p><button class="secondary" id="mission-over">Start from the beginning</button></p>` : "") +
        frontSlot +
        told.html +
        next.html +
        clip +
        invite.html +
        discordPanel() +
        surveySlot +
        serviceEntry(result, undefined, told.win) +
        otherMaps() +
        table(),
    );
    next.bind();
    invite.bind();
    bindClip();
    countDiscord(document, "results");
    askSurvey(result);
    tellFront(!!told.win);
    document.getElementById("mission-over")?.addEventListener("click", () => {
      fromTheBeginning();
      startAgain();
    });
    return;
  }
  const next = offerNext(winner === game.localPlayer.team, result);
  const reason = battleReason(game);
  page.menu(
    game.horde ? "The dead have the field" : game.hold ? holdHeadline(game) : result,
    game.horde
      ? `${reason}.`
      : game.orders
        ? `${reason}. ${ordersSummary(game)}`
        : game.offensive
          ? `${reason}. ${offensiveSummary(game)}`
          : `${reason}. ${ownThenEnemy(game)
              .map((team) => `${factions[factionFor(map, team)].name} ${game.scores[team]}`)
              .join(", ")}`,
    next.label,
    next.go,
    frontSlot +
      hordeRunReport() +
      next.html +
      clip +
      invite.html +
      (training ? "" : discordPanel()) +
      surveySlot +
      holdRunReport() +
      (ending ? endingPassage(ending) : "") +
      (training ? "" : honoursHTML(game, roundHonours(game, roundLedger))) +
      keepSection() +
      serviceEntry(result, ending?.honour) +
      masteryReport() +
      fittingReport() +
      otherMaps() +
      (lives.length ? casualtyReturn(game, lives) : "") +
      table(),
  );
  next.bind();
  invite.bind();
  bindClip();
  bindHordeBoard();
  countDiscord(document, "results");
  askSurvey(result);
  tellFront(winner === game.localPlayer.team);
}

const surveySlot = `<div id="survey"></div>`;
/** The one question (src/survey.ts): not in training, nor on a phone, where the keyboard would cover it. */
function askSurvey(result: string) {
  const slot = document.getElementById("survey");
  if (!slot || !surveyEndpoint || training || phoneVisit.on) return;
  const battle = { map: map.id, mode: gameMode, result: result.toLowerCase() };
  import("./survey-view").then((view) => view.askSurvey(slot, surveyEndpoint!, battle)).catch(() => {});
}

const otherMaps = () =>
  `<details class="training-settings other-maps"><summary>Pick another map</summary>${battlefieldChoices()}</details><p class="debrief-leave">${headquartersLink()}</p>`;
