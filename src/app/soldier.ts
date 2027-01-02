// The player's soldier across battles: name, side, rank and the service record.
import { closingNow } from "../battle-close";
import { resultWord } from "../battle-reason";
import { readVeterans, survivors } from "../section-veterans";
import { saveStore, saveKeys } from "../save-store";
import { sectionReturn } from "./section-view";
import {
  loadRecord,
  nameIsStored,
  saveRecord,
  settleOpenBattle,
  rankFor,
  insigniaFor,
  noInsignia,
  clearOpenBattle,
  type BattleResult,
  enterBattle,
  saveOpenBattle,
  type MissionWin,
} from "../career";
import { type SoldierIdentity, soldierIdentity, operationOrderHead, soldierTitle } from "../soldier-record";
import { isNameSeed, playerNameLine } from "../soldier-name";
import { hordeSide } from "../horde/plan";
import { holdSide, wavesBeaten } from "../hold-line";
import { clearKits, issueKit } from "../personal-kit";
import { lookOf, ribbonsOf, wornOf } from "../player-look";
import { wornKit, toggleKit } from "../kit-unlocks";
import { entryReport } from "../career-ui";
import { factionFor } from "../loadouts";
import { namePickerHTML } from "../name-picker";
import { viewInsignia } from "../career-insignia";
import type { Game } from "../simulation";
import { holdReport } from "../hold-hud";
import { enterHoldRun } from "../hold-best";
import { scoreboardTable, personalPoints } from "../scoreboard";
import { battleEnding, type BattleEnding } from "../battle-endings";
import { browserStorage, renderReview, params, coopMode, demo, battleMode } from "./params";
import { training, trainingPack, map, editorPatches, chosenMap } from "./page-map";
import { game, preferredFirstPerson, started } from "./battle-state";

// The men of his section who lived through his last battle (src/section-veterans.ts).
export let veterans = readVeterans(saveStore.json(saveKeys.section)) ?? [];
/** At the end of a battle: who goes on to the next, kept and shown. */
export function keepSection() {
  const men = trainingPack ? undefined : survivors(game, game.localPlayerId);
  if (!men) return "";
  veterans = men;
  saveStore.setJson(saveKeys.section, men);
  return sectionReturn(men);
}
// The service record across battles (src/career.ts), in this browser only.
export let career = loadRecord(browserStorage);
export const setCareer = (value: typeof career) => (career = value);
// A new soldier (or one enlisted before names) gets his drawn name kept now,
// so the next page load shows the same man.
if (!nameIsStored(browserStorage)) saveRecord(career, browserStorage);
// The safety copy came back after this page had read an emptied storage (src/safe-copy.ts).
addEventListener("progress-back", () => (career = loadRecord(browserStorage)));
{
  // A battle left unfinished last time goes on the record now.
  const settled = settleOpenBattle(career, browserStorage);
  if (settled !== career) {
    career = settled;
    saveRecord(career, browserStorage);
  }
}
// The player's soldiers on paper (src/soldier-record.ts): a fresh draw each
// page load, the same one for every screenshot of a render review.
export const recordSeed = renderReview || params.has("record") ? Number(params.get("record")) || 1 : Math.floor(Math.random() * 1e6);
export let matchSerial = 0,
  lives: SoldierIdentity[] = [];
export const setMatchSerial = (value: typeof matchSerial) => (matchSerial = value);
export const setLives = (value: typeof lives) => (lives = value);
// The player's own name (src/soldier-name.ts), kept in the service record.
// Render reviews draw a fresh man per life as before unless ?name=<seed>.
const reviewName = params.has("name") ? Number(params.get("name")) : undefined;
export const ownName = () => (isNameSeed(reviewName) ? reviewName : renderReview || params.has("record") ? undefined : career.name);
export const firstSoldier = () => soldierIdentity(map, playerSide(), recordSeed + matchSerial, 0, careerRank(), ownName());
// Battles that go on the record: single-player battles a person fights, not
// training, co-op, demos or captures.
export const careerCounts = !training && !coopMode && !demo && !params.has("playtest") && !editorPatches;
// Co-op battles go on the service record too, but never advance The War.
export const serviceCounts = careerCounts || (coopMode && !trainingPack && !demo && !params.has("playtest"));
export const careerRank = () => (careerCounts ? rankFor(career.merit) : undefined);
// The side the player fights for, picked on the briefing and remembered per
// battlefield. Blue (the map's first army) is the default; training and
// demos keep it. In co-op the room's first player picks it for
// both seats, and the invite link (?side=) brings the teammate to it.
export const sideStorageKey = saveKeys.side;
export const sideChoosable = () => !trainingPack && !map.mission && !map.horde && (coopMode || !demo);
export let chosenSide: "blue" | "red" = (() => {
  if (coopMode && params.has("side")) return params.get("side") === "red" ? "red" : "blue";
  try {
    return (JSON.parse(saveStore.getItem(sideStorageKey) ?? "{}") as Record<string, string>)[map.id] === "red" ? "red" : "blue";
  } catch {
    return "blue";
  }
})();
export const setChosenSide = (value: typeof chosenSide) => (chosenSide = value);
export const playerSide = (): "blue" | "red" =>
  map.mission?.team ?? (map.horde ? hordeSide : undefined) ?? holdSide(map) ?? (sideChoosable() ? chosenSide : "blue");
// A split squad (CoopSetup.versus): Players 2 and 4 fight the other side.
// The invite link carries it (?versus=1) like the side.
export let pageVersus = battleMode || (coopMode && params.get("versus") === "1");
export const setPageVersus = (value: typeof pageVersus) => (pageVersus = value);
export let woundedThisMatch = false;
export const setWoundedThisMatch = (value: typeof woundedThisMatch) => (woundedThisMatch = value);
// Team work this battle, for the service record's merit.
export let teamworkThisMatch = { revives: 0, dressings: 0 };
export const setTeamworkThisMatch = (value: typeof teamworkThisMatch) => (teamworkThisMatch = value);
// The player's own rank and earned kit on his model and cuff (src/personal-kit.ts).
// Training and demos wear the plain kit.
let dressedPlayer = -1;
export function wearEarnedKit(playerId = coopMode ? -1 : 0) {
  // The room says what everyone online wears, this player too (src/app/coop-session.ts).
  if (coopMode) return;
  clearKits();
  dressedPlayer = playerId;
  const look = ownLook();
  if (look) issueKit(playerId, { rank: look.rank, worn: wornOf(look), ribbons: ribbonsOf(look) });
}
/** How this player looks to the others online (src/player-look.ts); nothing where the service record doesn't count. */
export const ownLook = () => (serviceCounts && !training ? lookOf({ ...career, name: ownName() ?? career.name }) : undefined);
wearEarnedKit();
// Earned kit taken off or put back on from the service record card.
document.addEventListener("click", (e) => {
  const button = (e.target as Element | null)?.closest?.<HTMLButtonElement>("button[data-kit]");
  if (!button) return;
  career = toggleKit(career, button.dataset.kit!);
  saveRecord(career, browserStorage);
  wearEarnedKit(dressedPlayer);
  const on = wornKit(career).includes(button.dataset.kit!);
  button.classList.toggle("worn", on);
  button.setAttribute("aria-pressed", String(on));
});
// The player's name chosen on the briefing (src/name-picker.ts): five
// generated names at a time, never typed.
document.addEventListener("click", (e) => {
  const target = e.target as Element | null,
    picker = document.getElementById("name-picker");
  if (!picker) return;
  const faction = factionFor(map, playerSide());
  const change = target?.closest?.<HTMLButtonElement>("button[data-name-change]");
  if (change) {
    const opening = picker.hidden;
    picker.hidden = !opening;
    change.setAttribute("aria-expanded", String(opening));
    if (opening) picker.innerHTML = namePickerHTML(career.name, faction);
    return;
  }
  if (target?.closest?.("button[data-name-more]")) {
    picker.innerHTML = namePickerHTML(career.name, faction);
    picker.querySelector<HTMLButtonElement>("button[data-name-more]")?.focus();
    return;
  }
  const choice = target?.closest?.<HTMLButtonElement>("button[data-name-seed]");
  if (!choice) return;
  const seed = Number(choice.dataset.nameSeed);
  if (!isNameSeed(seed)) return;
  career = { ...career, name: seed };
  saveRecord(career, browserStorage);
  picker.querySelectorAll<HTMLButtonElement>("button[data-name-seed]").forEach((b) => {
    const on = b === choice;
    b.classList.toggle("chosen", on);
    b.setAttribute("aria-pressed", String(on));
  });
  refreshSoldierName();
});
// The name as the chosen side's army writes it, wherever the briefing shows it.
export function refreshSoldierName() {
  const order = document.querySelector(".op-order");
  if (order) order.outerHTML = operationOrderHead(firstSoldier(), map, recordSeed);
  const title = document.querySelector("[data-soldier-name]");
  if (title) title.textContent = soldierTitle(firstSoldier());
  const recordName = document.querySelector("[data-record-name]");
  if (recordName) recordName.textContent = playerNameLine(ownName() ?? recordSeed, factionFor(map, "blue"));
  const picker = document.getElementById("name-picker");
  if (picker && !picker.hidden)
    picker.querySelectorAll<HTMLButtonElement>("button[data-name-seed]").forEach((b) => {
      b.textContent = playerNameLine(Number(b.dataset.nameSeed), factionFor(map, playerSide()));
    });
}
// Training wears only the badge it awards, so a gold run shows on the next.
Object.assign(
  viewInsignia,
  careerCounts ? insigniaFor(career) : training ? { ...noInsignia, crossedRifles: insigniaFor(career).crossedRifles } : noInsignia,
);
// Hold the Line: how many waves were beaten, and whether that is a new best here.
// A page that shows the end again (a rejoin) keeps what it said the first time.
let holdRun: { of: Game; report: string } | undefined;
export function holdRunReport() {
  if (!game.hold) return "";
  if (holdRun?.of !== game) {
    const beaten = wavesBeaten(game.hold, game.winner === game.offensive?.defender);
    holdRun = { of: game, report: holdReport(game, enterHoldRun(chosenMap.id, beaten)) };
  }
  return holdRun.report;
}
export function table() {
  return scoreboardTable(game);
}
// Writes the finished battle into the service record and shows what it added.
// The battle's closing passage (src/battle-endings.ts), over the service record.
export function endingPassage(ending: BattleEnding) {
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
  return `<section class="battle-ending" aria-label="How the day ended"><small>${esc(ending.honour.toUpperCase())}</small><strong>${esc(ending.title)}</strong><p>${esc(ending.text)}</p></section>`;
}
let entered: Game | undefined;
/** A battle left while it plays out is won or lost already, and goes on the record as that. */
export function finishEntry() {
  if (started && closingNow(game) && entered !== game) serviceEntry(resultWord(game), battleEnding(map, game.winner)?.honour);
}
export function serviceEntry(result: "Victory" | "Defeat" | "Draw", honour?: string, mission?: MissionWin) {
  if (!serviceCounts) return "";
  entered = game;
  clearOpenBattle(browserStorage);
  const p = game.localPlayer,
    points = personalPoints(game, p);
  const side = game.players.filter((q) => q.team === p.team && q.id !== p.id);
  const outcome = result.toLowerCase() as BattleResult;
  const entry = enterBattle(career, {
    map: chosenMap.id,
    result: outcome,
    kills: p.kills,
    assists: p.assists ?? 0,
    captures: p.captures,
    deaths: p.deaths,
    points,
    topOfSide: side.every((q) => personalPoints(game, q) < points),
    wounded: woundedThisMatch,
    ...teamworkThisMatch,
    mission,
  });
  career = entry.record;
  saveRecord(career, browserStorage);
  // Fetched late: the copy can wait (src/safe-copy.ts).
  void import("../safe-copy").then(({ keepCopy }) => keepCopy()).catch(() => {});
  Object.assign(viewInsignia, insigniaFor(career));
  wearEarnedKit(game.localPlayerId);
  return entryReport(entry, factionFor(map, p.team), preferredFirstPerson, honour);
}
// Keeps the battle being fought beside the record, so leaving it early still
// counts (src/career.ts settleOpenBattle writes it in on the next visit).
export let battleStartTick = 0,
  openBattleNoted = -Infinity;
export const setBattleStartTick = (value: typeof battleStartTick) => (battleStartTick = value);
export const setOpenBattleNoted = (value: typeof openBattleNoted) => (openBattleNoted = value);
export function noteOpenBattle(now: number, force = false) {
  if (!serviceCounts || !started || game.phase !== "playing") return;
  if (!force && now - openBattleNoted < 5000) return;
  openBattleNoted = now;
  const p = game.localPlayer;
  saveOpenBattle(
    {
      map: map.id,
      kills: p.kills,
      assists: p.assists ?? 0,
      captures: p.captures,
      deaths: p.deaths,
      points: personalPoints(game, p),
      wounded: woundedThisMatch,
      seconds: Math.max(0, game.tick - battleStartTick) / 30,
      ...teamworkThisMatch,
    },
    browserStorage,
  );
}
addEventListener("pagehide", () => {
  try {
    noteOpenBattle(performance.now(), true);
    finishEntry();
  } catch {
    /* best effort */
  }
});
