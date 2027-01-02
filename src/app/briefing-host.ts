// What the briefing reads and changes on the page.
import { bindClip, clipHTML } from "./clip-view";
import {
  saveSide as saveSideView,
  sideChoiceHTML as sideChoiceHTMLView,
  menu as menuView,
  followCoopRoom as followCoopRoomView,
  fixCoopDifficulty as fixCoopDifficultyView,
  difficultyOptionsHTML as difficultyOptionsHTMLView,
  bindCoopInvite as bindCoopInviteView,
  type BriefingHost,
} from "./briefing";
import { closePause, type PauseHost } from "./pause-page";
import type { Difficulty } from "../sim-types";
import { coopState } from "./coop-state";
import { isReportReason } from "../coop/fair-play";
import { buttons } from "./buttons";
import { el } from "./page-shell";
import { leaveRoom, trainWithFriend } from "./coop-page";
import { battleMode, homeSquad, coopMode, coopRoom, bots, coopEndpoint, demo, params, squadOpenKey } from "./params";
import { drill, training, coopMapFor, map, pageCoopMode, teamSize, trainingPack } from "./page-map";
import {
  activeQuality,
  autoQuality,
  setAutoQuality,
  autoQualityStored,
  setAutoQualityStored,
  qualityChoice,
  setQualityChoice,
  qualityLabel,
  saveQuality,
} from "./graphics-choice";
import {
  settings,
  game,
  audio,
  audioVolume,
  setAudioVolume,
  cameraReactions,
  setCameraReactions,
  renderer,
  started,
  setStarted,
  trainingReset,
  setTrainingReset,
} from "./battle-state";
import { persistSettings, controlsPanel, trained, updateBriefControls } from "./controls";
import {
  table,
  chosenSide,
  setChosenSide,
  refreshSoldierName,
  pageVersus,
  setPageVersus,
  playerSide,
  sideChoosable,
  sideStorageKey,
} from "./soldier";
import {
  battlefieldChoices,
  addLoadoutChoice,
  chooseKit,
  chosenLoadout,
  setChosenLoadout,
  difficulty,
  setDifficulty,
  loadoutPicker,
  rainOn,
  setRainOn,
  tanksOn,
  setTanksOn,
  updateDeploySummary,
} from "./kit-choice";
import { tallyAdded, warOffice, warOfficeBoard } from "./reports";
import {
  coopReported,
  netProfile,
  saveNetProfile,
  inviteLink,
  coopRoomSetup,
  coopRoomDifficulty,
  setCoopRoomDifficulty,
  followedRoom,
  setFollowedRoom,
  openCoopSetup,
  squadOpen,
} from "./coop-page";
import { startAgain } from "./battle-again";
import { resume, start } from "./battle-flow";
import { escapeText } from "./loading";
import { page } from "./page";

function saveSide(side: "blue" | "red") {
  return saveSideView(briefingHost, side);
}
// Two tiles, one per army; attack and defend names each side's role.
function sideChoiceHTML() {
  return sideChoiceHTMLView(briefingHost);
}
export function menu(title: string, subtitle: string, button: string, action: () => void, extra = "") {
  closePause();
  return menuView(briefingHost, title, subtitle, button, action, extra);
}
function followCoopRoom(room: string) {
  return followCoopRoomView(briefingHost, room);
}
function fixCoopDifficulty(room: Difficulty) {
  return fixCoopDifficultyView(briefingHost, room);
}
function difficultyOptionsHTML() {
  return difficultyOptionsHTMLView(briefingHost);
}
function bindCoopInvite(room: string) {
  return bindCoopInviteView(briefingHost, room);
}
// What the pause page (src/app/pause-page.ts) shows and does in this battle.
export function pauseHost(): PauseHost {
  return {
    kind: battleMode ? "battle" : coopMode ? "squad" : training ? "training" : "solo",
    briefing: briefingHost,
    settings,
    saveSettings: persistSettings,
    game,
    training,
    seat: coopState.client?.seat ?? game.localPlayerId,
    room: coopRoom,
    reported: coopReported,
    report: (seat, reason) => {
      if (!isReportReason(reason) || !coopState.client?.report(seat, reason)) return false;
      coopReported.add(seat);
      return true;
    },
    invite: () => inviteLink(coopRoomSetup),
    clip: { html: () => clipHTML(false), bind: bindClip },
    table,
    battlefields: battlefieldChoices,
    kitCaption: "Changes apply on your next spawn",
    resume: () => resume(),
    redeploy: () => {
      buttons.pendingRedeploy = true;
      resume(true);
    },
    restart: () => {
      if (training?.basic) training.startBasic();
      else if (training?.shoot) training.startShoot();
      else if (training) training.select(training.lesson, true);
      startAgain();
    },
    restartCourse: () => {
      training?.startShoot();
      start();
    },
    leave: leaveRoom,
    homeSquad: !!homeSquad,
    recording: { on: () => !!netProfile?.recording, save: () => saveNetProfile("menu") },
    drill,
  };
}
const briefingHost: BriefingHost = {
  get musicVolume() {
    return settings.musicVolume;
  },
  setMusic(level, keep) {
    settings.musicVolume = level;
    audio?.music.volume(level);
    if (keep) persistSettings();
  },
  get activeQuality() {
    return activeQuality;
  },
  get addLoadoutChoice() {
    return addLoadoutChoice;
  },
  get audio() {
    return audio;
  },
  get audioVolume() {
    return audioVolume;
  },
  set audioVolume(v) {
    setAudioVolume(v);
  },
  get autoQuality() {
    return autoQuality;
  },
  set autoQuality(v) {
    setAutoQuality(v);
  },
  get autoQualityStored() {
    return autoQualityStored;
  },
  set autoQualityStored(v) {
    setAutoQualityStored(v);
  },
  get battleMode() {
    return battleMode;
  },
  get bots() {
    return bots;
  },
  get cameraReactions() {
    return cameraReactions;
  },
  set cameraReactions(v) {
    setCameraReactions(v);
  },
  get chooseKit() {
    return chooseKit;
  },
  get chosenLoadout() {
    return chosenLoadout;
  },
  set chosenLoadout(v) {
    setChosenLoadout(v);
  },
  get chosenSide() {
    return chosenSide;
  },
  set chosenSide(v) {
    setChosenSide(v);
    refreshSoldierName();
  },
  get controlsPanel() {
    return controlsPanel;
  },
  get coopEndpoint() {
    return coopEndpoint;
  },
  get coopMapFor() {
    return coopMapFor;
  },
  get coopMode() {
    return coopMode;
  },
  get coopRoom() {
    return coopRoom;
  },
  get coopRoomDifficulty() {
    return coopRoomDifficulty;
  },
  set coopRoomDifficulty(v) {
    setCoopRoomDifficulty(v);
  },
  get demo() {
    return demo;
  },
  get difficulty() {
    return difficulty;
  },
  set difficulty(v) {
    setDifficulty(v);
  },
  get el() {
    return el;
  },
  get escapeText() {
    return escapeText;
  },
  get followedRoom() {
    return followedRoom;
  },
  set followedRoom(v) {
    setFollowedRoom(v);
  },
  get game() {
    return game;
  },
  get loadoutPicker() {
    return loadoutPicker;
  },
  get map() {
    return map;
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
  set pageVersus(v) {
    setPageVersus(v);
  },
  get params() {
    return params;
  },
  get playerSide() {
    return playerSide;
  },
  get qualityChoice() {
    return qualityChoice;
  },
  set qualityChoice(v) {
    setQualityChoice(v);
  },
  get qualityLabel() {
    return qualityLabel;
  },
  get rainOn() {
    return rainOn;
  },
  set rainOn(v) {
    setRainOn(v);
  },
  get renderer() {
    return renderer;
  },
  get resume() {
    return resume;
  },
  get saveQuality() {
    return saveQuality;
  },
  get sideChoosable() {
    return sideChoosable;
  },
  get sideStorageKey() {
    return sideStorageKey;
  },
  get squadOpen() {
    return squadOpen;
  },
  get squadOpenKey() {
    return squadOpenKey;
  },
  get start() {
    return start;
  },
  get started() {
    return started;
  },
  set started(v) {
    setStarted(v);
  },
  get tallyAdded() {
    return tallyAdded;
  },
  get tanksOn() {
    return tanksOn;
  },
  set tanksOn(v) {
    setTanksOn(v);
  },
  get teamSize() {
    return teamSize;
  },
  get trained() {
    return trained;
  },
  get training() {
    return training;
  },
  trainingPack,
  trainWithFriend: coopEndpoint ? trainWithFriend : undefined,
  get trainingReset() {
    return trainingReset;
  },
  set trainingReset(v) {
    setTrainingReset(v);
  },
  get updateBriefControls() {
    return updateBriefControls;
  },
  get updateDeploySummary() {
    return updateDeploySummary;
  },
  get warOffice() {
    return warOffice;
  },
  get warOfficeBoard() {
    return warOfficeBoard;
  },
};

Object.assign(page, { menu, pauseHost });
