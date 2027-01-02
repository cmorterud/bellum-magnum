// The page's side of a co-op room: setup, muster, invites, reports and net profiles.
import { battleReason, resultWord } from "../battle-reason";
import { offensiveSummary } from "../offensive-hud";
import { CoopHud } from "../coop/hud";
import { NetProfileRecorder, downloadNetProfile } from "../coop/net-profile";
import {
  type CoopSetup,
  coopProtocol,
  battleSetup,
  type CoopMapId,
  coopSetup,
  type CoopMode,
  coopTeamSize,
  coopCampIds,
  coopMapIds,
} from "../coop/protocol";
import { blenderShown } from "../model-files";
import { coopState } from "./coop-state";
import { FrameProfile } from "../engine/render/frame-profile";
import { battlePerformance } from "../engine/battle-performance";
import { buildVersionLabel } from "../build-version";
import type { Difficulty } from "../sim-types";
import { fieldById } from "../site/catalogue";
import { raiseCover } from "../loading-cover";
import { coverCard } from "../site/card";
import { missionReturn } from "./mission-view";
import { playsAnyway } from "../device-gate";
import { ownThenEnemy } from "../team-colors";
import { factions, factionFor } from "../loadouts";
import { bindHordeBoard } from "./horde-board";
import { hordeRunReport } from "./horde-events";
import { hordeListed, keepTrial } from "../horde/offered";
import { mapTraits } from "../map-traits";
import { supportsOrders } from "../orders";
import { ordersSummary } from "../orders-hud";
import { holdHeadline, holdSummary } from "../hold-hud";
import { atCamp, musterHTML, type MusterMap, type MusterView } from "../coop/muster";
import { honoursHTML } from "../round-honours-ui";
import { casualtyReturn } from "../soldier-record";
import { isSquadRoom, newSquadRoom, squadLink } from "../coop/squads";
import { saveStore } from "../save-store";
import { countDiscord, discordPanel } from "../discord";
import { bindInvite } from "../friend-invite";
import { ctfOnly, supportsCtf } from "../ctf";
import { supportsMission, missionOf } from "../missions/scripts";
import { missionBriefs } from "../missions/brief";
import { supportsTanks } from "../tanks";
import { supportsRain } from "../weather";
import { publicAsset } from "../public-assets";
import { el, columns } from "./page-shell";
import { coopMode, drawingOff, perfAlwaysOn, battleMode, params, netProfileAuto, coopRoom, squadOpenKey, homeSquad, party } from "./params";
import { drill, map, pageCoopMode, trainingPack, headquarters, coopMapFor } from "./page-map";
import { activeQuality } from "./graphics-choice";
import { renderer, started, game, setPaused, onlineHonours } from "./battle-state";
import { playerSide, pageVersus, serviceEntry, holdRunReport, keepSection, lives, table } from "./soldier";
import { masteryReport } from "./mastery-view";
import { fittingReport } from "./fitting-view";
import { tanksOn, rainOn, difficulty, addLoadoutChoice, chosenLoadout } from "./kit-choice";
import { bindClip, clipHTML } from "./clip-view";
import { frontSlot, tellFront } from "./front-slot";
import { page } from "./page";
import { passBasic } from "./training-page";
import { shownName } from "../soldier-names";

export const coopHud = coopMode ? new CoopHud(el("hud"), columns) : undefined;
// The players this page reported in a public battle this visit.
export const coopReported = new Set<number>();
export let netProfile: NetProfileRecorder | undefined;
export let coopRoomSetup: CoopSetup | undefined,
  coopRoomTeamSize = 0;
export const setCoopRoomSetup = (value: typeof coopRoomSetup) => (coopRoomSetup = value);
export const setCoopRoomTeamSize = (value: typeof coopRoomTeamSize) => (coopRoomTeamSize = value);
export function startNetProfile() {
  if (!coopState.client || !renderer || netProfile?.recording) return;
  netProfile ??= new NetProfileRecorder(new FrameProfile(renderer.app, () => (started ? game.tick : 0)));
  battlePerformance.enabled = true;
  battlePerformance.reset();
  netProfile.start();
  coopState.client.probe = netProfile;
  coopHud?.recording(0);
}
export function saveNetProfile(reason: string) {
  if (!netProfile?.recording) return;
  netProfile.mark(reason);
  if (coopState.client) coopState.client.probe = undefined;
  const seat = coopState.client?.seat ?? (started ? game.localPlayerId : 0);
  const file = netProfile.finish(
    {
      build: buildVersionLabel(),
      protocol: coopProtocol,
      seat: seat === 1 ? 1 : 0,
      setup: coopRoomSetup ?? pageCoopSetup(),
      teamSize: coopRoomTeamSize,
      quality: drawingOff ? `${activeQuality()} (drawing off)` : activeQuality(),
    },
    battlePerformance.summary(),
  );
  battlePerformance.enabled = perfAlwaysOn;
  coopHud?.recording(undefined);
  downloadNetProfile(file).then(
    (name) => coopHud?.recordingNote(`Profile saved to your downloads: ${name}`),
    (error) => coopHud?.recordingNote(`The profile could not be saved: ${error}`),
  );
}
// An invite opened without the battlefield and side (an older link), or with
// others, follows the room as soon as the briefing shows, before anyone picks
// a kit. A refused join that names the room's setup does the same (joinCoop).
export let followedRoom = false;
export const setFollowedRoom = (value: typeof followedRoom) => (followedRoom = value);
// A room that already has soldiers fights at the difficulty its first one chose.
export let coopRoomDifficulty: Difficulty | undefined;
export const setCoopRoomDifficulty = (value: typeof coopRoomDifficulty) => (coopRoomDifficulty = value);
/** The setup this page joins with: its briefing's choices, or a public battle's own. */
export function pageCoopSetup(): CoopSetup {
  return battleMode
    ? battleSetup(map.id as CoopMapId, playerSide())
    : coopSetup(map.id as CoopMapId, tanksOn, rainOn, playerSide(), difficulty, pageCoopMode, pageVersus, blenderShown("walls"));
}
export function openCoopSetup(mapId: string, side: "blue" | "red", message: string, mode: CoopMode = "map", versus = false) {
  const status = document.getElementById("coop-status");
  if (status) status.textContent = message;
  const next = new URLSearchParams(params);
  next.set("map", mapId);
  next.set("side", side);
  if (mode === "map") next.delete("mode");
  else next.set("mode", mode);
  if (versus) next.set("versus", "1");
  else next.delete("versus");
  leaveFor(next, "Joining your friends at", true);
}
// Another battlefield is another page (this file's state is one battle's).
// The loading cover goes up first and the next page raises it again at once,
// so the click shows a loading screen, never a frozen or blank page.
export function leaveFor(query: URLSearchParams, eyebrow: string, replace = false) {
  const field = fieldById(query.get("map"));
  if (field) raiseCover(coverCard(eyebrow, field));
  // Or the next page would tell him once more that he needs a computer.
  if (params.has(playsAnyway)) query.set(playsAnyway, "1");
  keepTrial(query, location.search);
  // The browser may keep this page for the Back button, as it is now: under a cover that nothing will lift.
  // One player went back through four of them (Android, 2026-12-31). Opened afresh, it is its own battle again.
  addEventListener("pageshow", (event) => event.persisted && location.reload());
  const go = () => (replace ? location.replace(`?${query}`) : location.assign(`?${query}`));
  requestAnimationFrame(() => setTimeout(go));
}
export function showCoopDebrief() {
  if (netProfileAuto) saveNetProfile("final whistle");
  setPaused(true);
  page.clear();
  document.exitPointerLock();
  if (drill) return showDrillDebrief();
  const result = resultWord(game);
  const told = game.mission && missionReturn(game);
  const entry = serviceEntry(result, undefined, told?.win);
  const score = `${ownThenEnemy(game)
    .map((team) => `${factions[factionFor(map, team)].name} ${game.scores[team]}`)
    .join(", ")}`;
  // The muster leads, so who's ready and what's next read first; the
  // round's returns and scoreboard follow.
  page.menu(
    told?.title ?? (game.horde ? "The dead have the field" : game.hold ? holdHeadline(game) : result),
    told?.subtitle ??
      `${battleReason(game)}. ${game.horde ? "" : game.hold ? holdSummary(game) : game.orders ? ordersSummary(game) : game.offensive ? offensiveSummary(game) : score}`,
    "Ready to play again",
    () => {},
    frontSlot +
      musterHTML("coop-rematch-status", battleMode) +
      clipHTML(true) +
      discordPanel() +
      (told?.html ?? holdRunReport() + hordeRunReport()) +
      (onlineHonours ? honoursHTML(game, onlineHonours) : "") +
      keepSection() +
      entry +
      masteryReport() +
      fittingReport() +
      (lives.length ? casualtyReturn(game, lives) : "") +
      table(),
  );
  openMuster();
  // Above the class picker, which fills a screen of its own: nobody scrolled as far as this.
  const talk = document.querySelector("#menu .join-discord");
  if (talk) el("coop-muster").after(talk);
  bindClip();
  bindHordeBoard();
  tellFront(told ? !!told.win : game.winner === game.localPlayer.team);
  countDiscord(document, "results");
}
// Basic training is over for the squad: how each did, then the lobby, where
// the leader takes them all to a battle.
function showDrillDebrief() {
  const { reportWords, sergeantName, squadReportHTML } = trainingPack!;
  passBasic();
  const recruits = coopState.drill?.state.recruits.flatMap(({ id, report }) => (report ? [{ id, report }] : [])) ?? [],
    own = recruits.find((r) => r.id === game.localPlayerId);
  page.menu(
    "Passed for the front",
    own ? `“${reportWords(own.report)}” ${sergeantName}` : "",
    "Ready to do it again",
    () => {},
    squadReportHTML(recruits.map((r) => ({ name: shownName(game, game.players[r.id]), report: r.report, own: r === own }))) +
      musterHTML("coop-rematch-status"),
  );
  openMuster();
}
/** Asks a friend along to Basic training: a new squad at the camp, with its link to send. */
export function trainWithFriend() {
  leaveFor(
    new URL(squadLink("/", newSquadRoom(), map.id, "blue", "recruit", undefined, true), location.origin).searchParams,
    "Training with a friend at",
  );
}
function openMuster() {
  addLoadoutChoice(chosenLoadout, "Pick your class for the next battle");
  el("coop-muster").after(el("kit-slot"));
  el("coop-rematch-status").textContent = "Waiting for the lobby…";
  (el("primary") as HTMLButtonElement).disabled = true;
  bindMuster();
}
// The invite brings a friend to this squad or battle: its battlefield, side and mode.
export function inviteLink(setup: CoopSetup | undefined) {
  const invite = new URL(location.origin);
  invite.pathname = location.pathname;
  invite.searchParams.set("coop", coopRoom!);
  invite.searchParams.set("map", setup?.map ?? map.id);
  invite.searchParams.set("side", setup?.side ?? playerSide());
  if (setup && setup.mode !== "map") invite.searchParams.set("mode", setup.mode);
  if (setup?.versus) invite.searchParams.set("versus", "1");
  // A squad's invite opens the co-op page, which says who is asking and lets
  // the friend pick a kit; other rooms are joined on the spot, and so is the
  // camp, where the sergeant hands out the kit.
  if (!isSquadRoom(coopRoom!) || (setup ? atCamp(setup) : drill)) invite.searchParams.set("join", "1");
  // A friend asked along sits with the squad this player came with.
  if (party) {
    invite.searchParams.set("party", party.id);
    invite.searchParams.set("size", String(party.size));
  }
  keepTrial(invite.searchParams, location.search);
  return invite.href;
}
/** Out of the room: a squad's player in a public battle goes back to the squad's lobby, anyone else to the home page. */
export function leaveRoom() {
  coopState.client?.leave();
  if (!homeSquad) return location.assign(headquarters());
  leaveFor(new URLSearchParams({ coop: homeSquad, map: map.id, side: "blue", join: "1" }), "Back to your squad at");
}
export function bindMuster() {
  const leave = document.createElement("button");
  leave.className = "secondary";
  leave.id = "leave-room";
  leave.textContent = homeSquad ? "Back to your squad" : battleMode ? "Leave battle" : "Leave squad";
  el("coop-muster").append(leave);
  leave.onclick = leaveRoom;
  bindInvite({
    button: el("muster-invite") as HTMLButtonElement,
    field: el("muster-invite-url") as HTMLInputElement,
    said: el("muster-invite-status"),
    link: () => inviteLink(musterLast?.setup),
  });
  const listed = el("muster-listed") as HTMLInputElement;
  listed.closest("label")!.hidden = !isSquadRoom(coopRoom!);
  listed.onchange = () => {
    try {
      saveStore.setItem(squadOpenKey, listed.checked ? "1" : "0");
    } catch {
      /* this visit only */
    }
    coopState.client?.list(listed.checked);
  };
}
// The modes a battlefield plays in co-op, its own first (src/ctf-hud.ts modeChoice offers the same).
function coopModesFor(mapId: string): { id: CoopMode; label: string }[] {
  const battlefield = coopMapFor(mapId)!;
  if (ctfOnly(battlefield)) return [{ id: "ctf" as const, label: "Capture the flag" }];
  const mission = supportsMission(battlefield)
    ? [{ id: "mission" as const, label: `Mission: ${missionBriefs[missionOf(battlefield)!].name}` }]
    : [];
  if (mapTraits(battlefield).practice) return [{ id: "map" as const, label: "Basic training" }];
  if (mapTraits(battlefield).missionOnly) return mission;
  return [
    { id: "map" as const, label: battlefield.offensive ? "Attack and defend" : "Domination" },
    ...(battlefield.offensive ? [{ id: "domination" as const, label: "Domination" }] : []),
    ...(supportsOrders(battlefield) ? [{ id: "orders" as const, label: "Changing Orders" }] : []),
    ...mission,
    ...(supportsCtf(battlefield) ? [{ id: "ctf" as const, label: "Capture the flag" }] : []),
  ];
}
let musterMapList: MusterMap[] | undefined;
export const musterMaps = () =>
  (musterMapList ??= coopFields().map((m) => {
    const battlefield = coopMapFor(m.id)!;
    return { ...m, size: coopTeamSize(battlefield), tanks: supportsTanks(battlefield), rain: supportsRain(battlefield) };
  }));
export let musterLast: MusterView | undefined,
  nextPicking = false;
export const setMusterLast = (value: typeof musterLast) => (musterLast = value);
export const setNextPicking = (value: typeof nextPicking) => (nextPicking = value);
// Every battlefield co-op fights on, with each side's army, for the leader's
// choice of the next match.
function coopFields(): Omit<MusterMap, "size" | "tanks" | "rain">[] {
  return [...coopMapIds, ...coopCampIds]
    .filter((id) => !mapTraits({ id }).horde || hordeListed(location.search))
    .flatMap((id) => {
      const battlefield = coopMapFor(id);
      return battlefield
        ? [
            {
              id,
              name: battlefield.name,
              preview: publicAsset(`previews/${id}.jpg`),
              modes: coopModesFor(id),
              sides: { blue: factions[factionFor(battlefield, "blue")].name, red: factions[factionFor(battlefield, "red")].name },
            },
          ]
        : [];
    });
}
// "Open squad": the room goes on the co-op page's list. Remembered per browser.
export function squadOpen() {
  // Training with a friend is between friends.
  if (drill) return false;
  try {
    return params.has("anyone") || saveStore.getItem(squadOpenKey) !== "0";
  } catch {
    return true;
  }
}

Object.assign(page, { leaveFor });
