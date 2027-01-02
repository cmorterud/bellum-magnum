// What the HUD's views read from the page.
import { type BarrelHeat, heatRules } from "../weapon-heat";
import { hud as hudView, hudMarks, nextKitLine as nextKitLineView, deploymentChoice as deploymentChoiceView, type HudHost } from "./hud";
import { MarkLayer } from "./hud-text";
import type { Soldier } from "../sim-types";
import {
  combatOverlay,
  combatNotices,
  el,
  valourView,
  battleSidebar,
  boundaryNotice,
  chargeVignette,
  combatFeedback,
  firstBattle,
  firstBattleView,
  ctfAnnouncer,
  emptyFlameNotice,
  flagNotice,
  jobNotice,
  jobNotices,
  gasScreen,
  spreadRing,
  gasWarning,
  identityNotice,
  killFeed,
  killNotice,
  minimap,
  offensiveNotices,
  periscopeNotice,
  reinforcementNotice,
  reinforcementNotices,
  reinforcementTallyBox,
  root,
  spectateLabel,
} from "./page-shell";
import { coopMode, params } from "./params";
import { drill, map, training, trainingPack } from "./page-map";
import {
  artilleryNotice,
  artilleryNoticeUntil,
  artilleryWatch,
  audio,
  botDebug,
  callout,
  calloutUntil,
  damageUntil,
  displayedFeed,
  setDisplayedFeed,
  displayedIdentity,
  setDisplayedIdentity,
  displayedScoreboard,
  setDisplayedScoreboard,
  game,
  identityNoticeUntil,
  paused,
  setPaused,
  resupplyNoticeUntil,
  resupplyNoticeText,
  periscopeNoticeUntil,
  preferredFirstPerson,
  renderer,
  settings,
  spectator,
  spectateStep,
  setSpectateStep,
  tankHit,
} from "./battle-state";
import { glasses } from "./glasses";
import { held, tacticalMap, updateControlHints } from "./controls";
import { lives, noteOpenBattle, table } from "./soldier";
import { chosenLoadout } from "./kit-choice";
import { trainingOverlay, trainingAction } from "./training-page";
import { nextChargeBreath, setNextChargeBreath, showArtilleryBanner } from "./battle-flow";

// Barrel heat for machine guns: fills as the barrel warms, red once it seizes.
const heatGauge = (b: BarrelHeat) =>
  `<div class="barrel-heat${b.overheated ? " overheated" : b.heat > 0.8 ? " hot" : ""}" aria-label="Barrel heat" title="Barrel heat · jams at full, fires again below ${Math.round(heatRules.resumeAt * 100)}%"><i style="width:${Math.round(b.heat * 100)}%"></i></div>`;
const hudTargets = {
  combat: () => combatOverlay,
  notices: () => combatNotices,
  training: () => trainingOverlay,
  trainingAction: () => trainingAction,
  health: () => el("health"),
  ammo: () => el("ammo"),
  capture: () => el("capture"),
  sectors: () => el("sectors"),
};
const displayedHud: Partial<Record<keyof typeof hudTargets, string>> = {};
const markLayer = new MarkLayer();
export function hud(now: number) {
  return hudView(hudHost, now);
}
/** Only the marks over the field, between two rounds of the whole. */
export const marksOnly = () => hudMarks(hudHost);
// The deploy choice shown while down: the main spawn and every open forward point.
// The death card names the kit the next life brings and where to change it.
function nextKitLine(p: Soldier) {
  return nextKitLineView(hudHost, p);
}
function deploymentChoice(p: Soldier) {
  return deploymentChoiceView(hudHost, p);
}
export const hudHost: HudHost = {
  get artilleryNotice() {
    return artilleryNotice;
  },
  get artilleryNoticeUntil() {
    return artilleryNoticeUntil;
  },
  get glasses() {
    return glasses;
  },
  get artilleryWatch() {
    return artilleryWatch;
  },
  get valourView() {
    return valourView;
  },
  get audio() {
    return audio;
  },
  get firstBattle() {
    return firstBattle;
  },
  get firstBattleView() {
    return firstBattleView;
  },
  get battleSidebar() {
    return battleSidebar;
  },
  get botDebug() {
    return botDebug;
  },
  get boundaryNotice() {
    return boundaryNotice;
  },
  get callout() {
    return callout;
  },
  get calloutUntil() {
    return calloutUntil;
  },
  get chargeVignette() {
    return chargeVignette;
  },
  get chosenLoadout() {
    return chosenLoadout;
  },
  get combatFeedback() {
    return combatFeedback;
  },
  get coopMode() {
    return coopMode;
  },
  get ctfAnnouncer() {
    return ctfAnnouncer;
  },
  get damageUntil() {
    return damageUntil;
  },
  get displayedFeed() {
    return displayedFeed;
  },
  set displayedFeed(v) {
    setDisplayedFeed(v);
  },
  markLayer,
  get displayedHud() {
    return displayedHud;
  },
  get displayedIdentity() {
    return displayedIdentity;
  },
  set displayedIdentity(v) {
    setDisplayedIdentity(v);
  },
  get displayedScoreboard() {
    return displayedScoreboard;
  },
  set displayedScoreboard(v) {
    setDisplayedScoreboard(v);
  },
  get el() {
    return el;
  },
  get emptyFlameNotice() {
    return emptyFlameNotice;
  },
  get jobNotice() {
    return jobNotice;
  },
  get jobNotices() {
    return jobNotices;
  },
  get flagNotice() {
    return flagNotice;
  },
  get game() {
    return game;
  },
  get gasScreen() {
    return gasScreen;
  },
  get spreadRing() {
    return spreadRing;
  },
  get gasWarning() {
    return gasWarning;
  },
  get heatGauge() {
    return heatGauge;
  },
  get held() {
    return held;
  },
  get hudTargets() {
    return hudTargets;
  },
  get identityNotice() {
    return identityNotice;
  },
  get identityNoticeUntil() {
    return identityNoticeUntil;
  },
  get killFeed() {
    return killFeed;
  },
  get killNotice() {
    return killNotice;
  },
  get lives() {
    return lives;
  },
  get map() {
    return map;
  },
  get minimap() {
    return minimap;
  },
  get nextChargeBreath() {
    return nextChargeBreath;
  },
  set nextChargeBreath(v) {
    setNextChargeBreath(v);
  },
  get noteOpenBattle() {
    return noteOpenBattle;
  },
  get offensiveNotices() {
    return offensiveNotices;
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
  get periscopeNotice() {
    return periscopeNotice;
  },
  get resupplyNoticeUntil() {
    return resupplyNoticeUntil;
  },
  get resupplyNoticeText() {
    return resupplyNoticeText;
  },
  get periscopeNoticeUntil() {
    return periscopeNoticeUntil;
  },
  get preferredFirstPerson() {
    return preferredFirstPerson;
  },
  get reinforcementNotice() {
    return reinforcementNotice;
  },
  get reinforcementNotices() {
    return reinforcementNotices;
  },
  get reinforcementTallyBox() {
    return reinforcementTallyBox;
  },
  get renderer() {
    return renderer;
  },
  get root() {
    return root;
  },
  get settings() {
    return settings;
  },
  get showArtilleryBanner() {
    return showArtilleryBanner;
  },
  get spectateLabel() {
    return spectateLabel;
  },
  get spectator() {
    return spectator;
  },
  get spectateStep() {
    return spectateStep;
  },
  set spectateStep(v) {
    setSpectateStep(v);
  },
  get table() {
    return table;
  },
  get tacticalMap() {
    return tacticalMap;
  },
  get tankHit() {
    return tankHit;
  },
  drill,
  get training() {
    return training;
  },
  trainingPack,
  get trainingAction() {
    return trainingAction;
  },
  get trainingOverlay() {
    return trainingOverlay;
  },
  get updateControlHints() {
    return updateControlHints;
  },
};
