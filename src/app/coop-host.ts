// What the co-op session reads and changes on the page.
import { hearHorde } from "./horde-events";
import { hitFeel } from "./hit-feel";
import {
  joinCoop as joinCoopView,
  showBriefingMuster as showBriefingMusterView,
  musterKitName as musterKitNameView,
  renderMuster as renderMusterView,
  bindMatch as bindMatchView,
  followSquad as followSquadView,
  updateCoopRematch as updateCoopRematchView,
  type CoopSessionHost,
} from "./coop-session";
import type { Loadout } from "../loadouts";
import type { MusterView } from "../coop/muster";
import type { CoopSetup, RoomMessage } from "../coop/protocol";
import { el } from "./page-shell";
import { autoJoin, coopEndpoint, coopRoom, netProfileAuto, params, party } from "./params";
import { headquarters, coopMapFor, map, pageCoopMode, trainingPack } from "./page-map";
import {
  accumulator,
  setAccumulator,
  audio,
  setAudio,
  game,
  setGame,
  paused,
  setPaused,
  pitch,
  setPitch,
  renderer,
  onlineHonours,
  setOnlineHonours,
  started,
  setStarted,
  yaw,
  setYaw,
} from "./battle-state";
import { battlefield, coopRallyVoices, coopSaluteVoices, sound } from "./sounds";
import { ownLook, pageVersus, playerSide } from "./soldier";
import { chosenLoadout, setChosenLoadout, difficulty, loadoutPicker, setLoadoutPicker, rainOn, tanksOn } from "./kit-choice";
import {
  leaveFor,
  bindMuster,
  coopHud,
  pageCoopSetup,
  coopRoomSetup,
  setCoopRoomSetup,
  coopRoomTeamSize,
  setCoopRoomTeamSize,
  musterLast,
  setMusterLast,
  musterMaps,
  netProfile,
  nextPicking,
  setNextPicking,
  openCoopSetup,
  saveNetProfile,
  showCoopDebrief,
  squadOpen,
  startNetProfile,
} from "./coop-page";
import { clear, presentMatch } from "./battle-flow";
import { handle } from "./battle-events";
import { page } from "./page";

export function joinCoop() {
  return joinCoopView(coopSessionHost);
}
// The muster in the briefing: once a page has joined the squad (before the
// first round), and on a page the squad moved to between rounds (the last
// round was fought elsewhere, so there is nothing of it to show).
function showBriefingMuster(phase: "muster" | "rematch") {
  return showBriefingMusterView(coopSessionHost, phase);
}
// A kit's name in this army.
function musterKitName(kit: Loadout | null | undefined) {
  return musterKitNameView(coopSessionHost, kit);
}
// Fills the muster from the squad's latest news. The leader's half-made
// choices of the next match stay while they pick.
function renderMuster(v: MusterView) {
  return renderMusterView(coopSessionHost, v);
}
// The leader's match choices: the squad moves when they press the button.
function bindMatch() {
  return bindMatchView(coopSessionHost);
}
// Everyone's page rebuilds the battlefield the leader picked and rejoins its
// seat there; the seat and the squad's invite link stay the same.
function followSquad(setup: CoopSetup) {
  return followSquadView(coopSessionHost, setup);
}
function updateCoopRematch(packet: Extract<RoomMessage, { type: "rematch" }>, seat: number) {
  return updateCoopRematchView(coopSessionHost, packet, seat);
}
const coopSessionHost: CoopSessionHost = {
  headquarters,
  leaveFor,
  party,
  trainingPack,
  get accumulator() {
    return accumulator;
  },
  set accumulator(v) {
    setAccumulator(v);
  },
  get audio() {
    return audio;
  },
  set audio(v) {
    setAudio(v);
  },
  get autoJoin() {
    return autoJoin;
  },
  get battlefield() {
    return battlefield;
  },
  get bindMuster() {
    return bindMuster;
  },
  get chosenLoadout() {
    return chosenLoadout;
  },
  set chosenLoadout(v) {
    setChosenLoadout(v);
  },
  get clear() {
    return clear;
  },
  hitFeel,
  get coopEndpoint() {
    return coopEndpoint;
  },
  get coopHud() {
    return coopHud;
  },
  get coopMapFor() {
    return coopMapFor;
  },
  get pageCoopSetup() {
    return pageCoopSetup;
  },
  get coopRallyVoices() {
    return coopRallyVoices;
  },
  get coopRoom() {
    return coopRoom;
  },
  get coopRoomSetup() {
    return coopRoomSetup;
  },
  set coopRoomSetup(v) {
    setCoopRoomSetup(v);
  },
  get coopRoomTeamSize() {
    return coopRoomTeamSize;
  },
  set coopRoomTeamSize(v) {
    setCoopRoomTeamSize(v);
  },
  get coopSaluteVoices() {
    return coopSaluteVoices;
  },
  get difficulty() {
    return difficulty;
  },
  get el() {
    return el;
  },
  get game() {
    return game;
  },
  set game(v) {
    setGame(v);
  },
  get handle() {
    return handle;
  },
  get loadoutPicker() {
    return loadoutPicker;
  },
  set loadoutPicker(v) {
    setLoadoutPicker(v);
  },
  get map() {
    return map;
  },
  get menu() {
    return page.menu;
  },
  get musterLast() {
    return musterLast;
  },
  set musterLast(v) {
    setMusterLast(v);
  },
  get musterMaps() {
    return musterMaps;
  },
  get netProfile() {
    return netProfile;
  },
  get netProfileAuto() {
    return netProfileAuto;
  },
  get nextPicking() {
    return nextPicking;
  },
  set nextPicking(v) {
    setNextPicking(v);
  },
  get openCoopSetup() {
    return openCoopSetup;
  },
  get pageCoopMode() {
    return pageCoopMode;
  },
  get pageVersus() {
    return pageVersus;
  },
  get params() {
    return params;
  },
  get paused() {
    return paused;
  },
  set paused(v) {
    setPaused(v);
  },
  get pitch() {
    return pitch;
  },
  set pitch(v) {
    setPitch(v);
  },
  get ownLook() {
    return ownLook;
  },
  get playerSide() {
    return playerSide;
  },
  get presentMatch() {
    return presentMatch;
  },
  get rainOn() {
    return rainOn;
  },
  get renderer() {
    return renderer;
  },
  get saveNetProfile() {
    return saveNetProfile;
  },
  get onlineHonours() {
    return onlineHonours;
  },
  set onlineHonours(v) {
    setOnlineHonours(v);
  },
  get hearHorde() {
    return hearHorde;
  },
  get showCoopDebrief() {
    return showCoopDebrief;
  },
  get sound() {
    return sound;
  },
  get squadOpen() {
    return squadOpen;
  },
  get startNetProfile() {
    return startNetProfile;
  },
  get started() {
    return started;
  },
  set started(v) {
    setStarted(v);
  },
  get tanksOn() {
    return tanksOn;
  },
  get yaw() {
    return yaw;
  },
  set yaw(v) {
    setYaw(v);
  },
};

Object.assign(page, { joinCoop });
