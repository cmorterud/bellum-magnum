import { createWebGpuDevice, webGpuWanted } from "./engine/render/gpu-api";
import { coopState } from "./app/coop-state";
import { buttons } from "./app/buttons";
import { shownName } from "./soldier-names";
import { Spectator } from "./spectate";
import { KillerPin } from "./app/killer-pin";
import { roundHonours, RoundLedger, type RoundHonours } from "./round-honours";
import { honoursHTML } from "./round-honours-ui";
import { isSniper, platePlacement } from "./loophole-plate";
import { installReviewHooks } from "./app/review-hooks";
import { battleEnding, type BattleEnding } from "./battle-endings";
import "./carry-over-start";
import { mountedGun, nearbyGun, placementFor, setsUpKit } from "./emplacements";
import { isReportReason, reportListHTML } from "./coop/fair-play";
import { predictedFire } from "./coop/fire-prediction";
import { CoopHud, mates } from "./coop/hud";
import { isBattleRoom, isSquadRoom, squadCode } from "./coop/squads";
import { playerSquad } from "./player-squads";
import { spotShowing } from "./spotting";
import { MarkHud } from "./app/mark-hud";
import {
  battleSetup,
  coopMapIds,
  coopMapRevision,
  coopProtocol,
  coopSeats,
  coopSetup,
  type CoopMode,
  coopTeamSize,
  isCoopMap,
  type CoopMapId,
  type CoopSetup,
  type RallyPoint,
  type RoomMessage,
} from "./coop/protocol";
import { squadRosterHTML } from "./coop/squad-roster";
import { musterHTML, type MusterMap, type MusterView } from "./coop/muster";
import { downloadNetProfile, maxNetProfileMs, NetProfileRecorder } from "./coop/net-profile";
import { buildVersionLabel } from "./build-version";
import { FieldReporter, beaconSender, fieldReportsAllowed, platformOf } from "./field-reports";
import { CoopVoices } from "./coop/salute";
import { countEvent, eventName } from "./analytics";
import { TallyClient, TallyReporter, boardAllowed, reportingAllowed, type TallyCounts } from "./war-tally";
import { splashReport } from "./mortar";
import { heatRules, type BarrelHeat } from "./weapon-heat";
// Barrel heat for machine guns: fills as the barrel warms, red once it seizes.
const heatGauge = (b: BarrelHeat) =>
  `<div class="barrel-heat${b.overheated ? " overheated" : b.heat > 0.8 ? " hot" : ""}" aria-label="Barrel heat" title="Barrel heat · jams at full, fires again below ${Math.round(heatRules.resumeAt * 100)}%"><i style="width:${Math.round(b.heat * 100)}%"></i></div>`;
import { frameSeconds } from "./engine/frame-timing";
import { FramePacer, pacingEnabled } from "./engine/frame-pacing";
import { CombatFeedback } from "./combat-feedback";
import { deathScreen, deathSequenceEnabled } from "./death-sequence";
import { personalPoints, scoreboardTable } from "./scoreboard";
import { ownThenEnemy } from "./team-colors";
import {
  awardCourseGold,
  clearOpenBattle,
  enterBattle,
  saveOpenBattle,
  settleOpenBattle,
  insigniaFor,
  loadRecord,
  nameIsStored,
  noInsignia,
  rankFor,
  saveRecord,
  type BattleResult,
} from "./career";
import { courseGoldHTML, entryReport, recordCard, ribbonViews } from "./career-ui";
import { nameControlHTML, namePickerHTML } from "./name-picker";
import { boardName, isNameSeed, playerNameLine } from "./soldier-name";
import { viewInsignia } from "./career-insignia";
import { personalKit } from "./personal-kit";
import { toggleKit, wornKit } from "./kit-unlocks";
import { TrainingSession, type TrainingArrival } from "./training";
import type { BasicTraining } from "./basic-training";
import { trainingCue } from "./training-ui";
import type { BasicKey } from "./basic-beats";
import { TrainingMarker } from "./training-markers";
import { basicTeamSize, sergeantId } from "./basic-rules";
import { BasicTrainingView } from "./basic-training-view";
import { basicReportHTML, recommendKit } from "./basic-report";
import { trainingStations } from "./training-map";
import { markTrainingDone, shownHints, trainingDone } from "./onboarding";
import { bestSplits, medalFor, recordTrialTime } from "./training-trial";
import { onlineBoardHTML, trialResultHTML } from "./training-debrief";
import { LeaderboardClient, leaderboardPlayer, trainingCourseRevision, type BoardReply } from "./training-leaderboard";
import { resolveTeamSize } from "./combat-rules";
import { prepareNavigationWork, prepareNavigation } from "./navigation";
import { runSliced, WorkCancelled } from "./engine/sliced-work";
import { battlePerformance } from "./engine/battle-performance";
import { canDropEmptyFlame } from "./flamethrower";
import { sidecarEngineVoice, rideOf } from "./sidecar";
import { equipLoadout, factionOverride, factions, factionFor, loadoutIds, parseFactionOverride, scoped, type Loadout } from "./loadouts";
import { battlefieldCard } from "./battlefield-info";
import { LoadoutPicker } from "./loadout-picker";
import { weaponPicture } from "./kit-render";
import { publicAsset } from "./public-assets";
import { bindPhoneNotice, phoneNoticeHTML, touchVisit } from "./device-gate";
import {
  MatchIntro,
  facingYaw,
  fortPlanSVG,
  introRules,
  introText,
  introTitleHTML,
  planIntro,
  standToSeconds,
  type IntroHome,
} from "./match-intro";
import { prepareMap } from "./lazy-map";
import "@fontsource/cinzel/latin-400.css";
import "@fontsource/cinzel/latin-700.css";
import { calmMotion, loadControls, saveControls, keyLabel, moveLabel, SprintInput, type ControlAction } from "./controls";
import { ControlsPanel } from "./controls-panel";
import { controlHints, type HintSituation } from "./control-hints";
import { pauseName } from "./input-names";
import { pads } from "./pads";
import { PadPlay } from "./app/pad-play";
import { forwardMenuWheel } from "./menu-wheel";
import { EscapePause } from "./escape-pause";
import { sighted, firstPersonView } from "./player-view";
import { ScopeSteady } from "./scope-steady";
import { playScopeBreath } from "./scope-audio";
import { ScopeSight, reticleFor } from "./app/scope-sight";
import { lmgBrace } from "./lmg-handling";
import { aimBlend } from "./weapon-handling";
import { boltMotion } from "./weapons";
import { fortVauxMap } from "./fort-vaux-map";
import { springOffensiveMap } from "./spring-offensive-map";
import { fortAcoustics } from "./fort-acoustics";
import { withLayoutPatch } from "./map-layout-patch";
import { editorDraft } from "./map-editor-model";
import { everyField } from "./battlefields";
import "./style.css";
import "./briefing.css";
import "./match-intro.css";
import { ArtilleryMap, callName, mapCallKey, type MapCall } from "./artillery-map";
import { FieldGlassesView } from "./app/field-glasses-view";
import { ShellShockView, type ShockFrame } from "./app/shell-shock-view";
import { shellKindLabel, type ShellKind } from "./shell-kinds";
import { fallOfShot, glassesCalls, glassesFov, glassesMark, glassesRules } from "./field-glasses";
import { earthFallSeconds, earthRainRules, earthRainStrength } from "./earth-rain";
import { opRules } from "./observation-posts";
import { firePlanReason, firePlanRules } from "./fire-plans";
import { artilleryReach, observerPost, artilleryRules, artilleryTargetReason, layUncertainty, rangedOn, rangingLeft } from "./artillery";
import { artillerySector } from "./artillery-sectors";
import { ArtilleryReadyWatch, type ArtilleryBanner } from "./artillery-prompt";
import { Minimap } from "./minimap";
import { BotDebugView } from "./bot-debug";
import { frontLineRules } from "./hud-preset";
import { Renderer } from "./rendering";
import { Game } from "./simulation";
import { botCommand } from "./bot-brain";
import { ListenedCollision, WorldCollision } from "./collision-world";
import { mantleLook } from "./movement";
import { angleDelta } from "./ai/senses";
import { difficulties, type Event, type Difficulty, type Soldier } from "./sim-types";
import { idle, type Command } from "./command";
import { calloutText } from "./squads";
import { wrapTab } from "./engine/ui/focus-trap";
import { SoundCues } from "./sound-cues";
import { whistleNotice } from "./charge";
import { playChargeYell, playStandToRattle, playWhistle } from "./charge-audio";
import { playBladeHit, playThrust } from "./melee-audio";
import { kickTarget } from "./kick";
import { blunt, takedownTarget } from "./melee";
import { BattleAudio } from "./battle-audio";
import { situation, stirs } from "./music-situation";
import { mapSpace, enclosure } from "./gun-voices";
import { shotVoice } from "./weapon-sound";
import { aircraftAt, aircraftDrone, type Aircraft } from "./sky-life";
import { missionAircraft, strafeAircraft, strafeRoar } from "./strafe-planes";
import { mineHeard, mineLine, mineTremble } from "./mine-view";
import { strafeRules } from "./strafe-path";
import { valourOf, valourReady, valourReason, valourTiers, type ValourOrder } from "./valour";
import { strafeNotice, ValourView } from "./app/valour-view";
import { ironNotice, IronView } from "./app/iron-view";
import { playPlate } from "./iron-audio";
import { readVeterans, survivors } from "./section-veterans";
import { sectionNotice, sectionReturn, SectionView } from "./app/section-view";
import { BattlefieldFeedback, takedownHeard } from "./battlefield";
import { weaponAim, recoilPulse } from "./recoil";
import { CrouchToggle, eyeHeightOf } from "./crouch";
import { periscopeRaised } from "./periscope";
import { PlaytestRecorder } from "./playtest";
import { AutoQuality, parseQuality, qualityStorageKey, type Quality, type QualityChoice } from "./graphics-quality";
import { dist, groundHeight, playArea } from "./map";
import { flareRules, flareTargetReason } from "./flares";
import { ctfMap, ctfOnly, ctfRules, supportsCtf } from "./ctf";
import { CtfAnnouncer, ctfBrief, modeChoice, type GameMode } from "./ctf-hud";
import { gasAgent, gasMap, gasStrikeReason, masked } from "./gas";
import { GasAudio, GasOverlay, GasScreen } from "./gas-ui";
import { reinforcementsLeft } from "./reinforcements";
import { holdMap, holdSide, supportsHold, wavesBeaten } from "./hold-line";
import { missionMap, missionOf, supportsMission } from "./missions/scripts";
import { missionBriefs, missionOrders, missionRecords, starsHTML } from "./missions/brief";
import { missionNotice, missionReturn } from "./app/mission-view";
import { dominationMap, redeployTicks } from "./offensive";
import { HoldView, buildChoices, buildOrder, canOpenBuilding } from "./app/hold-view";
import { workSite, type WorkKind } from "./hold-works";
import { nightfall } from "./hold-waves";
import { enterHoldRun } from "./hold-best";
import { holdBrief, holdHeadline, holdReport, holdSummary } from "./hold-hud";
import { OffensiveNotices, offensiveBrief, offensiveEndReason, offensiveSummary } from "./offensive-hud";
import { ReinforcementNotices, reinforcementEndReason } from "./reinforcement-hud";
import {
  casualtyReturn,
  operationOrderHead,
  orderHeadings,
  placeOfDeath,
  soldierIdentity,
  soldierTitle,
  soldierUnit,
  type SoldierIdentity,
} from "./soldier-record";
import { rainIntensity, rainStorageKey, supportsRain } from "./weather";
import { dropOnDeath } from "./weapon-drops";
import { deployTank, supportsTanks, takeCommand, warmTankRoutes } from "./tanks";
import { TankHitFeedback } from "./tank-hit-feedback";
import { tankEngineVoice } from "./tank-audio";
import { battleFxSettings, blastKind } from "./battle-fx";
import { recordDrawBreakdown } from "./engine/render/draw-breakdown";
import { installGpuHide } from "./gpu-hide";
import { FrameProfile } from "./engine/render/frame-profile";
import { takeAboutGame } from "./about-game";
import { tankBrief, tankNotice, tankStorageKey } from "./tank-hud";
import { mapTraits } from "./map-traits";
import { crewBySelf } from "./missions/dawn-patrol";
import { FlightHud } from "./flight/hud";
import { burstSounds, engineNote, flightSounds } from "./flight/sound";
import { mapBriefing } from "./briefings";
import {
  hud as hudView,
  nextKitLine as nextKitLineView,
  deploymentChoice as deploymentChoiceView,
  deployOptions,
  deployPick,
  type HudHost,
} from "./app/hud";
import {
  joinCoop as joinCoopView,
  updateCoopRematch as updateCoopRematchView,
  showBriefingMuster as showBriefingMusterView,
  musterKitName as musterKitNameView,
  renderMuster as renderMusterView,
  bindMatch as bindMatchView,
  followSquad as followSquadView,
  type CoopSessionHost,
} from "./app/coop-session";
import {
  menu as menuView,
  saveSide as saveSideView,
  sideChoiceHTML as sideChoiceHTMLView,
  followCoopRoom as followCoopRoomView,
  fixCoopDifficulty as fixCoopDifficultyView,
  difficultyOptionsHTML as difficultyOptionsHTMLView,
  bindCoopInvite as bindCoopInviteView,
  showMusic,
  type BriefingHost,
} from "./app/briefing";
import { coverProgress, coverReady, coverUp, liftCover, raiseCover } from "./loading-cover";
import { coverCard } from "./site/card";
import { fieldById } from "./site/catalogue";
import { saveKeys, saveStore } from "./save-store";
import { onUnlessOff } from "./visual-switches";
import { compactHud, hudColumns, hudLayoutRules } from "./hud-layout";

const root = document.querySelector<HTMLDivElement>("#ui")!;
// The static about article leaves the page before the HUD replaces the loading card.
takeAboutGame();
root.innerHTML = `<div id="hud"><header><div class="brand">BM <span>BELLUM MAGNUM</span></div><div class="match"><div><b class="blue" id="blue">0</b><span id="clock">08:00</span><b class="red" id="red">0</b></div><nav id="sectors"></nav><section class="hud-news"></section></div><div class="hint">TAB · SCOREBOARD<br>ESC · PAUSE</div></header><div id="labels"></div><div id="reticle">＋</div><div id="spread-ring" class="hidden"></div><div id="hit">×</div><div class="hud-under"><div class="hud-feedback"><div id="tank-hit"></div></div><div class="hud-prompts"><div id="capture"></div></div></div><footer><div id="health"></div><div class="hud-foot"><div class="controls">WASD MOVE　 SHIFT SPRINT　 RMB AIM　 LMB FIRE　 R RELOAD　 V BAYONET</div></div><div class="hud-corner"><div id="ammo"></div></div></footer><div id="suppression"></div><div id="charge-vignette"></div><div id="death-veil"></div><div id="damage"></div></div><div id="intro" class="intro" hidden></div><div id="menu" class="overlay"></div><div id="scoreboard" class="overlay hidden"></div>`;
const el = (id: string) => document.getElementById(id)!;
const columns = hudColumns(el("hud"));
const tankHits = new TankHitFeedback();
let tankHit: { kind: string; text: string; until: number } | undefined;
const combatFeedback = new CombatFeedback(),
  combatOverlay = document.createElement("div");
combatOverlay.id = "combat-feedback";
el("hud").append(combatOverlay);
// Assist notices: one persistent live region beside the overlay (src/app/hud.ts).
const combatNotices = document.createElement("div");
combatNotices.className = "combat-notices";
combatNotices.setAttribute("role", "status");
columns.corner.prepend(combatNotices);
const battleSidebar = document.createElement("aside");
battleSidebar.className = "battle-sidebar";
battleSidebar.hidden = true;
battleSidebar.innerHTML =
  '<div id="minimap" role="img" aria-label="Battlefield minimap, turned to the way you face"></div><ol id="kill-feed" aria-label="Kill feed"></ol>';
// Profiling switches (npm run profile -- --ab ...): ?minimap=0 hides the
// turning minimap, ?minimap=round puts back the round clip-path frame,
// ?minimap=layer the rotor's own composited layer, ?minimap=nomask drops the
// frame's mask, ?hud=0
// hides every page layer over the 3D view. They isolate what the page's own
// layers cost the frame; normal play never sets them.
{
  const look = new URLSearchParams(location.search);
  if (look.get("minimap") === "0") document.documentElement.classList.add("profile-no-minimap");
  if (look.get("minimap") === "round") document.documentElement.classList.add("profile-round-minimap");
  if (look.get("minimap") === "layer") document.documentElement.classList.add("profile-layer-minimap");
  if (look.get("minimap") === "nomask") document.documentElement.classList.add("profile-nomask-minimap");
  if (look.get("hud") === "0") document.documentElement.classList.add("profile-no-hud");
}
const killNotice = document.createElement("div");
killNotice.className = "kill-notice";
killNotice.setAttribute("role", "status");
const boundaryNotice = document.createElement("div");
boundaryNotice.className = "boundary-warning";
boundaryNotice.setAttribute("role", "alert");
// Capture the flag's announcer line, across the upper middle of the screen.
const flagNotice = document.createElement("div");
flagNotice.className = "ctf-announcer";
flagNotice.setAttribute("role", "status");
const ctfAnnouncer = new CtfAnnouncer();
const reinforcementNotice = document.createElement("div");
reinforcementNotice.className = "reinforcement-notice";
reinforcementNotice.setAttribute("role", "status");
const reinforcementTallyBox = document.createElement("section");
reinforcementTallyBox.className = "reinforcement-box";
const spectateLabel = document.createElement("div");
spectateLabel.className = "spectate-label";
spectateLabel.setAttribute("role", "status");
// The comrade on screen while you wait, and a click towards the next or the last.
const spectator = new Spectator();
let spectateStep = 0;
// Where the round that killed you came from.
const killerPin = new KillerPin(el("hud"));
const valourView = new ValourView(el("hud"), columns);
const sectionView = new SectionView(el("hud"));
const holdView = new HoldView(el("hud"), columns.foot);
const flightHud = new FlightHud(el("hud"), columns);
const ironView = new IronView(el("hud"));
// What every soldier did this battle, for the honours at its end. Online the server keeps it.
const roundLedger = new RoundLedger();
// The men of his section who lived through his last battle (src/section-veterans.ts).
let veterans = readVeterans(saveStore.json(saveKeys.section)) ?? [];
/** At the end of a battle: who goes on to the next, kept and shown. */
function keepSection() {
  const men = training ? undefined : survivors(game, game.localPlayerId);
  if (!men) return "";
  veterans = men;
  saveStore.setJson(saveKeys.section, men);
  return sectionReturn(men);
}
let onlineHonours: RoundHonours | undefined;
const gasWarning = document.createElement("div");
gasWarning.className = "field-notice gas-warning";
gasWarning.setAttribute("role", "status");
const emptyFlameNotice = document.createElement("div");
emptyFlameNotice.className = "field-notice flame-warning";
emptyFlameNotice.setAttribute("role", "status");
// The periscope rifle's mirror shot away.
const periscopeNotice = document.createElement("div");
periscopeNotice.className = "periscope-notice";
periscopeNotice.setAttribute("role", "status");
let periscopeNoticeUntil = 0;
// A gunner's box filled your pouches (src/ammo-box.ts).
let resupplyNoticeUntil = 0,
  resupplyNoticeText = "";
// Each life's name and unit, shown for five seconds of match time as it deploys.
const identityNotice = document.createElement("div");
identityNotice.className = "identity-notice";
identityNotice.setAttribute("role", "status");
let identityNoticeUntil = 0,
  displayedIdentity = "";
// The banner for the guns, and the line for what is called out (src/app/hud.ts).
const artilleryBanner = document.createElement("div");
artilleryBanner.id = "artillery-banner";
artilleryBanner.hidden = true;
const artilleryStatus = document.createElement("div");
artilleryStatus.id = "artillery-status";
el("hud").append(battleSidebar);
columns.feedback.prepend(killNotice);
columns.prompts.append(periscopeNotice, artilleryStatus);
columns.foot.append(spectateLabel);
// Most urgent first: the column shows only the first two it has.
columns.news.append(boundaryNotice, gasWarning, reinforcementNotice, flagNotice, artilleryBanner, emptyFlameNotice, identityNotice);
const gasScreen = new GasScreen(el("hud")),
  minimapGas = new GasOverlay(),
  tacticalGas = new GasOverlay();
const gasAudio = new GasAudio(() => audio);
columns.news.before(reinforcementTallyBox);
const offensiveNotices = new OffensiveNotices();
const reinforcementNotices = new ReinforcementNotices(),
  teamName = (team: "blue" | "red") => factions[factionFor(map, team)].name;
const minimap = new Minimap(el("minimap")),
  killFeed = el("kill-feed");
let displayedFeed = "";
let displayedScoreboard = "";
const escapePause = new EscapePause();
let mouseCaptureNeeded = false,
  mouseCapturePending = false;
let renderer: Renderer,
  game: Game,
  paused = true,
  started = false,
  yaw = 0,
  pitch = 0,
  hitUntil = 0,
  damageUntil = 0,
  last = 0,
  accumulator = 0,
  uiTime = 0;
const keys = new Set<string>();
const crouchInput = new CrouchToggle();
const sprintInput = new SprintInput();
let settings = loadControls(saveStore);
// Accessibility settings (Controls): Reduce motion and flashes, and the HUD's text size.
let calm = false;
const deathcamAllowed = deathSequenceEnabled();
function applyAccessibility() {
  calm = calmMotion(settings);
  battleFxSettings.shake = settings.cameraShake && !calm;
  // The browser's own text size (its default font size, 16 px unless changed) scales the HUD too.
  const browserText = Math.min(2, Math.max(1, parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1));
  const scale = settings.hudScale * browserText;
  root.style.setProperty("--hud-scale", scale.toFixed(3));
  root.classList.toggle("hud-compact", compactHud(innerWidth, innerHeight, scale));
  root.classList.toggle("hud-large", settings.hudScale > 1);
  root.classList.toggle("team-shapes", settings.teamShapes);
  soundCues.enabled = settings.soundCues;
  audio?.mix({ battle: settings.battleVolume, ambience: settings.ambienceVolume, music: settings.musicVolume });
  if (!soundCues.enabled) soundCues.reset();
}
function persistSettings() {
  preferredFirstPerson = settings.firstPerson;
  applyAccessibility();
  sprintInput.reset();
  saveControls(settings, saveStore);
  updateControlHints();
  updateBriefControls();
  tacticalMap.setShortcut(keyLabel(settings.bindings.tactical));
  padPlay?.nameButtons();
}
let padPlay: PadPlay | undefined;
const controlsPanel = new ControlsPanel(settings, persistSettings);
forwardMenuWheel(el("menu"));
const isKey = (action: ControlAction, code: string) =>
  settings.bindings[action] === code || (settings.bindings[action] === "ShiftLeft" && code === "ShiftRight");
const held = (action: ControlAction) => [...keys].some((code) => isKey(action, code));
// Walking, or steering: the keys and the controller's stick together, -1 to 1.
const steer = () => {
  const within = (v: number) => Math.max(-1, Math.min(1, v));
  return {
    x: within(Number(held("right")) - Number(held("left")) + (padPlay?.move.x ?? 0)),
    z: within(Number(held("forward")) - Number(held("backward")) + (padPlay?.move.z ?? 0)),
  };
};
let hintSituation: HintSituation = { kind: "foot" },
  shownHintsKey = "";
function updateControlHints(situation = hintSituation) {
  hintSituation = situation;
  // The full list is for finding your feet: after that only the keys of the moment.
  const settled = trained || (started && game.tick > hudLayoutRules.keyListTicks);
  const hints = shownHints(controlHints(settings, situation), settled, !!mapTraits(map).practice),
    shown = JSON.stringify(hints);
  if (shown === shownHintsKey) return;
  shownHintsKey = shown;
  document.querySelector<HTMLElement>(".controls")!.hidden = !hints.length;
  // One span per hint so a wrapping bar never splits a key from its action.
  // Controls for the current kit or vehicle lead the bar in bold.
  document.querySelector(".controls")!.replaceChildren(
    ...hints.map(({ text, context }) => {
      const span = document.createElement(context ? "b" : "span");
      span.textContent = text;
      return span;
    }),
  );
  document.querySelector(".hint")!.innerHTML = `${keyLabel(settings.bindings.scoreboard)} · SCOREBOARD<br>${pauseName()} · PAUSE`;
}

// The last kit picked comes back on the next briefing: picking a map reloads the page.
const loadoutStorageKey = saveKeys.loadout;
const storedLoadout = saveStore.get(loadoutStorageKey);
let chosenLoadout: Loadout = (loadoutIds as string[]).includes(storedLoadout ?? "") ? (storedLoadout as Loadout) : "rifleman";
let loadoutPicker: LoadoutPicker | undefined;
const storedDifficulty = saveStore.get(saveKeys.difficulty);
let difficulty: Difficulty = (difficulties as string[]).includes(new URLSearchParams(location.search).get("difficulty") ?? "")
  ? (new URLSearchParams(location.search).get("difficulty") as Difficulty)
  : (difficulties as string[]).includes(storedDifficulty ?? "")
    ? (storedDifficulty as Difficulty)
    : "regular";
// Short text callouts from nearby friendly soldiers and enemy grenade warnings.
// When the ground last trembled under the player, before the mine.
let mineTrembled = 0;
let callout = "",
  calloutUntil = 0;
// The closing vignette and next breath of a player's bayonet charge.
const chargeVignette = el("charge-vignette");
// The marksman's telescope: the sight picture and the rifle's wander and breath.
const scopeSight = new ScopeSight(el("hud"));
// Field glasses (src/field-glasses.ts): their own key (N) raises and lowers them; Q is only the map.
const glassesView = new FieldGlassesView(el("hud"));
// Shell shock as felt (src/app/shell-shock-view.ts), updated each frame.
let shellShockView: ShellShockView | undefined;
let shockFrame: ShockFrame = { muffle: 0, knock: 0, yaw: 0, pitch: 0, grit: 0 };
let glasses = false,
  glassesRaise = 0,
  glassesKind: MapCall = "shell";
function canRaiseGlasses() {
  const p = game.localPlayer;
  return (
    started &&
    (!autoplay || reviewManual) &&
    // The guided training stations teach the map; free play has the glasses too,
    // and Basic training hands them over at the guns.
    (!training || training.free || !!training.basic?.glasses) &&
    p.hp > 0 &&
    !p.downed &&
    p.tank === undefined &&
    p.mountedGun === undefined &&
    !rideOf(game, p) &&
    (game.artillery.enabled || !!game.map.night)
  );
}
function lowerGlasses() {
  glasses = false;
}
el("reticle").after(scopeSight.root);
const scopeSteady = new ScopeSteady();
// Shown under the lens until the breath has been held once this visit.
let breathHintShown = true;
let inScope = false;
let scopedSince = 0;
// The player's own death (src/death-sequence.ts): the canvas loses colour and
// focus, a veil closes in from the edges, the heart slows and stops.
const deathVeil = el("death-veil");
let deathScreenFilter = "",
  deathVeilStyle = "",
  nextHeartbeat = 0;
function updateDeathScreen(now: number) {
  const frame = paused ? null : renderer.deathFrame,
    screen = deathScreen(frame);
  if (screen.filter !== deathScreenFilter) {
    renderer.canvas.style.filter = deathScreenFilter = screen.filter;
  }
  const veil = [screen.veil, screen.red, frame ? frame.card : 1].map((v) => v.toFixed(3));
  if (veil.join() !== deathVeilStyle) {
    deathVeilStyle = veil.join();
    deathVeil.style.setProperty("--death-dark", veil[0]);
    deathVeil.style.setProperty("--death-red", veil[1]);
    combatOverlay.style.setProperty("--death-card", veil[2]);
  }
  if (!frame) {
    nextHeartbeat = 0;
    return;
  }
  if (frame.landed) audio?.bodyFall();
  if (frame.heart > 0 && now >= nextHeartbeat) {
    audio?.heartbeat(0.22 + 0.12 * (1 - frame.heart / 120));
    nextHeartbeat = now + 60000 / frame.heart;
  } else if (frame.heart === 0) nextHeartbeat = Infinity;
}
let nextChargeBreath = 0;
const tacticalMap = new ArtilleryMap(
  () => game,
  (target, kind) => {
    if (kind === "flare") buttons.pendingFlare = target;
    else if (kind === "gas") buttons.pendingGas = target;
    else if (kind === "sos" || kind === "lift") buttons.pendingArtillery = { ...target, plan: kind };
    else buttons.pendingArtillery = kind === "shell" ? target : { ...target, shell: kind };
  },
  () => {
    const at = training?.artilleryTarget();
    return at
      ? {
          at,
          mode: training?.free ? undefined : training?.id === "gas" ? "gas" : "shell",
          gridExercise: !training?.free && training?.id === "artillery",
        }
      : undefined;
  },
  () => combatFeedback.marker(game),
);
let artilleryNotice = "",
  artilleryNoticeUntil = 0;
// The ready banner and the banner for a strike on its way (src/artillery-prompt.ts).
const artilleryWatch = new ArtilleryReadyWatch();
let shownBannerKey = "";
function showArtilleryBanner(banner: ArtilleryBanner | null) {
  const key = banner ? `${banner.tone}|${banner.title}|${banner.detail}` : "";
  if (key === shownBannerKey) return;
  const box = el("artillery-banner");
  // Restart the entrance only when a new kind of banner goes up.
  const fresh = !shownBannerKey || shownBannerKey.split("|")[0] !== banner?.tone;
  shownBannerKey = key;
  box.hidden = !banner;
  if (!banner) return;
  box.className = `banner-${banner.tone}`;
  if (fresh) {
    box.style.animation = "none";
    void box.offsetWidth;
    box.style.animation = "";
  }
  const title = document.createElement("strong"),
    detail = document.createElement("small");
  title.textContent = banner.title;
  detail.textContent = banner.detail;
  box.replaceChildren(title, detail);
}
let audio: BattleAudio | undefined;
const skyPlanes: Aircraft[] = [];
// Sounds shown on screen (Controls, src/sound-cues.ts): shells landing near you come from the audio's own plan.
const soundCues = new SoundCues();
const soundCueLayer = document.createElement("div");
soundCueLayer.id = "sound-cues";
soundCueLayer.setAttribute("aria-hidden", "true");
el("hud").append(soundCueLayer);
let shownSoundCues = "";
const battlefield = new BattlefieldFeedback((cue) => {
  audio?.play(cue);
  const landing = cue.kind === "incoming" ? cue.path?.at(-1)?.at : undefined;
  if (landing && game) soundCues.hear("shell", landing, game.localPlayer, performance.now());
});
function updateSoundCues(now: number) {
  const p = game.localPlayer,
    markup = soundCues.enabled && !paused && p.hp > 0 ? soundCues.html(p, yaw, now) : "";
  if (markup !== shownSoundCues) soundCueLayer.innerHTML = shownSoundCues = markup;
}
// After every binding applyAccessibility reads (audio, soundCues) exists.
applyAccessibility();
matchMedia?.("(prefers-reduced-motion: reduce)").addEventListener?.("change", applyAccessibility);
addEventListener("resize", applyAccessibility);
let audioVolume = 0.65;
let cameraReactions = true;
let recording: PlaytestRecorder | undefined;
let rawFrameMs = 0;
tacticalMap.decorate = (grid) => tacticalGas.update(game, grid);
const params = new URLSearchParams(location.search);
// The browser's storage through the save store (src/save-store.ts): never throws.
const browserStorage = saveStore;
let trained = trainingDone(browserStorage);
// The service record across battles (src/career.ts), in this browser only.
let career = loadRecord(browserStorage);
// A new soldier (or one enlisted before names) gets his drawn name kept now,
// so the next page load shows the same man.
if (!nameIsStored(browserStorage)) saveRecord(career, browserStorage);
{
  // A battle left unfinished last time goes on the record now.
  const settled = settleOpenBattle(career, browserStorage);
  if (settled !== career) {
    career = settled;
    saveRecord(career, browserStorage);
  }
}
const coopRoom = params.get("coop");
const coopMode = coopRoom !== null;
// A public battle (pb- room): strangers split between both sides, no leader.
const battleMode = coopRoom !== null && isBattleRoom(coopRoom);
const coopHud = coopMode ? new CoopHud(el("hud"), columns) : undefined;
const markHud = new MarkHud(el("hud"));
const loopback = location.hostname === "localhost" || location.hostname === "127.0.0.1";
// A local co-op review round (tools/coop-browser.mjs) plays against the local
// Worker even in a production build, which names the live one: on main the
// round otherwise knocked on bellummagnum.com, which turns 127.0.0.1 away.
const localCoopReview = loopback && params.has("coop") && params.has("coopReview");
const coopEndpoint = localCoopReview
  ? `http://${location.hostname}:8787`
  : import.meta.env.VITE_COOP_URL || (loopback ? `http://${location.hostname}:8787` : undefined);
// The shared Training Grounds board lives on the co-op Worker.
const leaderboard = new LeaderboardClient(coopEndpoint);
// So does the War Office tally of the whole war (src/war-tally.ts).
const warOffice = new TallyClient(coopEndpoint);
const coopReview = coopMode && loopback && params.has("coopReview");
const coopSmoke = coopReview && params.get("coopReview") === "smoke";
const bots = coopMode || params.get("bots") !== "0";
const autoplay = !coopMode && params.has("autoplay");
const demo = coopReview || (!coopMode && (params.has("demo") || autoplay));
// ?botdebug=1 in a solo game: the bot debug map and decision log (src/bot-debug.ts).
let botDebug: BotDebugView | undefined;
// The squad leader moved the squad here after a round: this page joins its
// seat on its own once the battlefield is built (followSquad).
// &join=1 (Raise squad, or Join on the open squads list) goes straight into
// the squad with the last kit used, the same way.
const squadNext = coopMode && params.has("squadNext");
const autoJoin = squadNext || (coopMode && params.has("join"));
// Deploy on the website (&play=1): the battle starts by itself, behind the
// loading cover, with the choices made there.
const deployed = !coopMode && params.has("play");
// The remembered "Open squad" choice.
const squadOpenKey = saveKeys.squadOpen;
// The players this page reported in a public battle this visit.
const coopReported = new Set<number>();
const coopSaluteVoices = new CoopVoices(),
  coopRallyVoices = new CoopVoices();
battlePerformance.enabled = params.has("perf") || params.has("playtest");
// A profile of this player's side of a live co-op match (src/coop/net-profile.ts):
// ?netprofile records from the first snapshot and saves at the final whistle;
// F9 starts or saves one in any co-op match. Built on first use only.
const netProfileAuto = coopMode && params.has("netprofile");
// &render=0 (the CI profile): draw a frame only every few seconds. A software
// GPU took 7 s a frame, and snapshots and inputs waited behind it, so the
// round trip and jitter it measured were the page's, not the network's.
const drawingOff = coopMode && params.get("render") === "0";
const perfAlwaysOn = battlePerformance.enabled;
let netProfile: NetProfileRecorder | undefined;
let coopRoomSetup: CoopSetup | undefined,
  coopRoomTeamSize = 0;
function startNetProfile() {
  if (!coopState.client || !renderer || netProfile?.recording) return;
  netProfile ??= new NetProfileRecorder(new FrameProfile(renderer.app, () => (started ? game.tick : 0)));
  battlePerformance.enabled = true;
  battlePerformance.reset();
  netProfile.start();
  coopState.client.probe = netProfile;
  coopHud?.recording(0);
}
function saveNetProfile(reason: string) {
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
// ?factions=anzac,ottoman (or =gallipoli) dresses both sides of any map in other armies.
if (!coopMode) Object.assign(factionOverride, parseFactionOverride(params.get("factions")));
const renderReview = autoplay && params.has("playtest") && params.has("renderReview");
// The player's soldiers on paper (src/soldier-record.ts): a fresh draw each
// page load, the same one for every screenshot of a render review.
const recordSeed = renderReview || params.has("record") ? Number(params.get("record")) || 1 : Math.floor(Math.random() * 1e6);
let matchSerial = 0,
  lives: SoldierIdentity[] = [];
// The player's own name (src/soldier-name.ts), kept in the service record.
// Render reviews draw a fresh man per life as before unless ?name=<seed>.
const reviewName = params.has("name") ? Number(params.get("name")) : undefined;
const ownName = () => (isNameSeed(reviewName) ? reviewName : renderReview || params.has("record") ? undefined : career.name);
const firstSoldier = () => soldierIdentity(map, playerSide(), recordSeed + matchSerial, 0, careerRank(), ownName());
// Graphics quality: ?quality= wins, then the stored choice, then Auto. Auto
// stores the level it settles on as "auto:<level>" so later visits start there.
const storedQuality = saveStore.get(qualityStorageKey);
let qualityChoice: QualityChoice = parseQuality(params.get("quality")) ?? parseQuality(storedQuality?.split(":")[0]) ?? "auto";
let autoQuality = new AutoQuality();
const settledQuality = storedQuality?.startsWith("auto:") ? parseQuality(storedQuality.slice(5)) : undefined;
if (qualityChoice === "auto" && settledQuality && settledQuality !== "auto") {
  autoQuality.quality = settledQuality;
  autoQuality.done = true;
}
let autoQualityStored = autoQuality.done;
const activeQuality = (): Quality => (qualityChoice === "auto" ? autoQuality.quality : qualityChoice);
const qualityLabel = (q: Quality) => q[0].toUpperCase() + q.slice(1);
const saveQuality = (value: string) => saveStore.set(qualityStorageKey, value);
let reviewFrames = 0;
// The briefing's warm-up (route graph, shaders) has finished: `npm run profile` waits for it.
let warmedUp = false;
let reviewManual = false;
// sectorRenderReview.film's still anchor (follow.fixed).
let filmAnchor: { x: number; z: number } | null = null;
const duration = Number(params.get("duration") ?? 480);
// The battlefield you last deployed to opens the next visit (main.ts start()).
const lastMap = saveStore.get(saveKeys.lastMap);
const requestedMap = params.get("map") ?? (params.has("mode") ? null : lastMap);
// Co-op fights on any battlefield but training; the room's first player picks it.
const coopMapFor = (id: unknown) => (isCoopMap(id) ? everyField.find((battlefield) => battlefield.id === id) : undefined);
const defaultCoopMap = fortVauxMap;
// A first visit lands on the Spring Offensive (Cody, 2026-12-07): the biggest
// battle, with the zero hour barrage and the match intro over it.
const chosenMap = coopMode
  ? (coopMapFor(requestedMap) ?? defaultCoopMap)
  : (everyField.find((battlefield) => battlefield.id === requestedMap) ?? springOffensiveMap);
// Lay the battlefield out in short slices before anything reads it, so the
// loading cover boot.ts or the website raised stays live meanwhile.
coverProgress(0.12, "Reading the map");
await prepareMap(
  chosenMap,
  params.has("loadTrace") ? { onSlowStep: (stage, ms) => console.info(`Slow map step: ${chosenMap.id} ${stage} ${ms.toFixed(0)} ms`) } : {},
);
// ?mode=ctf plays capture the flag on a map that lays it out, and
// ?mode=domination plain domination on a map that plans an attack
// (src/offensive.ts). Otherwise the map's own mode: attack and defend where it
// plans one, else domination.
const ctfMode = ctfOnly(chosenMap) || (params.get("mode") === "ctf" && supportsCtf(chosenMap));
const holdMode = params.get("mode") === "hold" && supportsHold(chosenMap);
const missionMode = (params.get("mode") === "mission" || !!mapTraits(chosenMap).missionOnly) && supportsMission(chosenMap);
const laidOut = ctfMode
  ? ctfMap(chosenMap)
  : missionMode
    ? missionMap(chosenMap)
    : holdMode
      ? holdMap(withLayoutPatch(chosenMap))
      : params.get("mode") === "domination"
        ? dominationMap(chosenMap)
        : chosenMap;
// The co-op room's mode this page plays (src/coop/protocol.ts CoopMode).
// A man under his parachute is turned to look back at what he has left, unless he looks elsewhere himself.
let chuteLook = 0,
  chuteView = false,
  seated = -1;
function turnToWatch(p: Soldier, dt: number) {
  // In an aeroplane his seat comes round with it, and he sees out of it with his own eyes.
  if (p.aloft) {
    if (intro) return;
    if (!preferredFirstPerson) {
      preferredFirstPerson = true;
      chuteView = true;
    }
    const own = game.mission?.planes?.find((q) => q.side === "ours");
    if (!own) return;
    const crew = game.mission?.air;
    if (crew) {
      // The pilot looks where he wants her to go, and leans on the rudder; the other man's seat comes round with her.
      const flies = p.id === crew.pilot,
        seat = p.id * 2 + Number(flies);
      if (seated !== seat) {
        yaw = own.yaw + (flies ? 0 : Math.PI);
        pitch = flies ? 0 : 0.05;
      } else if (flies) yaw += steer().x * 0.9 * dt;
      else yaw += own.turn * 30 * dt;
      seated = seat;
      return;
    }
    if (seated !== p.id) {
      // He takes his seat looking down over the side at his own men.
      const man = game.players.find((q) => !q.aloft && q.team === p.team && q.hp > 0);
      yaw = man ? Math.atan2(man.x - p.x, p.z - man.z) : own.yaw + Math.PI / 2;
      pitch = -0.4;
    } else yaw += own.turn * 30 * dt;
    seated = p.id;
    return;
  }
  seated = -1;
  const hung = p.chute === undefined ? -1 : (game.tick - p.chute) / 30;
  if (hung < 1 || hung > 3.2 || performance.now() - chuteLook < 1500) return;
  const ease = 1 - Math.exp(-dt * 3);
  yaw += angleDelta(yaw, Math.atan2(-p.x * 0.6, p.z)) * ease;
  pitch += (0.12 - pitch) * ease;
}
const pageCoopMode: CoopMode = ctfMode ? "ctf" : holdMode ? "hold" : missionMode ? "mission" : laidOut !== chosenMap ? "domination" : "map";
// With the battlefield's committed layout patch on top (src/map-layout-patch.ts),
// or with ?draft the map editor's draft kept in this browser (its Playtest):
// never in co-op, and never on the record.
const editorPatches = !coopMode && params.has("draft") ? editorDraft(chosenMap.id, saveStore) : undefined;
const map = (() => {
  if (!editorPatches) return withLayoutPatch(laidOut);
  try {
    return withLayoutPatch(laidOut, editorPatches);
  } catch (e) {
    console.warn("The editor draft doesn't fit this map; playing the game's layout", e);
    return withLayoutPatch(laidOut);
  }
})();
// A playtest says so, with the way back to the editor (the draft stays in this browser).
if (editorPatches) {
  const bar = document.createElement("div");
  bar.className = "editor-playtest-bar";
  bar.style.cssText =
    "position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:10000;padding:6px 14px;border-radius:6px;background:#152424e6;border:1px solid #efd07b;color:#edf0e7;font:600 13px Inter,Arial,sans-serif";
  bar.innerHTML = `Playtesting your editor draft · <a style="color:#efd07b" href="${publicAsset("map-editor/")}#${chosenMap.id}">Back to the editor</a>`;
  document.body.append(bar);
}
// The handshake's map revision, taken before the briefing's game touches the map.
if (coopMode) coopMapRevision(map);
const gameMode: GameMode = ctfMode ? "ctf" : holdMode ? "hold" : missionMode ? "mission" : map.offensive ? "offensive" : "domination";
const training = mapTraits(map).practice ? new TrainingSession() : undefined;
training?.startBasic();
// A solo battle's simulation runs in a worker and this page draws a copy fed
// from it, as a co-op page draws the server's (src/sim-worker/): on the T4
// profile it took Spring Offensive from 17 to 27 FPS (PR 578). ?simworker=0
// keeps it on the page. Training, the map editor's drafts, recordings, render
// reviews and the bot debugger reach into the battle itself, so they do too.
const simWorkers =
  !coopMode &&
  params.get("simworker") !== "0" &&
  typeof Worker === "function" &&
  isCoopMap(map.id) &&
  !training &&
  !editorPatches &&
  !renderReview &&
  !params.has("playtest") &&
  params.get("botdebug") !== "1"
    ? await import("./sim-worker/client")
    : undefined;
let simWorker: import("./sim-worker/client").SimWorkerClient | undefined;
// The worker's battle is built and this page's copy holds its state.
let simWorkerReady = false;
// Ticks between the state drawn from and the worker's last applied.
let simWorkerSpan = 1;
// Set once a worker has failed this page: every battle after runs on the page.
let simWorkerBroken = false;
// Solo battles step by half ticks too, for 60 a second as online (?solohz=30: whole ticks). An
// autoplaying soldier is a bot, and bots act on whole ticks.
const soloStepTicks = params.get("solohz") === "30" || autoplay ? 1 : 0.5;
// Ticks sent ahead of the last the page has drawn: past this the battle waits for the worker.
const simWorkerAhead = 4;
// Battles that go on the record: single-player battles a person fights, not
// training, co-op, demos or captures.
const careerCounts = !training && !coopMode && !demo && !params.has("playtest") && !editorPatches;
// Co-op battles go on the service record too, but never advance The War.
const serviceCounts = careerCounts || (coopMode && !training && !demo && !params.has("playtest"));
// Battles that add to the War Office tally; co-op rooms report from the Worker.
const tallyReports =
  !training &&
  !coopMode &&
  !editorPatches &&
  reportingAllowed({
    endpoint: coopEndpoint,
    hostname: location.hostname,
    pathname: location.pathname,
    search: location.search,
    webdriver: navigator.webdriver === true,
  });
// The briefing's War Office board; never in automated or review browsers.
const warOfficeBoard = boardAllowed({ endpoint: coopEndpoint, search: location.search, webdriver: navigator.webdriver === true });
let tallyReporter: TallyReporter | undefined;
let tallyAdded: TallyCounts | undefined;
if (tallyReports)
  addEventListener("pagehide", () => {
    try {
      tallyReporter?.flush(performance.now());
    } catch {
      /* best effort */
    }
  });
// Field reports (src/field-reports.ts): real players' script errors and how
// smoothly each battle ran, so hitches on machines we never see still reach us.
let gpuName: string | undefined;
function deviceGpu(): string {
  if (gpuName !== undefined || !renderer) return gpuName ?? "";
  try {
    const gl = (renderer.app.graphicsDevice as unknown as { gl?: WebGL2RenderingContext }).gl;
    const debug = gl?.getExtension("WEBGL_debug_renderer_info");
    gpuName = String((debug ? gl!.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl?.getParameter(gl.RENDERER)) ?? "").slice(0, 160);
  } catch {
    gpuName = "";
  }
  return gpuName;
}
const fieldReports = new FieldReporter(
  fieldReportsAllowed({
    endpoint: coopEndpoint,
    hostname: location.hostname,
    pathname: location.pathname,
    search: location.search,
    webdriver: navigator.webdriver === true,
  })
    ? beaconSender(coopEndpoint!)
    : undefined,
  () => ({
    build: (buildVersionLabel() || "dev").slice(0, 64),
    platform: platformOf(location.hostname, document.referrer),
    map: map.id.slice(0, 64),
    mode: (training ? `training-${training.id}` : gameMode).slice(0, 64),
    quality: String(activeQuality()).slice(0, 64),
    gpu: deviceGpu(),
    coop: coopMode,
    teamSize,
    dpr: Math.min(16, window.devicePixelRatio || 1),
    cores: Math.min(1024, navigator.hardwareConcurrency || 0),
    memory: Math.min(1024, (navigator as { deviceMemory?: number }).deviceMemory || 0),
  }),
);
fieldReports.install(window);
addEventListener("pagehide", () => fieldReports.endBattle());
const careerRank = () => (careerCounts ? rankFor(career.merit) : undefined);
// The side the player fights for, picked on the briefing and remembered per
// battlefield. Blue (the map's first army) is the default; training and
// demos keep it. In co-op the room's first player picks it for
// both seats, and the invite link (?side=) brings the teammate to it.
const sideStorageKey = saveKeys.side;
const sideChoosable = () => !training && !map.mission && (coopMode || !demo);
let chosenSide: "blue" | "red" = (() => {
  if (coopMode && params.has("side")) return params.get("side") === "red" ? "red" : "blue";
  try {
    return (JSON.parse(saveStore.getItem(sideStorageKey) ?? "{}") as Record<string, string>)[map.id] === "red" ? "red" : "blue";
  } catch {
    return "blue";
  }
})();
const playerSide = (): "blue" | "red" => map.mission?.team ?? holdSide(map) ?? (sideChoosable() ? chosenSide : "blue");
// A split squad (CoopSetup.versus): Players 2 and 4 fight the other side.
// The invite link carries it (?versus=1) like the side.
let pageVersus = battleMode || (coopMode && params.get("versus") === "1");
function saveSide(side: "blue" | "red") {
  return saveSideView(briefingHost, side);
}
// Two tiles, one per army; attack and defend names each side's role.
function sideChoiceHTML() {
  return sideChoiceHTMLView(briefingHost);
}
let woundedThisMatch = false;
// Team work this battle, for the service record's merit.
let teamworkThisMatch = { revives: 0, dressings: 0 };
// The player's own rank and earned kit on his model and cuff (src/personal-kit.ts).
// Training and demos wear the plain kit.
function wearEarnedKit(playerId = coopMode ? -1 : 0) {
  const on = serviceCounts && !training;
  personalKit.playerId = on ? playerId : -1;
  personalKit.rank = on ? rankFor(career.merit) : 0;
  personalKit.worn = on ? wornKit(career) : [];
  personalKit.ribbons = on ? ribbonViews(career).map((v) => v.stripes) : [];
}
wearEarnedKit();
// Earned kit taken off or put back on from the service record card.
document.addEventListener("click", (e) => {
  const button = (e.target as Element | null)?.closest?.<HTMLButtonElement>("button[data-kit]");
  if (!button) return;
  career = toggleKit(career, button.dataset.kit!);
  saveRecord(career, browserStorage);
  wearEarnedKit(personalKit.playerId === -1 ? undefined : personalKit.playerId);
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
function refreshSoldierName() {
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
root.classList.toggle("training-active", !!training);
let trainingReset = false;
let trainingDebriefOpen = false;
const trainingOverlay = document.createElement("aside");
trainingOverlay.id = "training-lesson";
trainingOverlay.hidden = true;
const trainingAction = document.createElement("aside");
trainingAction.id = "training-action";
trainingAction.hidden = true;
trainingAction.setAttribute("aria-live", "polite");
if (training) {
  root.append(trainingOverlay);
  columns.foot.prepend(trainingAction);
}
const trainingMarker = training ? new TrainingMarker(root) : undefined;
const basicView = training ? new BasicTrainingView(root) : undefined;
// The mouse turned the view this recently: the prompt's mouse lights up.
let lookedAt = 0;
// Tanks on the maps that have them: ?tanks=1 or 0 wins, then the briefing's last choice.
let tanksOn = params.has("tanks") ? params.get("tanks") !== "0" : params.get("tank") === "1" ? true : saveStore.flag(tankStorageKey, true);
// Rain on the maps that have weather: ?rain=1 or 0 wins, then the briefing's
// last choice; it rains by default.
let rainOn = params.has("rain") ? params.get("rain") !== "0" : saveStore.flag(rainStorageKey, true);
const requestedTeamSize = !coopMode && params.has("teamSize") ? Number(params.get("teamSize")) : undefined;
let preferredFirstPerson = params.has("view") ? params.get("view") === "first" : settings.firstPerson;
updateControlHints();
tacticalMap.setShortcut(keyLabel(settings.bindings.tactical));
const teamSize = coopMode ? coopTeamSize(map) : resolveTeamSize(map, requestedTeamSize);
function battlefieldChoices() {
  const choices = everyField.map((battlefield) => {
    if (battlefield.id === map.id) return battlefieldCard(battlefield);
    const query = new URLSearchParams({ map: battlefield.id, view: preferredFirstPerson ? "first" : "third" });
    // A co-op room's briefing offers every battlefield co-op plays, in the same room.
    if (coopMode) {
      if (!coopMapFor(battlefield.id)) return "";
      query.delete("view");
      query.set("coop", coopRoom!);
      for (const key of ["coopReview", "quality", "gpu"]) if (params.has(key)) query.set(key, params.get(key)!);
    }
    return battlefieldCard(battlefield, `?${query}`);
  });
  return `<nav class="map-choice" aria-label="Battlefield">${choices.join("")}</nav>`;
}
function updateBriefControls() {
  showMusic(settings.musicVolume);
  const menuKeys: Record<string, ControlAction> = {
    WASD: "forward",
    Shift: "sprint",
    T: "view",
    R: "reload",
    V: "melee",
    G: "grenade",
    C: "crouch",
    X: "prone",
    F: "smoke",
    Space: "mantle",
    Q: "tactical",
    Z: "whistle",
  };
  for (const paragraph of Array.from(el("menu").querySelectorAll(".brief p")).slice(1)) {
    const original = (paragraph as HTMLElement).dataset.original ?? paragraph.textContent!;
    (paragraph as HTMLElement).dataset.original = original;
    paragraph.textContent = original.replace(/\b(WASD|Shift|T|R|V|G|C|F|Space|Q|Z)\b/g, (token: string) =>
      token === "WASD" ? moveLabel(settings) : keyLabel(settings.bindings[menuKeys[token]]),
    );
  }
}
// In an aeroplane: the crew's marks and dials (src/flight/hud.ts), and the guns that answer to no soldier's shot.
let heardTick = -1;
function drawFlight(tick: number, dt: number) {
  const m = game.mission,
    p = game.localPlayer,
    up = !!m?.air && started;
  root.classList.toggle("flying", up);
  if (!m || !up) return flightHud.rest();
  if (game.tick !== heardTick) {
    const from = game.tick - heardTick > 10 ? game.tick - 1 : heardTick;
    heardTick = game.tick;
    if (audio && !paused) for (const cue of flightSounds(game, from, p)) audio.play(cue);
  }
  const key = keyOf;
  flightHud.draw({
    mission: m,
    id: p.id,
    tick,
    dt,
    project: (v) => renderer.project(v),
    eye: renderer.camera.getPosition(),
    forward: renderer.camera.forward,
    show: !paused && !intro,
    ammo: p.ammo,
    reserve: p.reserve,
    reloading: !!p.reloadAt,
    keys: {
      forward: key("forward"),
      backward: key("backward"),
      left: key("left"),
      right: key("right"),
      grenade: key("grenade"),
      interact: key("interact"),
      reload: key("reload"),
      view: key("view"),
      primary: key("primary"),
      sidearm: key("sidearm"),
    },
  });
}
const keyOf = (action: keyof typeof settings.bindings) => keyLabel(settings.bindings[action]);
function sound(freq: number, length = 0.08, volume = 0.04) {
  audio?.tone(freq, length, volume);
}
function clear() {
  keys.clear();
  sprintInput.reset();
  tacticalMap.close();
  buttons.fire = false;
  buttons.triggerDown = false;
  buttons.aim = false;
  buttons.reload = false;
  buttons.mantle = false;
  buttons.grenade = false;
  buttons.smoke = false;
  buttons.melee = false;
  buttons.whistle = buttons.order = buttons.kick = false;
  buttons.pendingArtillery = buttons.pendingGas = undefined;
  buttons.pendingMask = false;
  buttons.pendingEquip = undefined;
  buttons.kitCommand = undefined;
  buttons.placingGun = buttons.markingStrafe = buttons.pendingInteract = false;
  buttons.building = undefined;
  buttons.pendingRedeploy = false;
  buttons.pendingSalute = false;
  buttons.pendingRally = false;
  if (renderer) renderer.artilleryPreview = null;
}
function addLoadoutChoice(chosen: Loadout, caption: string) {
  // The loadout screen (src/loadout-picker.ts); a kit this army doesn't issue falls back to the rifle.
  const picker = (loadoutPicker = new LoadoutPicker({
    map,
    chosen,
    caption,
    tanksOn,
    faction: factionFor(map, started && game ? game.localPlayer.team : playerSide()),
  }));
  const slot = document.getElementById("kit-slot");
  if (slot) slot.replaceChildren(picker.element);
  else el("controls-settings").before(picker.element);
  picker.element.addEventListener("kitchange", updateDeploySummary);
  updateDeploySummary();
  return picker;
}
// The deploy bar names the battlefield and kit beside the Begin button.
function updateDeploySummary() {
  const summary = document.getElementById("deploy-summary");
  if (!summary) return;
  const kit = loadoutPicker?.element.isConnected ? loadoutPicker.selected : undefined;
  if (!kit) {
    summary.innerHTML = `<b>${map.name}</b>`;
    return;
  }
  const weapon = kit.carried ? kit.sidearm : kit.primary;
  const picture = kit.carried ? undefined : weaponPicture(weapon.kind, weapon.id, 150, 44, 1.95);
  summary.innerHTML = `${picture ? `<img src="${picture}" alt="">` : ""}<span><small>${map.name.toUpperCase()} · ${factions[factionFor(map, started && game ? game.localPlayer.team : playerSide())].name.toUpperCase()}</small><b>${kit.name} · ${kit.carried?.name ?? kit.primary.id}</b></span>`;
}
// A kit picked on the briefing or mid-match: it comes with the next life. In
// co-op the room decides (it refuses a kit the army doesn't issue there), so
// the next few inputs carry the choice; a paused page sends one at once.
function chooseKit(kit: Loadout) {
  chosenLoadout = kit;
  try {
    saveStore.setItem(loadoutStorageKey, kit);
  } catch {
    /* per-viewer convenience only */
  }
  if (!game) return;
  if (!coopMode) {
    game.selectLoadout(game.localPlayer, kit);
    simWorker?.send({ type: "loadout", kit });
    return;
  }
  if (!started || game.phase !== "playing") return;
  buttons.coopKitSends = 15;
  if (paused)
    coopState.client?.input({
      ...idle(),
      yaw,
      pitch,
      crouch: game.localPlayer.crouched,
      prone: game.localPlayer.prone,
      firstPerson: preferredFirstPerson,
      loadout: kit,
    });
}
// The co-op pause menu's kit screen: the same picker as the briefing, for this
// army and the room's tank setting.
function addCoopKitChoice() {
  const picker = addLoadoutChoice(chosenLoadout, "Changes apply on your next spawn");
  picker.setTanks(game.tanks.enabled);
  picker.onchange = () => chooseKit(picker.value);
}
// Public battles: the pause menu lists the other players to report (src/coop/fair-play.ts).
function reportList(seat: number) {
  const mine = game.players[seat]?.team;
  return reportListHTML(
    coopState.humans
      .filter((id) => id !== seat && game.players[id])
      .map((id) => ({ seat: id, name: `Player ${id + 1}`, side: game.players[id].team === mine ? "ally" : "enemy" })),
    coopReported,
  );
}
function bindReportList() {
  for (const button of Array.from(document.querySelectorAll<HTMLButtonElement>(".report-button")))
    button.onclick = () => {
      const seat = Number(button.dataset.seat),
        reason = button.dataset.reason;
      if (!isReportReason(reason) || !coopState.client?.report(seat, reason)) return;
      coopReported.add(seat);
      const row = button.closest("li");
      for (const b of Array.from(row?.querySelectorAll(".report-button") ?? [])) b.remove();
      row?.insertAdjacentHTML("beforeend", '<span class="report-done">Reported · thank you</span>');
    };
}
function menu(title: string, subtitle: string, button: string, action: () => void, extra = "") {
  return menuView(briefingHost, title, subtitle, button, action, extra);
}
function unpause() {
  controlsPanel.close();
  paused = false;
  last = performance.now();
  accumulator = 0;
  el("menu").classList.add("hidden");
}
// Phones and some embedded browsers have no Pointer Lock API at all.
const pointerLockSupported = "requestPointerLock" in Element.prototype;
function mouseCaptureFailed() {
  mouseCapturePending = false;
  if (trainingDebriefOpen) return;
  // Escape resumes immediately. A denied recapture must not pause it again;
  // wait for another fresh gameplay key/click instead of retrying on a timer.
  if (mouseCaptureNeeded && !paused) return;
  pause();
  el("menu").querySelector("p")!.textContent = pointerLockSupported
    ? "Mouse capture was denied. Click Resume to retry."
    : "This browser can't capture the mouse, so Bellum Magnum can't be played here. Open it in a desktop browser with a keyboard and mouse.";
}
function captureMouse() {
  if (mouseCapturePending) return;
  mouseCapturePending = true;
  try {
    const request = renderer.canvas.requestPointerLock();
    if (request) void request.catch(mouseCaptureFailed);
  } catch {
    mouseCaptureFailed();
  }
}
function resume(fromEscape = false) {
  if (trainingReset && started) {
    trainingReset = false;
    start();
    return;
  }
  audio ??= new BattleAudio();
  audio.volume(audioVolume);
  audio.mix({ battle: settings.battleVolume, ambience: settings.ambienceVolume, music: settings.musicVolume });
  audio.resume();
  // A controller plays without the mouse; a click on the battlefield still takes it.
  if (demo || fromEscape || pads.active) {
    mouseCaptureNeeded = !demo && !(pads.active && document.pointerLockElement === renderer.canvas);
    unpause();
    return;
  }
  mouseCaptureNeeded = false;
  if (document.pointerLockElement === renderer.canvas) unpause();
  else captureMouse();
}
function start(arrival?: TrainingArrival) {
  if (coopMode) {
    joinCoop();
    return;
  }
  if (!training && !coopMode && !demo)
    try {
      saveStore.setItem(saveKeys.lastMap, map.id);
    } catch {
      /* the next visit opens the default */
    }
  // Redeploying mid-battle leaves that battle: it goes on the record first.
  if (serviceCounts) {
    const settled = settleOpenBattle(career, browserStorage);
    if (settled !== career) {
      career = settled;
      saveRecord(career, browserStorage);
    }
  }
  const operationStart = battlePerformance.begin();
  // Walking input stays held as the next exercise is set up at the entrance.
  const walkingKeys = arrival
    ? [
        settings.bindings.forward,
        settings.bindings.backward,
        settings.bindings.left,
        settings.bindings.right,
        settings.bindings.sprint,
      ].filter((key) => keys.has(key))
    : [];
  trainingReset = false;
  trainingDebriefOpen = false;
  recording?.dispose();
  recording = undefined;
  game = new Game(
    new ListenedCollision(map, [renderer]),
    training ? true : bots,
    Math.round((Number.isFinite(duration) && duration > 0 ? duration : 480) * 30),
    12345,
    training?.basic ? { difficulty: "recruit" } : training ? undefined : { difficulty },
    {
      map,
      teamSize: training?.basic ? basicTeamSize : training ? 4 : teamSize,
      humanPlayerIds: autoplay && !training && !map.mission ? [] : [0],
      humanTeam: playerSide(),
      ambientArtillery: training ? false : undefined,
      tanks: training ? training.id === "tank" : tanksOn,
      rain: !training && rainOn,
      zeroHour: params.get("zerohour") !== "0",
      standTo: introWanted() ? standToSeconds(map, introShort()) * 30 : 0,
      // Scripted reviews assert deaths; the wounded/stretcher hooks set downs by hand.
      wounds: renderReview ? false : undefined,
    },
  );
  game.selectLoadout(game.localPlayer, chosenLoadout);
  startSimWorker();
  if (training) training.bestSplits = bestSplits(browserStorage);
  training?.begin(game, arrival);
  tallyReporter?.flush(performance.now());
  tallyReporter = tallyReports ? new TallyReporter((batch) => warOffice.send(batch), performance.now()) : undefined;
  tallyAdded = undefined;
  countStart();
  presentMatch(operationStart, walkingKeys);
}
// The battle just built on the page, built again in the worker that will run it.
function startSimWorker() {
  simWorker?.dispose();
  simWorker = undefined;
  simWorkerReady = false;
  if (!simWorkers || simWorkerBroken || !isCoopMap(map.id)) return;
  let client: import("./sim-worker/client").SimWorkerClient;
  try {
    client = new simWorkers.SimWorkerClient();
  } catch (error) {
    console.warn("No simulation worker; the battle runs on the page", error);
    return;
  }
  const battle = game;
  simWorker = client;
  void client
    .start({
      map: map.id,
      mode: pageCoopMode,
      revision: coopMapRevision(map),
      bots,
      durationTicks: Math.round((Number.isFinite(duration) && duration > 0 ? duration : 480) * 30),
      seed: 12345,
      botSettings: { difficulty },
      teamSize,
      humanPlayerIds: autoplay && !map.mission ? [] : [0],
      humanTeam: playerSide(),
      tanks: tanksOn,
      rain: rainOn,
      zeroHour: params.get("zerohour") !== "0",
      standTo: game.standTo,
      loadout: chosenLoadout,
      tank: params.get("tank") === "1" && !autoplay,
      navigationMs: navigationFrameMs,
      stepTicks: soloStepTicks,
    })
    .then((ready) => {
      if (simWorker !== client || game !== battle) return;
      if (typeof ready === "string") {
        console.warn(`The simulation worker can't run this battle (${ready}); it runs on the page`);
        client.dispose();
        simWorker = undefined;
        return;
      }
      simWorkers.applySimResult(game, ready);
      simWorkerReady = true;
    });
}
// A worker that failed or went quiet would hold the battle frozen for good
// (Safari, 2026-12-19: the countdown stuck at 3). The battle starts again,
// run on this page, and a field report says why.
function checkSimWorker(now: number) {
  const trouble = simWorker?.trouble(now);
  if (!trouble || !simWorker) return;
  console.error(`Simulation worker gave out (${trouble}); the battle starts again on the page`);
  fieldReports.error(Error(`Simulation worker: ${trouble}`.slice(0, 300)), "sim-worker");
  simWorkerBroken = true;
  simWorker.dispose();
  simWorker = undefined;
  simWorkerReady = false;
  // After this frame, which still holds the old battle's soldiers.
  queueMicrotask(() => {
    if (started && game.phase === "playing") start();
  });
}
// The worker's batches the screen has come to, applied to this page's copy as a tick of its own is.
function applySimWorker(dt: number) {
  checkSimWorker(performance.now());
  if (!simWorker || !simWorkerReady || !simWorkers) return;
  simWorker.playout.advance(dt);
  for (let result = simWorker.next(game.tick); result; result = simWorker.next(game.tick)) {
    renderer.remember(game);
    simWorkerSpan = result.tick - game.tick;
    const simStart = battlePerformance.begin();
    simWorkers.applySimResult(game, result);
    battlePerformance.end("simulation", simStart);
    settleTick();
  }
}
// Play counts (src/analytics.ts): each deployed battle, and each training
// lesson once per visit, since lessons restart on every retry.
const countedLessons = new Set<string>();
function countStart() {
  if (training) {
    const lesson = training.basic ? "basic" : training.id;
    if (!countedLessons.has(lesson)) countEvent(eventName("training", lesson));
    countedLessons.add(lesson);
  } else countEvent(eventName("match", map.id, gameMode));
}
function presentMatch(operationStart: number | undefined, walkingKeys: readonly string[]) {
  lives = training ? [] : [soldierIdentity(map, game.localPlayer.team, recordSeed + matchSerial++, 0, careerRank(), ownName())];
  seated = -1;
  if (chuteView) preferredFirstPerson = settings.firstPerson;
  chuteView = false;
  beginIntro();
  woundedThisMatch = false;
  teamworkThisMatch = { revives: 0, dressings: 0 };
  wearEarnedKit(game.localPlayerId);
  battleStartTick = game.tick;
  openBattleNoted = -Infinity;
  identityNoticeUntil = game.tick + 150;
  if (!coopMode && !simWorker && (bots || training)) {
    prepareNavigation(game.map);
    warmTankRoutes(game);
  }
  renderer.reset(game);
  battlefield.reset(game);
  combatFeedback.reset();
  roundLedger.reset();
  onlineHonours = undefined;
  tankHits.reset();
  tankHit = undefined;
  ctfAnnouncer.reset();
  reinforcementNotices.reset();
  offensiveNotices.reset();
  displayedScoreboard = "";
  el("scoreboard").replaceChildren();
  audio ??= new BattleAudio();
  audio.reset();
  audio.volume(audioVolume);
  audio.mix({ battle: settings.battleVolume, ambience: settings.ambienceVolume, music: settings.musicVolume });
  audio.rain(game.rain, rainIntensity(0));
  // The weapon sound bank renders in a worker: the battle's own guns first.
  {
    const own = game.localPlayer.weaponId,
      ids = [own, ...game.players.map((q) => q.weaponId)];
    void audio.prepare(
      mapSpace(game.map),
      [...new Set(ids)],
      [...new Set(ids.map((id) => Number(shotVoice(id).toFixed(2))))],
      scored() ? factionFor(game.map, game.localPlayer.team) : undefined,
    );
  }
  if (!coopMode && params.has("playtest"))
    recording = new PlaytestRecorder(
      renderer.canvas,
      // The render review ends its own recording with finish(). A wall-clock limit
      // there would publish the log early whenever a slow renderer took its time.
      renderReview ? Infinity : Math.max(5, Math.min(120, Number(params.get("clip") ?? 60) || 60)),
      params.get("video") !== "0",
      audio.capture.stream,
    );
  yaw = game.localPlayer.yaw;
  pitch = game.localPlayer.pitch;
  battlePerformance.reset(operationStart);
  started = true;
  fieldReports.beginBattle();
  hitUntil = damageUntil = 0;
  artilleryNotice = "";
  artilleryNoticeUntil = 0;
  artilleryWatch.reset();
  valourView.reset();
  showArtilleryBanner(null);
  callout = "";
  calloutUntil = 0;
  crouchInput.reset();
  clear();
  for (const key of walkingKeys) keys.add(key);
  resume(coopMode);
  sound(500, 0.3);
  liftCover();
}
// The match intro (src/match-intro.ts): the title card, the flight along the
// objectives, the drop into your soldier's eyes and the count to the whistle.
// Scripted runs (reviews, demos, profiles, captures) and Training go without;
// ?intro=0 turns it off and ?intro=1 forces it on a scripted run.
let intro: MatchIntro | undefined;
let introCountShown = -1;
function introWanted() {
  if (training) return false;
  if (params.get("intro") === "0") return false;
  if (params.get("intro") === "1") return true;
  return !(renderReview || autoplay || demo || params.has("playtest") || params.has("profile"));
}
// A battlefield fought often gets the short intro: title card, push in, drop.
// Co-op keeps the whole flight, which every player in the squad sees together.
function introShort() {
  if (coopMode || params.get("intro") === "full") return false;
  return career.log.filter((entry) => entry.map === map.id).length >= introRules.shortAfter;
}
let introFlare: { t: number; x: number; z: number } | null = null;
function beginIntro() {
  endIntro(false);
  if (!introWanted()) return;
  const plan = planIntro(game, game.localPlayer.team, { short: introShort() });
  // In co-op the server holds the start only where a zero hour does.
  if (plan.length <= 0 || (coopMode && !plan.zeroHour && game.standTo <= game.tick)) return;
  // A player who arrives late finds it over.
  if (game.tick / 30 >= plan.dropAt) return;
  const area = playArea(game.map);
  intro = new MatchIntro(
    plan,
    {
      ground: (x, z) => (game.map.sky ? Number.NaN : groundHeight(x, z, game.map)),
      ray: (a, b) => renderer.ray(a, b),
      extent: { x: area.width / 2, z: area.depth / 2 },
      enclosed: !!game.map.fort,
    },
    !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  introCountShown = -1;
  // The drop ends looking out at the objective, not at the trench wall.
  if (!coopMode || game.standingTo) {
    yaw = game.localPlayer.yaw = facingYaw(game, game.localPlayer.team, game.localPlayer);
    pitch = game.localPlayer.pitch = 0;
  }
  // The whole camera path is worked out now, once, not on the first frame.
  intro.shot(intro.time(game.tick / 30), introHome());
  const soldier = lives.at(-1),
    root = el("intro");
  root.innerHTML =
    `<div class="intro-bars" aria-hidden="true"></div>` +
    `<div class="intro-title" role="status">${introTitleHTML(plan, soldier && { title: soldierTitle(soldier), unit: soldierUnit(soldier) })}</div>` +
    `<div class="intro-label" aria-hidden="true"></div>` +
    `<div class="intro-orders"><small>${plan.attacking === false ? "YOUR ORDERS · DEFEND" : "YOUR ORDERS"}</small><span>${introText(plan.orders)}</span></div>` +
    `<div class="intro-count" aria-live="polite"></div>` +
    `<div class="intro-skip">ANY KEY · SKIP</div>`;
  // Fort Vaux: the plan inks itself in.
  if (plan.signature.plan) root.insertAdjacentHTML("beforeend", fortPlanSVG(game.map, game.sectors, game.localPlayer.team));
  // Night: a star shell over no man's land as the camera crosses it. It is
  // the simulation's own flare, so only where this page runs the battle.
  introFlare = !coopMode ? intro.flare(introHome()) : null;
  root.dataset.stage = "title";
  root.classList.toggle("short", plan.short);
  root.classList.remove("skipped");
  root.hidden = false;
  document.body.classList.add("intro-on");
  // The title card names the soldier; the deploy notice waits for the hand-over.
  identityNoticeUntil = 0;
}
function endIntro(handOver: boolean) {
  if (!intro) return;
  const plan = intro.plan;
  intro = undefined;
  renderer.filmCamera = null;
  const root = el("intro");
  root.hidden = true;
  root.replaceChildren();
  document.body.classList.remove("intro-on");
  if (!handOver) return;
  identityNoticeUntil = game.tick + 150;
  // Where no zero hour blows it, the whistle is your own officer's, and
  // your side goes with a yell (wordless, as every call in the game).
  if (!plan.zeroHour && audio) {
    playWhistle(audio, null);
    window.setTimeout(() => audio && playChargeYell(audio, null, 6, 0.035), 800);
  }
}
// Jumps the intro to the drop; a solo match's stand to ends with it.
function skipIntro() {
  if (!intro || paused) return false;
  const left = intro.skip(game.tick / 30);
  if (!left) return false;
  if (!coopMode && game.standingTo) {
    game.shortenStandTo(left * 30);
    simWorker?.send({ type: "shortenStandTo", ticks: left * 30 });
    // The intro's star shell goes out with the stand to.
    for (const f of game.flares.flares) f.endsAt = Math.min(f.endsAt, game.standTo);
  }
  const root = el("intro");
  root.classList.remove("skipped");
  void root.offsetWidth;
  root.classList.add("skipped");
  return true;
}
// Local development only: the match clock, for scripted captures of the intro.
// The pre-deploy playable check (tools/playable-check.mjs) reads the match's
// clock in the production build it drives; only a driven browser gets it.
if (import.meta.env.DEV || navigator.webdriver)
  Object.assign(window, {
    __matchState: () => ({
      started,
      tick: started ? game.tick : -1,
      standTo: started ? game.standTo : 0,
      phase: started ? game.phase : "",
      worker: !!simWorker && simWorkerReady,
      workerGaveOut: simWorkerBroken,
      inFlight: simWorker?.inFlight ?? 0,
      paused,
      frames: reviewFrames,
    }),
  });
if (import.meta.env.DEV)
  Object.assign(window, {
    __matchTick: () => (started ? game.tick : -1),
    __introShot: () => (intro && renderer?.filmCamera ? { ...renderer.filmCamera } : null),
  });
// The player's own view at the hand-over, where the drop ends.
function introHome(): IntroHome {
  const p = game.localPlayer;
  return { eye: { x: p.x, y: p.y + eyeHeightOf(p), z: p.z }, yaw, pitch, firstPerson: preferredFirstPerson };
}
// The intro's hold on the controls: idle, with the look free, until the count ends.
function introHolds() {
  return (!!intro && !intro.done(intro.time(game.tick / 30))) || game.standingTo;
}
function introCamera(drawTick: number) {
  if (!intro) return;
  const t = intro.time(drawTick / 30);
  if (intro.done(t) && !game.standingTo) {
    endIntro(true);
    return;
  }
  renderer.filmCamera = intro.shot(t, introHome());
}
function introOverlay(drawTick: number) {
  if (!intro) return;
  const t = intro.time(drawTick / 30),
    root = el("intro"),
    plan = intro.plan;
  if (introFlare && t >= introFlare.t && t < plan.dropAt) {
    const burst = Math.ceil(game.tick) + 20,
      lit = Math.min(flareRules.burnTicks, game.standTo - burst - 15);
    if (!game.standingTo || lit > 90) {
      const flare = {
        team: game.localPlayer.team,
        actor: game.localPlayerId,
        x: introFlare.x,
        z: introFlare.z,
        heading: Math.PI / 2,
        burstAt: burst,
        endsAt: burst + (game.standingTo ? lit : flareRules.burnTicks),
      };
      game.flares.flares.push({ id: ++game.flares.sequence, ...flare });
      simWorker?.send({ type: "flare", flare });
    }
    introFlare = null;
  }
  root.dataset.stage = t < introRules.title ? "title" : t < plan.dropAt ? "fly" : "drop";
  const label = root.querySelector<HTMLElement>(".intro-label")!,
    naming = intro.naming(t);
  const point = naming && intro.stopPoint(naming.index),
    at = point && renderer.project(point);
  if (naming && at && at.z > 0) {
    if (label.dataset.index !== String(naming.index)) {
      label.dataset.index = String(naming.index);
      label.className = `intro-label ${naming.stop.side}`;
      const note =
        naming.stop.note ??
        (naming.stop.side === "ours" ? "HELD BY YOUR SIDE" : naming.stop.side === "theirs" ? "HELD BY THE ENEMY" : "OPEN GROUND");
      label.innerHTML = `<div class="intro-tag"><b>${introText(naming.stop.label)}</b><small>${introText(note)}</small></div>`;
      label.classList.toggle("landmark", !!naming.stop.note);
    }
    label.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    label.style.opacity = naming.alpha.toFixed(2);
  } else label.style.opacity = "0";
  const count = Math.max(intro.count(t), game.standingTo && intro.done(t) ? Math.ceil((game.standTo - drawTick) / 30) : 0);
  if (count !== introCountShown) {
    introCountShown = count;
    const call = plan.zeroHour ? (plan.attacking ? "ZERO HOUR" : "STAND TO") : "TO THE WHISTLE";
    root.querySelector(".intro-count")!.innerHTML = count ? `<b>${count}</b><small>${call}</small>` : "";
  }
}
// An invite opened without the battlefield and side (an older link), or with
// others, follows the room as soon as the briefing shows, before anyone picks
// a kit. A refused join that names the room's setup does the same (joinCoop).
let followedRoom = false;
function followCoopRoom(room: string) {
  return followCoopRoomView(briefingHost, room);
}
// A room that already has soldiers fights at the difficulty its first one chose.
let coopRoomDifficulty: Difficulty | undefined;
function fixCoopDifficulty(room: Difficulty) {
  return fixCoopDifficultyView(briefingHost, room);
}
function difficultyOptionsHTML() {
  return difficultyOptionsHTMLView(briefingHost);
}
/** The setup this page joins with: its briefing's choices, or a public battle's own. */
function pageCoopSetup(): CoopSetup {
  return battleMode
    ? battleSetup(map.id as CoopMapId, playerSide())
    : coopSetup(map.id as CoopMapId, tanksOn, rainOn, playerSide(), difficulty, pageCoopMode, pageVersus);
}
function openCoopSetup(mapId: string, side: "blue" | "red", message: string, mode: CoopMode = "map", versus = false) {
  const status = document.getElementById("coop-status");
  if (status) status.textContent = message;
  const next = new URLSearchParams(params);
  next.set("map", mapId);
  next.set("side", side);
  if (mode === "map") next.delete("mode");
  else next.set("mode", mode);
  if (versus) next.set("versus", "1");
  else next.delete("versus");
  leaveFor(next, "Joining your squad at", true);
}
// Another battlefield is another page (this file's state is one battle's).
// The loading cover goes up first and the next page raises it again at once,
// so the click shows a loading screen, never a frozen or blank page.
function leaveFor(query: URLSearchParams, eyebrow: string, replace = false) {
  const field = fieldById(query.get("map"));
  if (field) raiseCover(coverCard(eyebrow, field));
  const go = () => (replace ? location.replace(`?${query}`) : location.assign(`?${query}`));
  requestAnimationFrame(() => setTimeout(go));
}
// Off to the website: its home, or the page of what was being played.
const headquarters = () => import.meta.env.BASE_URL + (battleMode ? "pvp/" : coopMode ? "co-op/" : "");
function bindCoopInvite(room: string) {
  return bindCoopInviteView(briefingHost, room);
}
function joinCoop() {
  return joinCoopView(coopSessionHost);
}
function showCoopDebrief() {
  if (netProfileAuto) saveNetProfile("final whistle");
  paused = true;
  clear();
  document.exitPointerLock();
  const result = game.winner === "draw" ? "Draw" : game.winner === game.localPlayer.team ? "Victory" : "Defeat";
  const entry = serviceEntry(result);
  const told = game.mission && missionReturn(game);
  const score = `${ownThenEnemy(game)
    .map((team) => `${factions[factionFor(map, team)].name} ${game.scores[team]}`)
    .join(" / ")}`;
  // The muster leads, so who's ready and what's next read first; the
  // round's returns and scoreboard follow.
  menu(
    told?.title ?? (game.hold ? holdHeadline(game) : result),
    told?.subtitle ?? `Operation complete · ${game.hold ? holdSummary(game) : score}`,
    told ? "Ready to go again" : "Ready for rematch",
    () => {},
    musterHTML("coop-rematch-status") +
      (told?.html ?? holdRunReport()) +
      (onlineHonours ? honoursHTML(game, onlineHonours) : "") +
      keepSection() +
      entry +
      (lives.length ? casualtyReturn(game, lives) : "") +
      table(),
  );
  addLoadoutChoice(chosenLoadout, "Choose your kit for the next round");
  el("coop-muster").after(el("kit-slot"));
  el("coop-rematch-status").textContent = "Waiting for the rematch lobby…";
  (el("primary") as HTMLButtonElement).disabled = true;
  bindMuster();
}
// The muster in the briefing: once a page has joined the squad (before the
// first round), and on a page the squad moved to between rounds (the last
// round was fought elsewhere, so there is nothing of it to show).
function showBriefingMuster(phase: "muster" | "rematch") {
  return showBriefingMusterView(coopSessionHost, phase);
}
function bindMuster() {
  const leave = document.createElement("button");
  leave.className = "secondary";
  leave.id = "leave-room";
  leave.textContent = "Leave squad";
  el("coop-muster").append(leave);
  leave.onclick = () => {
    coopState.client?.leave();
    location.assign(headquarters());
  };
  // The invite brings a friend to this squad, battlefield, side and mode.
  const link = () => {
    const invite = new URL(location.origin);
    invite.pathname = location.pathname;
    invite.searchParams.set("coop", coopRoom!);
    const setup = musterLast?.setup;
    invite.searchParams.set("map", setup?.map ?? map.id);
    invite.searchParams.set("side", setup?.side ?? playerSide());
    if (setup && setup.mode !== "map") invite.searchParams.set("mode", setup.mode);
    if (setup?.versus) invite.searchParams.set("versus", "1");
    // A squad's invite opens the co-op page, which says who is asking and lets
    // the friend pick a kit; other rooms are joined on the spot.
    if (!isSquadRoom(coopRoom!)) invite.searchParams.set("join", "1");
    return invite.href;
  };
  const copy = el("muster-invite") as HTMLButtonElement,
    field = el("muster-invite-url") as HTMLInputElement,
    said = el("muster-invite-status");
  copy.onclick = async () => {
    field.value = link();
    try {
      await navigator.clipboard.writeText(field.value);
      field.hidden = true;
      said.textContent = "Invite link copied.";
    } catch {
      field.hidden = false;
      field.focus();
      field.select();
      said.textContent = "Copy the selected link to share it.";
    }
  };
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
// A kit's name in this army.
function musterKitName(kit: Loadout | null | undefined) {
  return musterKitNameView(coopSessionHost, kit);
}
// The modes a battlefield plays in co-op, its own first (src/ctf-hud.ts modeChoice offers the same).
function coopModesFor(mapId: string): { id: CoopMode; label: string }[] {
  const battlefield = coopMapFor(mapId)!;
  if (ctfOnly(battlefield)) return [{ id: "map" as const, label: "Capture the flag" }];
  return [
    { id: "map" as const, label: battlefield.offensive ? "Attack and defend" : "Domination" },
    ...(battlefield.offensive ? [{ id: "domination" as const, label: "Domination" }] : []),
    ...(supportsMission(battlefield) ? [{ id: "mission" as const, label: `Mission: ${missionBriefs[missionOf(battlefield)!].name}` }] : []),
    ...(supportsCtf(battlefield) ? [{ id: "ctf" as const, label: "Capture the flag" }] : []),
  ];
}
let musterMapList: MusterMap[] | undefined;
const musterMaps = () =>
  (musterMapList ??= coopFields().map((m) => {
    const battlefield = coopMapFor(m.id)!;
    return { ...m, size: coopTeamSize(battlefield), tanks: supportsTanks(battlefield), rain: supportsRain(battlefield) };
  }));
let musterLast: MusterView | undefined,
  nextPicking = false;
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
// Basic training is over: the report card, and a posting to a first battle.
function showBasicReport(session: TrainingSession, basic: BasicTraining) {
  trainingDebriefOpen = paused = true;
  mouseCaptureNeeded = mouseCapturePending = false;
  clear();
  if (document.pointerLockElement) document.exitPointerLock();
  markTrainingDone(browserStorage);
  trained = true;
  countEvent(eventName("training", "basic-passed"));
  const overlay = el("menu");
  overlay.innerHTML = basicReportHTML(basic.report, battlefieldChoices());
  overlay.classList.remove("hidden");
  el("basic-report-title").focus();
  [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => sound(f, 0.18, 0.05), 250 + i * 150));
  // The battle opens with the kit the sergeant picked.
  el("basic-report-go").onclick = () => {
    try {
      saveStore.setItem(loadoutStorageKey, recommendKit(basic.report).kit);
    } catch {
      /* the default kit */
    }
  };
  const again = (id: string, choose: () => void) => {
    el(id).onclick = () => {
      choose();
      start();
    };
  };
  again("basic-report-again", () => session.startBasic());
  again("basic-report-trial", () => session.restartCourse());
  again("basic-report-practice", () => {
    session.practice = true;
    session.lesson = 0;
  });
}
// The noises Basic training asked for this tick.
function playBasicSounds(basic: BasicTraining) {
  for (const cue of basic.sounds.splice(0)) {
    if (cue === "step") sound(988, 0.1, 0.045);
    else if (cue === "act") [659, 880].forEach((f, i) => setTimeout(() => sound(f, 0.14, 0.045), i * 130));
    else if (cue === "raise") sound(210, 0.05, 0.05);
    else if (cue === "fell") [340, 170].forEach((f, i) => setTimeout(() => sound(f, 0.05, 0.07), i * 55));
    else if (cue === "tock") sound(620, 0.03, 0.03);
    else if (cue === "whistle") audio && playWhistle(audio, null);
    else if (cue === "alarm") gasAudio.gong(1);
    else battlefield.coopVoice(game, sergeantId, "on-me");
  }
}
function showTrainingDebrief(session: TrainingSession) {
  trainingDebriefOpen = paused = true;
  mouseCaptureNeeded = mouseCapturePending = false;
  audio?.pause();
  clear();
  if (document.pointerLockElement) document.exitPointerLock();

  const title = session.completed === trainingStations.length ? "Training complete" : "Final exercise complete";
  if (session.completed === trainingStations.length) {
    markTrainingDone(browserStorage);
    trained = true;
  }
  const result = session.trialResult;
  session.trialResult = undefined;
  let trial = "";
  if (result !== undefined) {
    const previousSplits = bestSplits(browserStorage);
    const saved = recordTrialTime(result.ticks, browserStorage, new Date(), result.splits);
    trial = trialResultHTML(result, saved, previousSplits, leaderboard.available, boardName(career.name));
    // A short bugle-like rise for a medal, a low note without one.
    const medal = medalFor(result.ticks);
    if (medal?.id === "gold") {
      const award = awardCourseGold(career);
      if (award.unlocked) {
        career = award.record;
        saveRecord(career, browserStorage);
        viewInsignia.crossedRifles = 1;
        trial += courseGoldHTML();
      }
    }
    const notes = medal?.id === "gold" ? [523, 659, 784, 1047] : medal?.id === "silver" ? [523, 659, 784] : medal ? [523, 659] : [330];
    notes.forEach((f, i) => setTimeout(() => sound(f, 0.16, 0.05), 350 + i * 140));
  }
  const overlay = el("menu");
  overlay.innerHTML = `<section class="panel training-debrief" aria-labelledby="training-debrief-title">
    <h1 id="training-debrief-title" tabindex="-1">${title}</h1>
    <p>Flag C secured. ${session.completed} of ${trainingStations.length} exercises completed.${result === undefined ? " Run the whole course from the start, without skipping exercises, to set a time." : ""}</p>
    ${trial}
    <div class="training-actions">
      <button id="training-debrief-trial" class="secondary">Run the timed course</button>
      <button id="training-debrief-replay" class="secondary">Replay final exercise</button>
      <button id="training-debrief-practice" class="secondary">Free Practice</button>
    </div>
    <details class="training-settings"><summary>Choose a battlefield</summary>${battlefieldChoices()}</details>
  </section>`;
  overlay.classList.remove("hidden");
  el("training-debrief-title").focus();
  el("training-debrief-trial").onclick = () => {
    session.restartCourse();
    start();
  };
  if (result !== undefined && leaderboard.available) {
    const board = el("leaderboard-board"),
      form = el("leaderboard-form") as HTMLFormElement;
    const post = el("leaderboard-post") as HTMLButtonElement;
    const player = leaderboardPlayer(browserStorage);
    const show = (reply: BoardReply) => {
      board.innerHTML = onlineBoardHTML(reply, boardName(career.name));
    };
    const fail = (e: unknown) => {
      board.innerHTML = `<small class="leaderboard-error">${String(e instanceof Error ? e.message : e).replace(/[<>&]/g, "")}</small>`;
    };
    leaderboard.top(player).then(show, () => fail("The leaderboard can't be reached right now."));
    form.onsubmit = (event) => {
      event.preventDefault();
      post.disabled = true;
      post.textContent = "Posting…";
      leaderboard
        .submit({ revision: trainingCourseRevision, player, nameSeed: career.name, ticks: result.ticks, splits: result.splits })
        .then(
          (reply) => {
            show(reply);
            post.textContent = "Posted";
          },
          (e) => {
            fail(e);
            post.disabled = false;
            post.textContent = "Post this time";
          },
        );
    };
  }
  el("training-debrief-replay").onclick = () => {
    session.select(session.lesson, true);
    start();
  };
  el("training-debrief-practice").onclick = () => {
    session.practice = true;
    session.select(0);
    start();
  };
}
// The score plays in battles: not over the sergeant on the Training Grounds, nor in render reviews.
const scored = () => !training && !renderReview;
function pause() {
  if (trainingDebriefOpen) return;
  escapePause.paused(performance.now());
  mouseCaptureNeeded = mouseCapturePending = false;
  paused = true;
  audio?.pause();
  clear();
  accumulator = 0;
  if (!started || game.phase !== "playing") return;
  if (coopMode) {
    coopState.client?.input({
      ...idle(),
      yaw,
      pitch,
      crouch: game.localPlayer.crouched,
      prone: game.localPlayer.prone,
      firstPerson: preferredFirstPerson,
    });
    const seat = coopState.client?.seat ?? game.localPlayerId;
    menu(
      "Operation menu",
      "The online match is still running.",
      "Resume operation",
      () => resume(),
      squadRosterHTML(
        seat,
        coopSeats.map((id) => coopState.humans.includes(id)),
        coopSeats.map((id) => id === seat || coopState.connected[id]),
        undefined,
        squadCode(coopRoom!),
        map.id as CoopMapId,
      ) +
        (battleMode ? reportList(seat) : "") +
        '<button class="secondary" id="leave-room">Leave squad</button>',
    );
    addCoopKitChoice();
    bindReportList();
    el("leave-room").onclick = () => {
      coopState.client?.leave();
      location.assign(headquarters());
    };
    return;
  }
  menu(
    "Operation paused",
    training
      ? training.basic
        ? "Resume to carry on where you left off, or choose something else to do at the camp."
        : "Resume your exercise, change gear, resupply or choose another station below."
      : reinforcementsLeft(game, game.localPlayer.team)
        ? "Press Escape or click Resume to continue. Redeploy ends this life and respawns you in three seconds."
        : "Press Escape or click Resume to continue. Your side has no reinforcements left, so there is no redeploy.",
    "Resume operation",
    () => resume(),
    `<div class="pause-actions">
      <button class="secondary" id="redeploy" ${game.localPlayer.hp <= 0 || !reinforcementsLeft(game, game.localPlayer.team) ? "disabled" : ""} title="Die now and redeploy at your team spawn in three seconds">Redeploy</button>
      <button class="secondary" id="restart">${training?.basic ? "Start again" : training ? "Restart exercise" : "Restart match"}</button>
      ${training ? `<button class="secondary" id="restart-trial">${training.trial ? "Restart timed course" : "Run the timed course"}</button>` : ""}
      <button class="secondary" id="select-map" aria-expanded="false" aria-controls="pause-map-picker">Select map</button>
      ${headquartersLink()}
    </div>
    <div id="pause-map-picker" class="pause-map-picker hidden">
      <p>Choosing a different battlefield ends this match.</p>
      ${battlefieldChoices()}
    </div>`,
  );
  el("redeploy").onclick = () => {
    buttons.pendingRedeploy = true;
    resume(true);
  };
  el("restart").onclick = () => {
    if (training?.basic) training.startBasic();
    else if (training) training.select(training.lesson, true);
    start();
  };
  if (training)
    el("restart-trial").onclick = () => {
      training.restartCourse();
      start();
    };
  const selectMap = el("select-map");
  selectMap.onclick = () => {
    const expanded = !el("pause-map-picker").classList.toggle("hidden");
    selectMap.setAttribute("aria-expanded", String(expanded));
  };
}
const headquartersLink = () => `<a class="secondary headquarters-link" id="headquarters" href="${headquarters()}">Back to headquarters</a>`;
// What the disabled Begin button and the loading cover say while the battlefield is built.
const preparingStages: Record<string, string> = {
  sky: "lighting the sky",
  quality: "lighting the sky",
  "ground texture": "painting the ground",
  terrain: "shaping the ground",
  craters: "shelling the ground",
  "ground dressing": "scattering rubble",
  "trench equipment": "dressing the trenches",
  "bank roots": "dressing the trenches",
  "ground detail": "laying duckboards",
  fort: "raising the fort",
  zeppelin: "rigging the airship",
  boxes: "raising cover",
  destructibles: "raising buildings and trees",
  coast: "filling the sea",
  boundary: "stringing wire",
  backdrop: "filling the horizon",
  forest: "planting woods",
  "trench dressing": "dressing the trenches",
  "no man's land": "wiring no man's land",
  atmosphere: "laying mist",
  night: "lighting flares",
  "map pieces": "raising cover",
  batches: "finishing",
};
const stagesSeen = new Set<string>();
function showPreparing(stage: string | undefined) {
  if (stage) stagesSeen.add(stage);
  const doing = preparingStages[stage ?? ""];
  coverProgress(0.3 + (0.5 * Math.min(stagesSeen.size, 18)) / 18, doing && `${doing[0].toUpperCase()}${doing.slice(1)}`);
  const primary = document.getElementById("primary") as HTMLButtonElement | null;
  if (!primary?.dataset.label) return;
  const text = `Preparing battlefield · ${preparingStages[stage ?? ""] ?? "loading"}…`;
  if (primary.textContent !== text) primary.textContent = text;
}
// A phone's briefing: the notice under the hero, and the deploy button shares
// the link instead. Resolves when the player taps "Try anyway".
async function phoneBriefing() {
  const panel = el("menu").querySelector(".panel");
  const primary = document.getElementById("primary") as HTMLButtonElement | null;
  if (!panel || !primary) return;
  (panel.querySelector(".briefing-hero") ?? panel.firstElementChild)!.insertAdjacentHTML(
    "afterend",
    phoneNoticeHTML(typeof navigator.share === "function"),
  );
  panel.classList.add("phone");
  const label = primary.dataset.label,
    action = primary.onclick;
  primary.disabled = false;
  primary.removeAttribute("aria-busy");
  primary.innerHTML = `Play on a computer · ${typeof navigator.share === "function" ? "share" : "copy"} link <span>→</span>`;
  primary.onclick = () => (el("phone-notice-link") as HTMLButtonElement).click();
  await bindPhoneNotice(panel);
  el("phone-notice-anyway").remove();
  if (label) {
    primary.dataset.label = label;
    primary.disabled = true;
    primary.setAttribute("aria-busy", "true");
    primary.textContent = "Preparing battlefield…";
  }
  primary.onclick = action;
}
// Every battlefield co-op fights on, with each side's army, for the leader's
// choice of the next match.
function coopFields(): Omit<MusterMap, "size" | "tanks" | "rain">[] {
  return coopMapIds.flatMap((id) => {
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
function squadOpen() {
  try {
    return saveStore.getItem(squadOpenKey) !== "0";
  } catch {
    return true;
  }
}
const escapeText = (text: string) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
// Behind the loading cover: work done per slice, and the longest the battle
// waits for its shaders.
const coveredSliceMs = 34,
  coveredWarmUpMs = 12_000;
// Off the cover and into the battle. Deploy took the mouse at the click; a
// refreshed or shared link has had no click yet, so it asks for one.
async function goOver() {
  armPrimary();
  if (coopMode) return;
  const begin = () => {
    coverProgress(1, "Ready");
    start();
  };
  if (document.pointerLockElement === renderer.canvas || pads.active) begin();
  else coverReady("Go over the top", begin);
}
// Enable the briefing's Begin button once the renderer is built.
function armPrimary() {
  const primary = document.getElementById("primary") as HTMLButtonElement | null;
  if (!primary?.dataset.label) return;
  primary.innerHTML = `${primary.dataset.label} <span>→</span>`;
  primary.disabled = false;
  primary.removeAttribute("aria-busy");
  delete primary.dataset.label;
  // Moved here by the squad leader: back into the seat without a click.
  if (autoJoin && !started && !coopState.client) primary.click();
}
// Picking another map loads a new page. Mark the card at once, so the choice
// shows while the next battlefield loads.
let leavingForMap = false;
document.addEventListener("click", (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const card = (e.target as Element).closest?.<HTMLAnchorElement>(".map-choice a[data-battlefield]");
  if (!card) return;
  leavingForMap = true;
  // A battle here follows a battle: straight to the next one.
  if (!coopMode && started) {
    e.preventDefault();
    const query = new URLSearchParams(new URL(card.href).search);
    query.set("play", "1");
    if (params.has("gpu")) query.set("gpu", params.get("gpu")!);
    leaveFor(query, "Deploying to");
    return;
  }
  const choices = card.closest(".map-choice")!;
  choices.classList.add("switching");
  card.classList.add("loading");
  card.setAttribute("aria-busy", "true");
});
// Coming back to this page from history shows it as it was left.
window.addEventListener("pageshow", (e) => {
  if (!e.persisted) return;
  leavingForMap = false;
  for (const card of Array.from(document.querySelectorAll(".map-choice a.loading"))) {
    card.classList.remove("loading");
    card.removeAttribute("aria-busy");
  }
  for (const choices of Array.from(document.querySelectorAll(".map-choice.switching"))) choices.classList.remove("switching");
});
function handle(e: Event) {
  combatFeedback.event(game, e);
  padPlay?.event(e);
  if (!coopMode && !training) roundLedger.event(game, e);
  // Team work for the service record: a downed comrade bandaged back into
  // the fight, or a hurt one dressed on his feet by a stretcher bearer.
  if (e.type === "revived" && e.rescuer === game.localPlayerId && e.actor !== game.localPlayerId) teamworkThisMatch.revives++;
  if (e.type === "dressed" && e.by === game.localPlayerId && e.actor !== game.localPlayerId) teamworkThisMatch.dressings++;
  reinforcementNotices.event(game, e, performance.now(), teamName);
  offensiveNotices.event(game, e, performance.now());
  if (e.type === "resupplied" && e.actor === game.localPlayerId) {
    resupplyNoticeUntil = performance.now() + 2500;
    resupplyNoticeText = `${e.grenade ? (e.rounds ? "ROUNDS AND A GRENADE" : "A GRENADE") : "ROUNDS"} FROM ${shownName(game, game.players[e.by]).toUpperCase()}'S AMMUNITION BOX`;
  }
  if (e.type === "periscope" && e.owner === 0) {
    periscopeNoticeUntil = performance.now() + 3500;
    sound(2400, 0.18, 0.05);
    sound(3400, 0.3, 0.02);
  }
  if (e.type === "offensive" && e.phase === "taken" && e.next !== null)
    sound(game.localPlayer.team === game.offensive?.attacker ? 660 : 300, 0.7, 0.05);
  if (["death", "artilleryImpact", "grenadeExplosion", "destruction"].includes(e.type)) battlePerformance.count(e.type);
  if (e.type === "melee" && e.phase === "strike" && e.actor === game.localPlayerId && e.damage) hitUntil = performance.now() + 150;
  if (e.type === "death" && e.actor === game.localPlayerId && lives.length) {
    const p = game.localPlayer;
    lives.at(-1)!.fate = { kind: e.report?.kind === "redeploy" ? "redeployed" : "killed", place: placeOfDeath(game, p) };
  }
  if (e.type === "respawn" && e.actor === game.localPlayerId && lives.length) {
    lives.push(soldierIdentity(map, game.localPlayer.team, recordSeed + matchSerial - 1, lives.length, careerRank(), ownName()));
    identityNoticeUntil = game.tick + 150;
  }
  if ((e.type === "death" || e.type === "respawn") && e.actor === game.localPlayerId) {
    crouchInput.reset();
    sprintInput.reset();
  }
  renderer.effect(e);
  battlefield.event(game, e);
  if (soundCues.enabled) {
    const p = game.localPlayer,
      now = performance.now();
    if (e.type === "fire" && game.players[e.actor]?.team !== p.team) soundCues.hear("gunfire", e.from, p, now);
    if (e.type === "nearMiss" && e.actor === game.localPlayerId) {
      const shooter = game.players[e.source];
      soundCues.hear("nearMiss", shooter ?? e.at, p, now);
    }
  }
  if (e.type === "smokeThrow" && e.actor === game.localPlayerId) sound(300, 0.12, 0.035);
  if (e.type === "smokeBloom" && dist(game.localPlayer, e.at) < 45) sound(200, 0.9, 0.025);
  // The pop of the burst and the hiss of it burning, heard across the field.
  if (e.type === "flare" && e.phase === "burst" && dist(game.localPlayer, e.at) < 130) {
    const near = Math.max(0.25, 1 - dist(game.localPlayer, e.at) / 130);
    sound(1500, 0.1, 0.05 * near);
    sound(2700, 2.4, 0.012 * near);
  }
  if (e.type === "flare" && e.phase === "call" && e.actor === game.localPlayerId) {
    artilleryNotice = "FLARE AWAY · LIGHT IN 3s";
    artilleryNoticeUntil = performance.now() + 3000;
    sound(880, 0.2, 0.05);
  }
  // The banner follows the mission; the telephone rings back to confirm it.
  if (e.type === "artilleryCall" && e.actor === game.localPlayerId) audio?.fieldTelephone("confirm", 0.06);
  // A fire plan (src/fire-plans.ts): the Very pistol's thump and the line's banner.
  if (e.type === "firePlan" && e.phase === "call") {
    if (e.kind === "sos" && dist(game.localPlayer, e.at) < 160) {
      const near = Math.max(0.25, 1 - dist(game.localPlayer, e.at) / 160);
      sound(140, 0.12, 0.06 * near);
      sound(620, 0.5, 0.012 * near);
    }
    if (e.team === game.localPlayer.team) {
      artilleryNotice =
        e.kind === "sos"
          ? `SOS · THE GUNS BOX NO MAN'S LAND IN ${Math.round((e.start - game.tick) / 30 + artilleryRules.flightTicks / 30)}s`
          : `LIFTING BARRAGE IN ${Math.round((e.start - game.tick) / 30 + artilleryRules.flightTicks / 30)}s · FOLLOW ${firePlanRules.lift.followGap} m BEHIND IT`;
      artilleryNoticeUntil = performance.now() + 4000;
      if (e.actor === game.localPlayerId) audio?.fieldTelephone("confirm", 0.06);
    }
  }
  if (e.type === "artilleryImpact") {
    if (e.actor === game.localPlayerId && e.hits.some((hit) => hit.target !== game.localPlayerId)) hitUntil = performance.now() + 200;
    // The earth it threw up patters down round him as it lands.
    const rain = earthRainStrength(e.at, game.localPlayer, blastKind(e));
    if (rain > 0) audio?.earthPatter(earthRainRules.delay + earthFallSeconds(earthRainRules.lowest), rain);
  }
  if (e.type === "grenadeThrow" && e.actor === game.localPlayerId) sound(320, 0.12, 0.035);
  // The mortarman reads each splash against the aim point and brackets onto it.
  if (e.type === "mortar" && e.owner === 0 && e.phase === "impact" && e.aim && e.from) {
    artilleryNotice = `${splashReport(e.from, e.aim, e.at)}${e.hits?.some((h) => h.target !== 0) ? " · HIT" : ""}`;
    artilleryNoticeUntil = performance.now() + 2200;
  }
  if (e.type === "mortar" && e.actor === game.localPlayerId && e.phase === "refused") {
    artilleryNotice = "TOO CLOSE TO A DEPLOYMENT LINE · LAY THE TUBE ELSEWHERE";
    artilleryNoticeUntil = performance.now() + 2000;
  }
  // The hollow cough of a bomb leaving a tube.
  if (e.type === "mortar" && e.phase === "launch" && dist(game.localPlayer, e.at) < 70) {
    const near = Math.max(0.2, 1 - dist(game.localPlayer, e.at) / 70);
    sound(95, 0.18, 0.07 * near);
    sound(210, 0.06, 0.03 * near);
  }
  const listener = game.localPlayer;
  const armour = tankNotice(game, e, listener);
  if (armour) {
    callout = armour;
    calloutUntil = performance.now() + 3000;
  }
  if (e.type === "work" && dist(listener, e.at) < 30) {
    audio?.bodyFall(e.actor === game.localPlayerId ? 0.5 : 0.25);
    if (e.actor === game.localPlayerId) audio?.slideScrape();
  }
  if (valourView.event(game, e, performance.now())) audio?.fieldTelephone("confirm", 0.05);
  const told = sectionNotice(game, e);
  if (told) {
    callout = told;
    calloutUntil = performance.now() + 2600;
  }
  // One short blast gives a section its order.
  if (e.type === "section" && e.phase === "order" && audio && dist(listener, e.at) < 50)
    playWhistle(audio, e.actor === game.localPlayerId ? null : e.at, 0.07, true);
  // Under the canopy he is seen from outside, with the airship going up behind him.
  if (e.type === "mission" && e.phase === "away" && e.actor === game.localPlayerId && preferredFirstPerson) {
    preferredFirstPerson = false;
    chuteView = true;
  }
  if (e.type === "mission" && e.phase === "burst" && audio) for (const cue of burstSounds(e, listener)) audio.play(cue);
  const mission = missionNotice(game, e);
  if (mission) {
    callout = mission.text;
    calloutUntil = performance.now() + 3600;
    sound(mission.good ? 620 : 240, 0.4, 0.05);
  }
  const plated = ironNotice(game, e);
  if (plated) {
    callout = plated;
    calloutUntil = performance.now() + 3200;
  }
  if (e.type === "iron" && audio && dist(listener, e.at) < 80) playPlate(audio, e.actor === game.localPlayerId ? null : e.at, e.phase);
  const raked = strafeNotice(game, e, listener);
  if (raked) {
    callout = raked;
    calloutUntil = performance.now() + 3000;
  }
  if (e.type === "mine" && e.phase === "warning") {
    audio?.fieldTelephone("ready", 0.05);
    mineTrembled = 0;
  }
  if (e.type === "mine" && e.phase === "blow") {
    const heard = mineHeard(e.at, listener);
    audio?.mineBlast(heard.delay, heard.level);
  }
  const whistled = whistleNotice(game, e, listener);
  if (whistled) {
    callout = whistled;
    calloutUntil = performance.now() + 2600;
  }
  // Zero hour: whistles all along the line, a beat apart, then the roar of
  // the men going over (wordless, as every call in the game).
  if (e.type === "zeroHour" && e.phase === "whistle" && audio) {
    const heard = e.at.filter((at) => dist(listener, at) < 160).sort((a, b) => dist(listener, a) - dist(listener, b));
    heard.forEach((at, i) =>
      window.setTimeout(
        () => audio && playWhistle(audio, at, 0.16 * Math.max(0.35, 1 - dist(listener, at) / 160)),
        120 + i * 260 + (i % 2) * 90,
      ),
    );
    if (listener.team === e.team && heard.length) window.setTimeout(() => audio && playChargeYell(audio, heard[0], 8), 900);
    // The defenders' line: the stand-to rattle, they're coming.
    if (listener.team !== e.team) window.setTimeout(() => audio && playStandToRattle(audio, null), 600);
  }
  // Hold the Line: their whistles along the far line and our stand-to as a wave
  // comes on, and ours, long, when it is beaten.
  if (e.type === "hold" && audio) {
    if (e.phase === "wave") {
      const o = game.offensive!,
        flag = game.sectors[o.phases[o.phase][0]],
        on = Math.sign(game.map.spawn[o.attacker].x - game.map.spawn[o.defender].x);
      for (const i of [0, 1, 2]) {
        const at = { x: flag.x + on * 60, y: 2, z: flag.z + (i - 1) * 30 };
        window.setTimeout(() => audio && playWhistle(audio, at, 0.11), 100 + i * 320);
      }
      window.setTimeout(() => audio && playStandToRattle(audio, null), 700);
    } else if (e.phase === "beaten") window.setTimeout(() => audio && playWhistle(audio, null, 0.08, true), 500);
  }
  if (e.type === "whistle" && audio && dist(listener, e.at) < 120) {
    playWhistle(audio, e.actor === game.localPlayerId ? null : e.at);
    const men = e.recruits.map((id) => game.players.find((q) => q.id === id)!).filter((q) => q && q.hp > 0);
    const voices = men.length + Number(e.actor !== game.localPlayerId);
    if (voices) {
      const at = [...men, ...(e.actor !== game.localPlayerId ? [game.players.find((q) => q.id === e.actor)!] : [])].reduce(
        (a, q) => ({ x: a.x + q.x / voices, y: a.y + (q.y + 1.6) / voices, z: a.z + q.z / voices }),
        { x: 0, y: 0, z: 0 },
      );
      playChargeYell(audio, at, voices);
    }
  }
  // Close combat within earshot (src/melee-audio.ts): the thrust and its
  // breath, the blow landing, and a charger's own yell as he levels the bayonet.
  if (e.type === "melee" && audio && (e.phase === "start" || (e.phase === "strike" && e.damage))) {
    const own = e.actor === game.localPlayerId,
      struck = e.target === game.localPlayerId;
    const actor = game.players.find((q) => q.id === e.actor);
    const from = actor ? { x: actor.x, y: actor.y + 1.4, z: actor.z } : e.at;
    // A co-op thrust of our own was already heard at the key press.
    const heard = own && e.phase === "start" && !!coopState.client?.melee.claims(e.kind);
    // A takedown is quiet: only a few steps away does anyone hear it.
    const carries = e.kind === "takedown" ? takedownHeard : 24;
    if (!heard && dist(listener, e.phase === "start" ? from : e.at) < carries) {
      if (e.phase === "start" && e.kind === "charge") playChargeYell(audio, own ? null : from, 1, own ? 0.045 : 0.05);
      else if (e.phase === "start") playThrust(audio, own ? null : from, blunt(e.kind));
      else
        playBladeHit(
          audio,
          own || struck ? null : e.at,
          blunt(e.kind),
          !!e.killed,
          undefined,
          !!game.players.find((q) => q.id === e.target)?.strawDummy,
        );
    }
  }
  if (e.type === "kick" && audio && dist(listener, e.at) < 24) {
    const near = e.actor === game.localPlayerId || e.target === game.localPlayerId;
    if (e.phase === "start") playThrust(audio, near ? null : e.at, true);
    else playBladeHit(audio, near ? null : e.at, true, false);
  }
  if (e.type === "callout" && listener.hp > 0 && e.actor !== game.localPlayerId) {
    const speaker = game.players.find((q) => q.id === e.actor);
    if (speaker?.team === listener.team && dist(listener, e.at) < 30) {
      callout = calloutText[e.line].toUpperCase();
      calloutUntil = performance.now() + 2200;
    }
  }
  // Every bot frag is called out: the thrower shouts within earshot.
  if (e.type === "grenadeThrow" && e.actor !== game.localPlayerId && listener.hp > 0) {
    const thrower = game.players.find((q) => q.id === e.actor);
    if (thrower && thrower.team !== listener.team && dist(listener, e.from) < 30) {
      callout = "GRENADE!";
      calloutUntil = performance.now() + 2500;
    }
  }
  if (e.type === "grenadeBounce" && dist(game.localPlayer, e.at) < 25) sound(180, 0.04, 0.025);
  if (e.type === "grenadeExplosion") {
    if (e.actor === game.localPlayerId && e.hits.some((hit) => hit.target !== game.localPlayerId)) hitUntil = performance.now() + 200;
  }
  // A round on an enemy tank: through the plate, or rung off it.
  const plate = tankHits.event(game, e, 0);
  if (plate) {
    // Timed in match ticks, so a pause holds it.
    tankHit = { ...plate, until: game.tick + (plate.kind === "ricochet" ? 18 : 42) };
    if (plate.kind === "ricochet") sound(2300, 0.05, 0.012);
    else {
      sound(190, 0.12, 0.06);
      sound(900, 0.06, 0.03);
    }
  }
  if (e.type === "impact" && e.hit && e.actor === game.localPlayerId && !coopEarlyHits.delete(e.id)) {
    // A shotgun's pellets land together: one tick of the marker, not nine.
    if (hitUntil < performance.now() + 145) sound(700, 0.035, 0.02);
    hitUntil = performance.now() + 150;
  }
  if (e.type === "damage" && e.actor === game.localPlayerId) {
    damageUntil = performance.now() + 250;
    // Hit and still fighting: a wound for the service record.
    if (e.kind !== "gas" && game.localPlayer.hp > 0) woundedThisMatch = true;
    // Gas burns every half second; a thud each time would drown everything.
    if (e.kind !== "gas") sound(60, 0.2, 0.12);
  }
  if (e.type === "dash" && e.kind === "slide" && e.actor === game.localPlayerId) audio?.slideScrape();
  // A dive comes down on chest and elbows.
  if (e.type === "hop" && e.phase === "land" && e.actor === game.localPlayerId && game.localPlayer.prone) {
    audio?.bodyFall(0.3);
    audio?.slideScrape();
  }
  if (e.type === "gasMask" && e.actor === game.localPlayerId) gasAudio.don(e.worn, gasScreen.kind);
  if (e.type === "gasStrike" && e.phase === "call" && e.actor === game.localPlayerId) {
    audio?.fieldTelephone("confirm", 0.06);
  }
  // The shells pop in battle audio; close by, someone shouts it.
  if (e.type === "gasStrike" && e.phase === "land" && game.localPlayer.hp > 0 && dist(game.localPlayer, e.at) < 40) {
    if (dist(game.localPlayer, e.at) < 25) {
      callout = "GAS! GAS!";
      calloutUntil = performance.now() + 2500;
      gasAudio.gong(0.5);
    }
  }
  if (audio && scored()) {
    audio.music.stir(stirs(game, e));
    const ours = game.localPlayer.team;
    if (e.type === "capture") audio.music.accent(e.team === ours ? "gain" : "loss");
    if (e.type === "flag" && e.action === "capture") audio.music.accent(e.team === ours ? "loss" : "stride");
    if (e.type === "offensive" && e.phase === "taken") audio.music.accent(game.offensive?.attacker === ours ? "stride" : "loss");
    if (e.type === "hold" && e.phase === "beaten") audio.music.accent("gain");
  }
  if (e.type === "capture") sound(740, 0.35);
  if (e.type === "flag") {
    ctfAnnouncer.event(game, e);
    const ours = e.team === game.localPlayer.team;
    // A rising call for good news, a low one for bad.
    if (e.action === "capture") {
      sound(ours ? 330 : 880, 0.5, 0.05);
      sound(ours ? 247 : 1175, 0.6, 0.03);
    } else if (e.action === "take" || e.action === "pickup") sound(ours ? 280 : 660, 0.3, 0.04);
    else if (e.action === "return") sound(ours ? 620 : 360, 0.25, 0.035);
    else if (e.action === "overtime") sound(500, 0.8, 0.05);
  }
  if (e.type === "end") {
    fieldReports.endBattle();
    sound(440, 0.6);
    const ending = battleEnding(map, e.winner);
    if (ending) {
      // Where the bugles close the day, they close it alone.
      audio?.music.stop();
      audio?.bugle(ending.call);
    } else if (scored()) audio?.music.finish(e.winner === "draw" ? "drawn" : e.winner === game.localPlayer.team ? "won" : "lost");
    if (coopMode) {
      showCoopDebrief();
      return;
    }
    paused = true;
    document.exitPointerLock();
    const result = e.winner === "draw" ? "Draw" : e.winner === game.localPlayer.team ? "Victory" : "Defeat";
    if (!training) countEvent(eventName("finish", map.id, gameMode, result));
    if (tallyReporter) {
      tallyReporter.flush(performance.now());
      tallyAdded = { ...tallyReporter.battle };
    }
    if (game.mission) {
      const told = missionReturn(game);
      menu(
        told.title,
        told.subtitle,
        "Go again",
        start,
        told.html + serviceEntry(result) + battlefieldChoices() + `<p class="debrief-leave">${headquartersLink()}</p>` + table(),
      );
      return;
    }
    const reason = offensiveEndReason(game) || reinforcementEndReason(game, teamName);
    menu(
      game.hold ? holdHeadline(game) : result,
      game.offensive
        ? `Operation complete · ${reason ? reason + " · " : ""}${offensiveSummary(game)}`
        : `Operation complete · ${reason ? reason + " · " : ""}${game.scoring === "ctf" ? "Capture the flag · " : game.scoring === "domination" ? "Domination · " : game.scoring === "eliminations" ? "Eliminations · " : ""}${ownThenEnemy(
            game,
          )
            .map((team) => `${factions[factionFor(map, team)].name} ${game.scores[team]}`)
            .join(" / ")}`,
      "Deploy again",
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
}
// Hold the Line: how many waves were beaten, and whether that is a new best here.
// A page that shows the end again (a rejoin) keeps what it said the first time.
let holdRun: { of: Game; report: string } | undefined;
function holdRunReport() {
  if (!game.hold) return "";
  if (holdRun?.of !== game) {
    const beaten = wavesBeaten(game.hold, game.winner === game.offensive?.defender);
    holdRun = { of: game, report: holdReport(game, enterHoldRun(chosenMap.id, beaten)) };
  }
  return holdRun.report;
}
function table() {
  return scoreboardTable(game);
}
// Writes the finished battle into the service record and shows what it added.
// The battle's closing passage (src/battle-endings.ts), over the service record.
function endingPassage(ending: BattleEnding) {
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
  return `<section class="battle-ending" aria-label="How the day ended"><small>${esc(ending.honour.toUpperCase())}</small><strong>${esc(ending.title)}</strong><p>${esc(ending.text)}</p></section>`;
}
function serviceEntry(result: "Victory" | "Defeat" | "Draw", honour?: string) {
  if (!serviceCounts) return "";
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
  });
  career = entry.record;
  saveRecord(career, browserStorage);
  Object.assign(viewInsignia, insigniaFor(career));
  wearEarnedKit(game.localPlayerId);
  return entryReport(entry, factionFor(map, p.team), preferredFirstPerson, honour);
}
// Keeps the battle being fought beside the record, so leaving it early still
// counts (src/career.ts settleOpenBattle writes it in on the next visit).
let battleStartTick = 0,
  openBattleNoted = -Infinity;
function noteOpenBattle(now: number, force = false) {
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
  } catch {
    /* best effort */
  }
});
const hudTargets = {
  combat: () => combatOverlay,
  notices: () => combatNotices,
  training: () => trainingOverlay,
  trainingAction: () => trainingAction,
  health: () => el("health"),
  ammo: () => el("ammo"),
  capture: () => el("capture"),
  sectors: () => el("sectors"),
  labels: () => el("labels"),
};
const displayedHud: Partial<Record<keyof typeof hudTargets, string>> = {};
function hud(now: number) {
  return hudView(hudHost, now);
}
function command(): Command {
  const c = idle();
  const { x, z } = steer();
  // toward: a patrol car goes where the camera looks (src/sidecar.ts driveToward).
  c.drive = { throttle: z, turn: x, toward: yaw };
  c.x = x * Math.cos(yaw) + z * Math.sin(yaw);
  c.z = x * Math.sin(yaw) - z * Math.cos(yaw);
  c.yaw = yaw;
  c.pitch = pitch;
  c.crouch = crouchInput.active || crouchInput.prone;
  c.prone = crouchInput.prone;
  c.sprint = (settings.toggleSprint ? sprintInput.active : held("sprint")) || !!padPlay?.sprinting;
  c.fire =
    !buttons.placingGun &&
    !buttons.markingStrafe &&
    !buttons.building &&
    (buttons.fire ||
      (buttons.triggerDown &&
        (game.localPlayer.mountedGun !== undefined ||
          game.localPlayer.tank !== undefined ||
          rideOf(game, game.localPlayer)?.seat === "gunner" ||
          game.localPlayer.weapon === "machineGun" ||
          game.localPlayer.weapon === "flamethrower"))) &&
    !tacticalMap.open;
  c.interact = !tacticalMap.open && (buttons.pendingInteract || held("interact"));
  buttons.pendingInteract = false;
  c.deployGun = buttons.kitCommand === "deploy";
  c.packGun = buttons.kitCommand === "pack";
  buttons.kitCommand = undefined;
  c.equip = buttons.pendingEquip;
  buttons.pendingEquip = undefined;
  if (coopMode && buttons.coopKitSends > 0) {
    c.loadout = chosenLoadout;
    buttons.coopKitSends--;
  }
  buttons.fire = false;
  c.artillery = buttons.pendingArtillery;
  c.flare = buttons.pendingFlare;
  c.gasStrike = buttons.pendingGas;
  c.gasMask = buttons.pendingMask;
  buttons.pendingArtillery = buttons.pendingFlare = buttons.pendingGas = undefined;
  buttons.pendingMask = false;
  c.aim = buttons.aim && !tacticalMap.open;
  c.firstPerson = preferredFirstPerson;
  // Glasses at the eyes: no rifle, no sprint, the view from the eyes.
  if (glasses) {
    c.fire = c.aim = c.sprint = false;
    c.firstPerson = true;
  }
  c.reload = buttons.reload;
  // At a field gun, R calls for the other round.
  const fieldGun = buttons.reload ? mountedGun(game, game.localPlayer) : undefined;
  if (fieldGun?.field) c.shell = fieldGun.field.shell === "ap" ? "he" : "ap";
  c.mantle = buttons.mantle;
  c.grenade = buttons.grenade;
  c.smoke = buttons.smoke;
  c.melee = buttons.melee;
  c.whistle = buttons.whistle && !tacticalMap.open;
  c.valour = buttons.pendingValour;
  buttons.pendingValour = undefined;
  c.build = buttons.pendingBuild;
  c.callWave = buttons.pendingCallWave;
  buttons.pendingBuild = undefined;
  buttons.pendingCallWave = false;
  c.order = buttons.order && !tacticalMap.open;
  // His men from the last battle fall in with this one's section (src/section-veterans.ts).
  if (veterans.length && !training && !game.sections[game.localPlayerId]) c.veterans = veterans;
  c.kick = buttons.kick && !tacticalMap.open;
  buttons.melee = buttons.whistle = buttons.order = buttons.kick = false;
  buttons.reload = false;
  buttons.mantle = false;
  buttons.grenade = false;
  buttons.smoke = false;
  return c;
}
// The deploy choice shown while down: the main spawn and every open forward point.
// The death card names the kit the next life brings and where to change it.
function nextKitLine(p: Soldier) {
  return nextKitLineView(hudHost, p);
}
function deploymentChoice(p: Soldier) {
  return deploymentChoiceView(hudHost, p);
}
window.addEventListener("keydown", (e) => {
  if (controlsPanel.key(e)) return;
  if (
    started &&
    intro &&
    !e.repeat &&
    !["Escape", "Tab", "F9", "F11", "F12", "MetaLeft", "MetaRight", "AltLeft", "AltRight", "ControlLeft", "ControlRight"].includes(
      e.code,
    ) &&
    skipIntro()
  ) {
    e.preventDefault();
    return;
  }
  // A public battle's vote: F1 yes, F2 no, once.
  if ((e.code === "F1" || e.code === "F2") && coopState.client && coopState.vote?.mine === null) {
    e.preventDefault();
    if (!e.repeat && coopState.client.vote(e.code === "F1")) coopState.vote = { ...coopState.vote, mine: e.code === "F1" };
    return;
  }
  if (e.code === "F9" && coopState.client && !e.repeat) {
    e.preventDefault();
    if (netProfile?.recording) saveNetProfile("F9");
    else startNetProfile();
    return;
  }
  if (e.code === "Escape") {
    if (trainingDebriefOpen) return;
    const action = escapePause.press(e, {
      started,
      playing: started && game.phase === "playing",
      paused,
    });
    if (action === "resume") {
      e.preventDefault();
      resume(true);
    } else if (action === "pause") {
      pause();
      document.exitPointerLock();
    }
    return;
  }
  // The pause menu is modal: Tab cycles through its controls, never out to the page.
  if (paused && started && e.code === "Tab" && !el("menu").classList.contains("hidden")) {
    wrapTab(el("menu"), e);
    return;
  }
  if (paused) return;
  if (Object.values(settings.bindings).includes(e.code)) e.preventDefault();
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (
    training?.free &&
    isKey("interact", e.code) &&
    !e.repeat &&
    !tacticalMap.open &&
    !canDropEmptyFlame(game, game.localPlayer) &&
    !mountedGun(game, game.localPlayer) &&
    !nearbyGun(game, game.localPlayer)
  ) {
    const index = training.interaction(game);
    if (index !== null) {
      training.select(index);
      start();
      return;
    }
  }
  // While down on a map with forward deployment, number keys pick where to deploy.
  if (game.localPlayer.hp <= 0 && /^Digit[1-9]$/.test(e.code)) {
    const options = deployOptions(hudHost, game.localPlayer),
      n = Number(e.code.slice(5)) - 1;
    if (options.length > 1) {
      if (!e.repeat && options[n]) deployPick.choice = options[n].id;
      return;
    }
  }
  if (mouseCaptureNeeded && e.isTrusted && !e.repeat && Object.values(settings.bindings).includes(e.code)) captureMouse();
  keys.add(e.code);
  // In the sights the same key holds the breath (src/scope-steady.ts), not sprint.
  if (isKey("sprint", e.code) && !inScope) sprintInput.press(e.repeat, settings.toggleSprint);
  if (isKey("crouch", e.code) && game.localPlayer.hp > 0) crouchInput.press(e.repeat);
  if (isKey("prone", e.code) && game.localPlayer.hp > 0) crouchInput.pressProne(e.repeat);
  if (isKey("tactical", e.code) && !e.repeat && game.localPlayer.mountedGun === undefined) {
    buttons.fire =
      buttons.aim =
      buttons.grenade =
      buttons.smoke =
      buttons.mantle =
      buttons.melee =
      buttons.placingGun =
      buttons.markingStrafe =
        false;
    // The map key only ever opens and closes the map; the glasses have their own key.
    if (glasses) lowerGlasses();
    tacticalMap.toggle();
    return;
  }
  if (e.code === "Enter" && !e.repeat && training?.basic) {
    training.basic.skip(game);
    return;
  }
  if (e.code === "Enter" && !e.repeat && game.hold?.phase === "build") {
    buttons.pendingCallWave = true;
    return;
  }
  if (isKey("glasses", e.code) && !e.repeat) {
    if (glasses) lowerGlasses();
    else if (canRaiseGlasses()) {
      buttons.fire =
        buttons.aim =
        buttons.grenade =
        buttons.smoke =
        buttons.mantle =
        buttons.melee =
        buttons.placingGun =
        buttons.markingStrafe =
          false;
      tacticalMap.close();
      glasses = true;
      if (!glassesCalls(game.map).includes(glassesKind)) glassesKind = "shell";
    }
    return;
  }
  if (tacticalMap.open && e.code === mapCallKey && !e.repeat) tacticalMap.toggleMode();
  // The mask works with the map open too: gas does not wait.
  if (isKey("mask", e.code) && !e.repeat && game.localPlayer.hp > 0) buttons.pendingMask = true;
  if (tacticalMap.open && !isKey("reload", e.code)) return;
  if (glasses) {
    // Through the glasses F steps through what can be called; a weapon key lowers them.
    if (e.code === mapCallKey && !e.repeat) {
      const calls = glassesCalls(game.map);
      glassesKind = calls[(calls.indexOf(glassesKind) + 1) % calls.length];
      return;
    }
    if (isKey("primary", e.code) || isKey("sidearm", e.code) || isKey("reload", e.code)) lowerGlasses();
    else if (!isKey("interact", e.code) && !isKey("view", e.code)) return;
  }
  const player = game.localPlayer;
  if (isKey("interact", e.code) && !e.repeat) buttons.pendingInteract = true;
  // Between waves in Hold the Line the same key opens the stores, and numbers choose.
  if (canOpenBuilding(game, player)) {
    if (isKey("emplace", e.code)) {
      if (!e.repeat) openBuilding(!buttons.building);
      return;
    }
    if (buttons.building && /^Digit[1-9]$/.test(e.code)) {
      const kinds = buildChoices(game),
        n = Number(e.code.slice(5)) - 1;
      if (kinds[n]) buttons.building = kinds[n];
      else if (n === kinds.length && holdOwnGun()) {
        openBuilding(false);
        if (game.emplacements.has(player.id)) buttons.kitCommand = "pack";
        else buttons.placingGun = true;
      }
      return;
    }
  }
  if (
    isKey("emplace", e.code) &&
    !e.repeat &&
    player.hp > 0 &&
    setsUpKit(player) &&
    player.mountedGun === undefined &&
    !player.emplacementLost
  ) {
    if (game.emplacements.has(player.id)) buttons.kitCommand = "pack";
    else buttons.placingGun = !buttons.placingGun;
  }
  // A sniper props up his loophole plate in front of him (src/loophole-plate.ts).
  if (isKey("emplace", e.code) && !e.repeat && isSniper(player) && !player.plateLaid && platePlacement(game, player).valid)
    buttons.kitCommand = "deploy";
  if (isKey("view", e.code) && !e.repeat && renderer.flightView) renderer.flightView.chase = !renderer.flightView.chase;
  else if (isKey("view", e.code) && !e.repeat) {
    preferredFirstPerson = !preferredFirstPerson;
    settings.firstPerson = preferredFirstPerson;
    try {
      saveControls(settings, saveStore);
    } catch {
      /* Session preference remains. */
    }
  }
  if (isKey("primary", e.code) && !e.repeat) buttons.pendingEquip = "primary";
  if (isKey("sidearm", e.code) && !e.repeat) buttons.pendingEquip = "sidearm";
  if (isKey("valour", e.code) && !e.repeat) pressValour();
  if (isKey("order", e.code) && !e.repeat) buttons.order = true;
  if (isKey("reload", e.code)) {
    buttons.reload = true;
    buttons.ammoPeekUntil = performance.now() + frontLineRules.ammoPeekMs;
  }
  // From the belly, Space gets up rather than hopping.
  if (isKey("mantle", e.code) && !e.repeat) {
    if (crouchInput.prone) crouchInput.rise();
    else if (game.localPlayer.dash) {
      // Out of a slide, straight into a hop or a climb.
      crouchInput.rise();
      buttons.mantle = true;
    } else if (steer().z > -0.4 && kickTarget(game, game.localPlayer)) buttons.kick = true;
    else buttons.mantle = true;
  }
  if (isKey("grenade", e.code) && !e.repeat) buttons.grenade = true;
  if (isKey("smoke", e.code) && !e.repeat) buttons.smoke = true;
  if (isKey("melee", e.code) && !e.repeat) buttons.melee = true;
  if (isKey("whistle", e.code) && !e.repeat) buttons.whistle = true;
  if (coopMode && isKey("salute", e.code) && !e.repeat) buttons.pendingSalute = true;
  if (coopMode && isKey("rally", e.code) && !e.repeat) buttons.pendingRally = true;
  if (coopMode && isKey("spot", e.code) && !e.repeat) buttons.pendingSpot = true;
});
window.addEventListener("keyup", (e) => {
  keys.delete(e.code);
  if (e.code === "Escape") escapePause.release();
});
window.addEventListener("mousemove", (e) => {
  if (paused) return;
  // Played with a controller, the loose mouse on the desk turns nothing.
  if (pads.active && document.pointerLockElement !== renderer.canvas) return;
  if (tacticalMap.open) {
    tacticalMap.move(e, document.pointerLockElement === renderer.canvas);
    return;
  }
  const sensitivity =
    (glasses ? glassesRules.sensitivity : buttons.aim ? (scoped(game.localPlayer) ? 0.0005 : 0.0013) : 0.002) * settings.lookSpeed;
  chuteLook = performance.now();
  yaw += e.movementX * sensitivity;
  if (training?.basic && e.movementX) lookedAt = performance.now();
  pitch = Math.max(-1.1, Math.min(1.1, pitch - e.movementY * sensitivity * (settings.invertY ? -1 : 1)));
});
window.addEventListener("mousedown", (e) => {
  if (paused) return;
  if (mouseCaptureNeeded && e.isTrusted && !tacticalMap.open && e.target === renderer.canvas) {
    captureMouse();
    return;
  }
  if (started && intro && e.target === renderer.canvas && skipIntro()) return;
  if (glasses) {
    buttons.fire = buttons.aim = false;
    if (e.button === 0 || e.button === 2) glassesCall(e.button === 0);
    return;
  }
  if (tacticalMap.open) {
    buttons.fire = buttons.aim = false;
    if (e.button === 2) tacticalMap.close();
    if (e.button === 0) {
      buttons.triggerDown = true;
      if (document.pointerLockElement === renderer.canvas) tacticalMap.select();
    }
    return;
  }
  // Waiting to come back, the buttons choose which comrade you watch.
  if (!training && spectator.ready(game)) {
    if (e.button === 0 || e.button === 2) spectateStep = e.button === 0 ? 1 : -1;
    return;
  }
  if (buttons.markingStrafe) {
    if (e.button === 0) spendValourOn(strafeOrder());
    if (e.button === 2) buttons.markingStrafe = false;
    return;
  }
  if (buttons.building) {
    if (e.button === 0) placeWork();
    if (e.button === 2) openBuilding(false);
    return;
  }
  if (buttons.placingGun) {
    if (e.button === 0 && placementFor(game, game.localPlayer, yaw).valid) {
      buttons.kitCommand = "deploy";
      buttons.placingGun = false;
      buttons.fire = buttons.triggerDown = false;
    }
    if (e.button === 2) buttons.placingGun = false;
    return;
  }
  if (e.button === 0) {
    if (!buttons.triggerDown) buttons.fire = true;
    buttons.triggerDown = true;
  }
  // Toggle aim (Controls): a click raises the sights and the next lowers them.
  if (e.button === 2) buttons.aim = settings.toggleAim ? !buttons.aim : true;
});
window.addEventListener("wheel", (e) => {
  if (paused || !buttons.building || !e.deltaY) return;
  const kinds = buildChoices(game);
  buttons.building = kinds[(kinds.indexOf(buttons.building) + (e.deltaY > 0 ? 1 : kinds.length - 1)) % kinds.length];
});
window.addEventListener("mouseup", (e) => {
  if (e.button === 0) buttons.triggerDown = false;
  if (e.button === 2 && !settings.toggleAim) buttons.aim = false;
});
window.addEventListener("contextmenu", (e) => e.preventDefault());
document.addEventListener("pointerlockchange", () => {
  if (document.pointerLockElement === renderer?.canvas) {
    if (trainingDebriefOpen) {
      document.exitPointerLock();
      return;
    }
    mouseCaptureNeeded = mouseCapturePending = false;
    unpause();
  } else if (started && game.phase === "playing") pause();
});
document.addEventListener("pointerlockerror", mouseCaptureFailed);
document.addEventListener("visibilitychange", () => {
  netProfile?.mark(document.hidden ? "tab hidden" : "tab shown");
  if (document.hidden && started) {
    escapePause.release();
    document.exitPointerLock();
    if (game.phase === "playing") pause();
  }
});
window.addEventListener("blur", () => {
  netProfile?.mark("window lost focus");
  escapePause.release();
  if (!demo && started && game.phase === "playing") {
    document.exitPointerLock();
    pause();
  }
});
let coopPredictedShots = 0;
// Co-op hit markers already shown as their snapshot arrived (CoopClient arrived).
const coopEarlyHits = new Set<number>();
// Seconds a step stands for: a battle at 60 Hz takes an input every half tick (src/engine/tick.ts).
const stepSeconds = () => (coopState.client?.stepTicks ?? simWorker?.stepTicks ?? 1) / 30;
function stepSimulation() {
  const botDriven = autoplay && !reviewManual && game.localPlayer.hp > 0;
  // A worker's bot decides there, where the battle is.
  const input = botDriven && !simWorker ? (crewBySelf(game, game.localPlayer) ?? botCommand(game, game.localPlayer)) : command();
  input.firstPerson = preferredFirstPerson;
  // Through the glasses he is an observer at work: his lenses glint to the enemy.
  if (glasses && renderer.glasses > 0.5) input.observing = true;
  if (introHolds()) {
    // The intro flies the camera; the soldier stands ready, seen from outside
    // until the drop is nearly in his eyes.
    const t = intro ? intro.time(game.tick / 30) : Infinity;
    Object.assign(input, {
      ...idle(),
      yaw,
      pitch,
      firstPerson: preferredFirstPerson && (!intro || t > intro.plan.length - introRules.drop * 0.35),
    });
  }
  input.redeploy = buttons.pendingRedeploy;
  buttons.pendingRedeploy = false;
  if (game.localPlayer.hp <= 0) input.deploy = deployPick.choice;
  if (coopMode) {
    const fired = coopState.client?.input(
      input,
      {
        salute: buttons.pendingSalute,
        rally: buttons.pendingRally,
        spot: buttons.pendingSpot,
        back: !!input.melee && !!takedownTarget(game, game.localPlayer),
        watch: spectator.current ?? undefined,
      },
      game.localPlayer,
    );
    // V pressed: the thrust is heard now, not a round trip later.
    const lunged = coopState.client?.melee.take();
    if (lunged && audio) {
      if (lunged.kind === "charge") playChargeYell(audio, null, 1, 0.045);
      else playThrust(audio, null, blunt(lunged.kind));
    }
    buttons.pendingSalute = buttons.pendingRally = buttons.pendingSpot = false;
    // The shot is seen and heard at the trigger; the server's round follows.
    if (fired && coopState.client) {
      const drawn = { ...(coopState.client.drawn ?? game.localPlayer), yaw, pitch, ...coopState.client.fire.recoil };
      handle(predictedFire(drawn, eyeHeightOf(drawn), -++coopPredictedShots, game.tick));
    }
    return;
  }
  if (simWorker) {
    simWorker.input(input, botDriven && !introHolds());
    return;
  }
  renderer.remember(game);
  const simStart = battlePerformance.begin();
  game.step(input);
  // ?tank=1: begin in command of your side's tank.
  if (game.tick === 1 && params.get("tank") === "1" && !autoplay) takeCommand(game, game.localPlayer);
  const finaleWasPassed = training?.finalePassed,
    clockWasRunning = training?.trial?.started;
  training?.observe(game, input);
  const basic = training?.basic;
  if (basic) {
    playBasicSounds(basic);
    // A skipped step may have stood him up somewhere else.
    if (basic.released) {
      basic.released = false;
      crouchInput.reset();
      ({ yaw, pitch } = game.localPlayer);
    }
    if (basic.done && !trainingDebriefOpen) showBasicReport(training, basic);
  }
  // A start beep when the clock first runs, a click for each station split.
  if (training?.trial?.started && !clockWasRunning) sound(880, 0.12, 0.05);
  if (training?.splitAt !== undefined && training.nextStation !== null) sound(1175, 0.07, 0.04);
  battlePerformance.end("simulation", simStart);
  settleTick();
  const diagnosticsStart = battlePerformance.begin();
  if (recording)
    recording.log.presentation = {
      feedback: { ...battlefield.stats },
      audio: audio ? structuredClone(audio.stats) : undefined,
      recent: [...battlefield.recent],
      soldiers: { ...renderer.soldierStats },
    };
  recording?.tick(game, input);
  battlePerformance.end("diagnostics", diagnosticsStart);
  if (training?.finalePassed && !finaleWasPassed) showTrainingDebrief(training);
  const nextStation = training?.advanceRoute(game);
  if (training && nextStation != null) {
    training.select(nextStation, false, true);
    start({ x: game.localPlayer.x, z: game.localPlayer.z, yaw, pitch });
  }
}
// After a tick, on the page or in the worker: the view follows what the
// soldier became, and the tick's events are heard and shown.
function settleTick() {
  const player = game.localPlayer;
  if (training && game.events.some((e) => e.type === "respawn" && e.actor === game.localPlayerId)) {
    yaw = player.yaw;
    pitch = player.pitch;
    crouchInput.reset();
  }
  // In melee the mouse keeps its own look: the soldier turns toward it at the
  // lunge's turn rate (src/melee.ts) and the view catches up, so no movement
  // is thrown away.
  if (player.mountedGun !== undefined) yaw = player.yaw;
  else if (player.mantle) yaw = mantleLook(player.mantle, yaw);
  if (player.mountedGun !== undefined) pitch = player.pitch;
  if (player.hp <= 0 || player.downed) buttons.placingGun = buttons.markingStrafe = false;
  if (buttons.building && !canOpenBuilding(game, player)) openBuilding(false);
  const eventStart = battlePerformance.begin();
  if (tallyReporter) {
    tallyReporter.observe(game.events);
    tallyReporter.tick(performance.now());
  }
  for (const e of game.events) handle(e);
  botDebug?.observe(game);
  battlePerformance.end("events", eventStart);
  const feedbackStart = battlePerformance.begin();
  battlefield.step(game);
  battlePerformance.end("feedback", feedbackStart);
}
// `every`: how many ticks between frames, so a review can skip along where nobody looks.
function advanceReview(ticks: number, every = 1) {
  if (!renderReview || !started || paused || !Number.isInteger(ticks) || ticks < 0 || ticks > 900) throw Error("Invalid review advance");
  for (let i = 0; i < ticks && !paused && game.phase === "playing"; i++) {
    stepSimulation();
    renderer.deathView = combatFeedback.camera(game, game.tick, weaponAim(game.localPlayer));
    if ((ticks - 1 - i) % every === 0) renderer.draw(game, 1, every / 30, params.has("overview"));
  }
  accumulator = 0;
  hud(performance.now());
  updateTrainingMarker();
  return { tick: game.tick, frames: reviewFrames };
}
function combatReview(stage: string) {
  if (!renderReview || map.id !== "railhead" || !["hit", "dying", "death", "respawn", "assist", "kill"].includes(stage))
    throw Error("Unknown combat review");
  reviewManual = true;
  keys.clear();
  buttons.triggerDown =
    buttons.fire =
    buttons.aim =
    buttons.reload =
    buttons.mantle =
    buttons.grenade =
    buttons.smoke =
    buttons.melee =
      false;
  buttons.pendingEquip = buttons.pendingArtillery = undefined;
  buttons.pendingRedeploy = false;
  preferredFirstPerson = true;
  chosenLoadout = "rifleman";
  start();
  game.commandOverride = () => idle();
  const player = game.localPlayer,
    ally = game.players[1],
    enemy = game.players[game.teamSize];
  // An open lane in Railhead's north-west corner, clear of both spawns.
  for (const [p, x, z] of [
    [player, -20, -1],
    [ally, -17, -1],
    [enemy, -20, -13],
  ] as const) {
    // The training rifle takes four rounds to kill, so one hit leaves a wound to show.
    const faction = p.faction;
    p.faction = "trainingBlue";
    equipLoadout(p, "rifleman", "trainer");
    p.faction = faction;
    Object.assign(p, {
      x,
      y: groundHeight(x, z, map),
      z,
      vx: 0,
      vz: 0,
      protectedUntil: 0,
      command: { ...idle(), firstPerson: p.id === game.localPlayerId },
    });
  }
  if (stage === "death" || stage === "dying") {
    game.selectLoadout(player, "marksman");
    buttons.aim = true;
  }
  yaw = player.yaw = 0;
  pitch = player.pitch = 0;
  renderer.remember(game);
  const shoot = (source: Soldier, target: Soldier, count: number) => {
    for (let i = 0; i < count; i++) {
      if (game.tick < source.nextShot) advanceReview(source.nextShot - game.tick);
      const dx = target.x - source.x,
        dz = target.z - source.z;
      source.yaw = Math.atan2(dx, -dz) - source.recoilYaw;
      source.pitch = Math.atan2(target.y + 1.1 - source.y - eyeHeightOf(source), Math.hypot(dx, dz)) - source.recoilPitch;
      if (source.id === 0) {
        yaw = source.yaw;
        pitch = source.pitch;
      }
      // Sights up, so the review round is aimed rather than spread from the hip.
      source.aimMotion = { tick: -1e9, from: 1, to: 1, duration: 6 };
      const hp = target.hp;
      game.events = [];
      game.fire(source);
      for (const e of game.events) handle(e);
      advanceReview(2);
      if (target.hp >= hp) throw Error("Combat review round did not hit its target");
    }
  };
  if (stage === "assist") {
    shoot(player, enemy, 1);
    shoot(ally, enemy, 3);
  } else if (stage === "kill") shoot(player, enemy, 4);
  else {
    shoot(enemy, player, stage === "hit" ? 1 : 4);
    if (stage !== "hit") advanceReview(stage === "respawn" ? redeployTicks : stage === "dying" ? 1 : 20);
  }
  renderer.remember(game);
  hud(performance.now());
  return { hp: player.hp, assists: player.assists, tick: game.tick };
}
// At most this many simulation ticks run in one frame, and navigation
// rebuilds after explosions get this many milliseconds of each frame.
const maxCatchUpTicks = 2,
  navigationFrameMs = 3;
// In co-op a tick only sends an input, and the server walks the soldier in
// real time, so a long frame still sends every input it owed (up to 0.2 s);
// dropping them would leave the server's soldier ahead of the page's.
const coopCatchUpTicks = 6;

// The sergeant's beckon, drawn as a co-op player's regroup call is.
function sergeantCalls() {
  if (!training?.basic) return undefined;
  const calls: RallyPoint[] = [],
    at = game.players[sergeantId];
  calls[sergeantId] = { at: { x: at.x, y: at.y, z: at.z }, tick: training.basic.beckonAt, beckon: true };
  return calls;
}
const basicKeyDown = (key: BasicKey["key"]) =>
  key === "look"
    ? performance.now() - lookedAt < 160
    : key === "aim"
      ? buttons.aim
      : key === "fire"
        ? buttons.triggerDown
        : key === "crouch"
          ? held("crouch") || crouchInput.active
          : key === "forward" || key === "backward"
            ? steer().z * (key === "forward" ? 1 : -1) > 0.4
            : key === "left" || key === "right"
              ? steer().x * (key === "right" ? 1 : -1) > 0.4
              : key === "sprint"
                ? held("sprint") || !!padPlay?.sprinting
                : held(key);
function updateTrainingMarker() {
  if (!training) return;
  basicView?.update(
    training.basic,
    game,
    settings,
    started && !paused && !tacticalMap.open && !held("scoreboard") && !params.has("overview"),
    renderer.glasses > 0.5,
    basicKeyDown,
  );
  const p = game.localPlayer;
  const cue =
    !paused &&
    !held("scoreboard") &&
    !tacticalMap.open &&
    p.hp > 0 &&
    !params.has("overview") &&
    !(scoped(p) && sighted(p, game.tick, true)) &&
    !periscopeRaised(p)
      ? trainingCue(training, game)
      : undefined;
  trainingMarker?.update(renderer, game, cue);
}

// An error thrown anywhere in a frame must not end the loop, or the battle
// would stand still for good. The next frame is asked for first; the error is
// still reported.
let frameErrors = 0;
// Holds frames to an even pace on fast displays.
const pacer = new FramePacer();
const measuringQuality = () => qualityChoice === "auto" && !autoQualityStored;
function frame(now: number) {
  requestAnimationFrame(frame);
  pacer.free = !pacingEnabled() || renderReview || coopSmoke || measuringQuality();
  if (!pacer.due(now)) return;
  const begun = performance.now();
  renderer?.frameBegin();
  try {
    runFrame(now);
  } catch (error) {
    if (frameErrors++ < 5) console.error("Frame failed", error);
    fieldReports.error(error, "frame");
    last = Math.max(last, now);
  }
  renderer?.drawFrame(now);
  const battle = started && !paused;
  pacer.ran(now, performance.now() - begun, battle, renderer?.dynamicResolution?.room ?? { less: false, more: false });
}
// The rifle's wander in the sights, added to the look as the mouse's moves are.
function steadyScope(dt: number, now: number) {
  const p = game.localPlayer;
  const sights = !tacticalMap.open && !autoplay && p.hp > 0 && !p.downed && scoped(p) && sighted(p, game.tick, true);
  if (sights && !inScope) scopedSince = now;
  inScope = sights;
  const brace = sights ? lmgBrace(p, game.map) : undefined;
  const step = scopeSteady.step(dt, {
    scoped: sights,
    stance: brace ?? (p.crouched ? "crouched" : "standing"),
    moving: Math.hypot(p.vx, p.vz) > 0.4,
    hold: held("sprint"),
    sinceShot: (game.tick - p.lastShotAt) / 30,
    wound: 1 - p.hp / 100,
  });
  yaw += step.yaw;
  pitch = Math.max(-1.1, Math.min(1.1, pitch + step.pitch));
  if (step.cue === "inhale") breathHintShown = false;
  if (step.cue && audio) playScopeBreath(audio, step.cue);
}
// What the glasses would call now: the mark under the cross and why not.
function glassesTarget() {
  const p = game.localPlayer;
  return glassesMark(game.map, (a, b) => game.collision.ray(a, b), p, yaw, pitch, artilleryReach(game, p, {}));
}
// Valour (src/valour.ts): its key takes the trench gun, or lays the line for a
// fighter once that is paid for; pressed again, it takes the plate if he can
// pay for that, or else the gun, instead.
const valourInstead = () =>
  valourTiers(game).find((t) => t.kind === (valourReady(game, game.localPlayer)?.kind === "iron" ? "iron" : "trenchGun"))!;
function pressValour() {
  const p = game.localPlayer;
  if (p.hp <= 0 || p.downed || mapTraits(game.map).practice) return;
  const strafe = valourTiers(game).find((t) => t.kind === "strafe");
  if (!strafe || valourOf(p) < strafe.cost || buttons.markingStrafe) return spendValourOn({ kind: valourInstead().kind });
  buttons.fire = buttons.aim = buttons.placingGun = false;
  buttons.markingStrafe = true;
}
// Hold the Line: what he builds between waves (src/app/hold-view.ts).
let lastBuilt: WorkKind = "sandbags",
  // The gun about to be set up, drawn where it would stand from the next frame.
  holdGhost: ReturnType<HoldView["draw"]>;
const holdOwnGun = () => setsUpKit(game.localPlayer) && !game.localPlayer.emplacementLost;
function openBuilding(open: boolean) {
  if (buttons.building) lastBuilt = buttons.building;
  buttons.building = open ? lastBuilt : undefined;
  if (!open) return;
  buttons.fire = buttons.aim = buttons.triggerDown = buttons.placingGun = buttons.markingStrafe = false;
  if (glasses) lowerGlasses();
}
function placeWork() {
  const order = buildOrder(game.localPlayer, buttons.building!, yaw, pitch);
  if (!workSite(game, game.localPlayer, order).reason) buttons.pendingBuild = order;
  else audio?.fieldTelephone("ready", 0.02);
}
function drawHold() {
  if (game.hold) nightfall(game);
  holdGhost = holdView.draw(renderer, game, !!game.hold && !paused && !tacticalMap.open && !glasses, buttons.building, yaw, pitch, {
    build: keyLabel(settings.bindings.emplace),
    ownGun: holdOwnGun(),
  });
}
function strafeOrder(): ValourOrder {
  const at = glassesMark(game.map, (a, b) => game.collision.ray(a, b), game.localPlayer, yaw, pitch, strafeRules.range);
  return { kind: "strafe", ...(at ? { x: at.x, z: at.z } : {}), yaw };
}
function spendValourOn(order: ValourOrder) {
  const reason = valourReason(game, game.localPlayer, order);
  if (!reason) {
    buttons.pendingValour = order;
    buttons.markingStrafe = false;
    buttons.fire = buttons.triggerDown = false;
    return;
  }
  audio?.fieldTelephone("ready", 0.02);
  artilleryNotice = reason.toUpperCase();
  artilleryNoticeUntil = performance.now() + 1800;
}
function drawValour(now: number) {
  const marking = buttons.markingStrafe && !paused && !tacticalMap.open && !glasses;
  const order = marking ? strafeOrder() : undefined;
  valourView.draw(
    renderer,
    game,
    now,
    order && {
      at: order.x === undefined ? null : { x: order.x, z: order.z! },
      yaw,
      reason: valourReason(game, game.localPlayer, order),
      key: keyLabel(settings.bindings.valour),
      instead: valourInstead().name,
    },
  );
}
function glassesReason(ranging: boolean): string | null {
  const p = game.localPlayer;
  // The SOS light needs no mark: it brings the box down in front of his line.
  if (glassesKind === "sos" || glassesKind === "lift") return firePlanReason(game, p, "sos");
  const mark = glassesTarget();
  if (!mark) return "No ground in sight";
  const at = { x: mark.x, z: mark.z };
  if (glassesKind === "flare") return flareTargetReason(game, p, at);
  if (ranging) return artilleryTargetReason(game, p, { ...at, ranging: true });
  return glassesKind === "gas" ? gasStrikeReason(game, p, at) : artilleryTargetReason(game, p, at);
}
// The shell a fire for effect sends, when it isn't high explosive.
const glassesShell = (): ShellKind | undefined => (glassesKind === "shrapnel" || glassesKind === "smoke" ? glassesKind : undefined);
// LMB: a ranging round (a flare at night when flares are picked); RMB: fire for effect.
function glassesCall(ranging: boolean) {
  if (glassesKind === "sos" || glassesKind === "lift") {
    const p = game.localPlayer;
    if (firePlanReason(game, p, "sos")) audio?.fieldTelephone("ready", 0.02);
    else buttons.pendingArtillery = { x: p.x, z: p.z, plan: "sos" };
    return;
  }
  const mark = glassesTarget();
  if (!mark || glassesReason(ranging && glassesKind !== "flare")) {
    audio?.fieldTelephone("ready", 0.02);
    return;
  }
  const at = { x: mark.x, z: mark.z };
  if (glassesKind === "flare") buttons.pendingFlare = at;
  else if (ranging) buttons.pendingArtillery = { ...at, ranging: true };
  else if (glassesKind === "gas") buttons.pendingGas = at;
  else buttons.pendingArtillery = glassesShell() ? { ...at, shell: glassesShell() } : at;
}
function drawGlasses(dt: number) {
  if (glasses && !canRaiseGlasses()) lowerGlasses();
  glassesRaise = Math.max(0, Math.min(1, glassesRaise + (glasses ? dt / 0.35 : -dt / 0.2)));
  renderer.glasses = glassesRaise * glassesRaise * (3 - 2 * glassesRaise);
  hudHost.root.classList.toggle("glasses", glassesRaise > 0.6);
  if (glassesRaise <= 0 || paused) {
    glassesView.hide();
    return;
  }
  const p = game.localPlayer,
    mark = glassesTarget(),
    team = p.team,
    spotting = game.artillery.spotting?.[team];
  const flare = glassesKind === "flare",
    sos = glassesKind === "sos";
  const kind = sos
    ? "SOS"
    : flare
      ? "FLARE"
      : glassesKind === "gas"
        ? gasAgent(game.map).shells.replace(" SHELLS", "")
        : shellKindLabel(glassesShell());
  const refusal = (ranging: boolean) => glassesReason(ranging)?.toUpperCase();
  const firstRefusal = refusal(!flare),
    secondRefusal = flare ? undefined : refusal(false);
  const left = rangingLeft(game, team);
  const readyIn = Math.ceil((game.artillery.readyAt[team] - game.tick) / 30);
  const post = observerPost(game, p);
  const lay = mark && !flare && !sos ? Math.round(layUncertainty(game, team, mark, !!post)) : undefined;
  glassesView.draw(
    {
      raise: renderer.glasses,
      fov: glassesFov,
      kind,
      range: mark ? mark.range : null,
      sector: mark ? artillerySector(game.map, mark).name : undefined,
      primary: sos
        ? { label: firstRefusal ?? "FIRE THE SOS LIGHT", ready: !firstRefusal }
        : flare
          ? { label: firstRefusal ?? "FIRE FLARE", ready: !firstRefusal }
          : { label: firstRefusal ?? `RANGING ROUND (${left} LEFT)`, ready: !firstRefusal },
      // One refusal for both buttons is said once.
      secondary:
        flare || sos || (secondRefusal && secondRefusal === firstRefusal)
          ? undefined
          : {
              label: secondRefusal ?? `FIRE ${kind === "HE" ? "FOR EFFECT" : kind}${lay !== undefined ? ` ±${lay} m` : ""}`,
              ready: !secondRefusal,
            },
      note:
        readyIn > 0 && !flare
          ? `BATTERY READY IN ${readyIn}s`
          : spotting && mark && !rangedOn(game, team, mark) && spotting.burst
            ? "NEW TARGET: RANGE AGAIN"
            : post
              ? `${post.name} · SEE ${opRules.spotRange} m · TIGHTER LAY`
              : undefined,
      fall: spotting?.burst ? fallOfShot(p, spotting.aim, spotting.burst) : undefined,
      keys: `${glassesCalls(game.map).length > 1 ? `${callName()} ${flare ? "FLARE" : kind}  ·  ` : ""}${keyLabel(settings.bindings.glasses)} LOWER  ·  ${keyLabel(settings.bindings.tactical)} MAP`,
    },
    window.innerWidth,
    window.innerHeight,
  );
}
function drawScope(drawTick: number, now: number) {
  const p = game.localPlayer;
  if (paused || tacticalMap.open || p.hp <= 0 || p.downed || !scoped(p) || !firstPersonView(p, true) || renderer.filmCamera) {
    scopeSight.hide();
    return;
  }
  const look = renderReview || autoplay ? weaponAim(p) : { yaw, pitch };
  scopeSight.draw(
    {
      raise: aimBlend(p, drawTick),
      style: reticleFor(p.faction ?? factionFor(game.map, p.team)),
      yaw: look.yaw,
      pitch: look.pitch,
      speed: Math.hypot(p.vx, p.vz),
      kick: recoilPulse(p, drawTick),
      bolt: boltMotion(p, drawTick)?.lift ?? 0,
      breath: scopeSteady.breath,
      holding: scopeSteady.holding,
      steadiness: scopeSteady.steadiness,
      strain: scopeSteady.strain,
      rested: inScope ? lmgBrace(p, game.map) : undefined,
      hint: breathHintShown && inScope && now - scopedSince < 5000 ? keyLabel(settings.bindings.sprint) : undefined,
    },
    now,
    window.innerWidth,
    window.innerHeight,
  );
}
function runFrame(now: number) {
  battlePerformance.frame(now, game?.tick ?? 0, !started || paused);
  rawFrameMs = now - last;
  pads.poll(now);
  if (renderer) fieldReports.pageReady(now);
  fieldReports.frame(rawFrameMs, started && !paused && !document.hidden && game.phase === "playing");
  renderer?.eyeFrame(rawFrameMs, started && !paused && !renderReview);
  renderer?.resolutionFrame(rawFrameMs, started && !paused && !renderReview && !measuringQuality(), pacer.intervalMs);
  if (started && !paused && !renderReview && measuringQuality()) {
    const next = autoQuality.frame(rawFrameMs);
    if (next) renderer.setQuality(next);
    if (autoQuality.done) {
      saveQuality("auto:" + autoQuality.quality);
      autoQualityStored = true;
    }
  }
  const dt = frameSeconds(now, last);
  last = Math.max(last, now);
  if (started) {
    // Shell shock: the near burst whites out, rings and dulls; shaking wanders the aim.
    shellShockView ??= new ShellShockView(el("hud"), renderer.canvas);
    shellShockView.calm = calm;
    shellShockView.digKey = keyLabel(settings.bindings.interact);
    renderer.deathSequenceOn = deathcamAllowed && !calm;
    // A render review's clock is its ticks, so its stills land where it asks.
    shockFrame = shellShockView.update(game.localPlayer, game.tick, renderReview ? (game.tick * 1000) / 30 : now, paused ? 0 : dt, !paused);
    renderer.knock = shockFrame.knock;
    if (!paused && !renderReview) {
      // Heard from where the camera is: the comrade on screen while you wait.
      battlefield.watching = renderer.spectating;
      const watched = game.localPlayer.hp <= 0 && renderer.spectating !== null ? game.players[renderer.spectating] : undefined,
        p = watched ?? game.localPlayer,
        view = watched ? (renderer.watchedLook ?? weaponAim(p)) : weaponAim(p);
      audio?.listener(
        { x: p.x, y: p.y + eyeHeightOf(p), z: p.z },
        (watched ? null : combatFeedback.camera(game, game.tick, view))?.yaw ?? view.yaw,
        (watched ? null : combatFeedback.camera(game, game.tick, view))?.pitch ?? view.pitch,
      );
      if (!paused) turnToWatch(game.localPlayer, dt);
      if (!autoplay) {
        yaw += shockFrame.yaw;
        pitch = Math.max(-1.1, Math.min(1.1, pitch + shockFrame.pitch));
      }
      if (shockFrame.grit) audio?.helmetGrit(0.25 + shockFrame.grit * 0.3);
      audio?.muffle(Math.max(battlefield.state(game.tick).muffle, renderer.deathFrame?.muffle ?? 0, shockFrame.muffle));
      if (audio && scored()) audio.music.update(situation(game));
      // A co-op page may be on a half tick, and draw no whole one for a while.
      const wholeTick = Math.floor(game.tick);
      const mined = mineLine(game);
      if (mined) {
        callout = mined;
        calloutUntil = performance.now() + 400;
      }
      const tremble = mineTremble(game);
      if (tremble && now - mineTrembled > 260) {
        if (!mineTrembled) audio?.mineTremble((game.mine!.at - game.tick) / 30, 0.5 * mineHeard({ ...game.mine!, y: 0 }, p).level);
        mineTrembled = now;
        // Felt the same all along both lines.
        renderer.battle().core.shake(renderer.camera.getPosition(), tremble * 0.32);
      }
      if (wholeTick % 6 === 0) audio?.surroundings(enclosure(game.map, p));
      if (game.map.fort) audio?.fortRoom(fortAcoustics(game.map.fort, p));
      if (game.rain && wholeTick % 15 === 0) audio?.rain(true, rainIntensity(game.tick / 30));
      if (audio && wholeTick % 2 === 0) {
        const ear = { x: p.x, y: p.y + eyeHeightOf(p), z: p.z },
          mine = p.hp > 0 ? p.tank : undefined;
        audio.tanks.update(
          game.tanks.list
            .flatMap((t) => {
              const own = t.id === mine,
                voice = tankEngineVoice(t, ear, own);
              return voice
                ? [
                    {
                      id: t.id,
                      at: own ? ear : { x: t.x, y: t.y + 1.2, z: t.z },
                      voice,
                      own,
                      d: own ? -1 : Math.hypot(t.x - ear.x, t.z - ear.z),
                    },
                  ]
                : [];
            })
            .sort((a, b) => a.d - b.d),
          started && game.phase === "playing" && !paused,
        );
        const riding = p.hp > 0 ? p.sidecar : undefined;
        if (game.sidecars.list.length)
          audio.motorcycles.update(
            game.sidecars.list
              .flatMap((b) => {
                const own = b.id === riding,
                  voice = sidecarEngineVoice(b, ear, own);
                return voice
                  ? [
                      {
                        id: b.id,
                        at: own ? ear : { x: b.x, y: b.y + 0.5, z: b.z },
                        voice,
                        own,
                        d: own ? -1 : Math.hypot(b.x - ear.x, b.z - ear.z),
                      },
                    ]
                  : [];
              })
              .sort((a, b) => a.d - b.d),
            started && game.phase === "playing" && !paused,
          );
      }
      if (wholeTick % 3 === 0 && game.mission?.air) {
        const note = engineNote(game.mission);
        audio?.aircraft(note.level, note.pitch);
      } else if (wholeTick % 3 === 0 && renderer.skyLifeOn) {
        const drone = aircraftDrone(aircraftAt(game.map, game.tick / 30, skyPlanes), { x: p.x, y: p.y + eyeHeightOf(p), z: p.z });
        const ear = { x: p.x, y: p.y + eyeHeightOf(p), z: p.z },
          called = missionAircraft(
            game.mission?.planes?.filter((q) => q.side !== "wreck"),
            game.tick,
            strafeAircraft(game.strafes, game.tick, game.map),
          );
        const dive = called.length ? aircraftDrone(called, ear) : undefined;
        audio?.aircraft(drone.level + (dive ? dive.level + strafeRoar(called, ear) : 0), dive?.pitch ?? drone.pitch);
      }
      gasAudio.volume(audioVolume);
      gasAudio.update(game.localPlayer.hp > 0 && masked(game.localPlayer, game.tick), gasScreen.breath, gasScreen.kind);
      steadyScope(dt, now);
      applySimWorker(dt);
      accumulator += dt;
      let steps = 0;
      // All of this frame's ticks share one navigation rebuild budget.
      if (!coopMode) game.navigationDeadline = performance.now() + navigationFrameMs;
      const step = stepSeconds(),
        catchUp = coopMode ? coopCatchUpTicks / 30 : maxCatchUpTicks / 30,
        most = Math.round(catchUp / step);
      while (accumulator >= step && steps++ < most && !(simWorker && simWorker.inFlight + steps > simWorkerAhead / simWorker.stepTicks)) {
        accumulator -= step;
        stepSimulation();
        if (paused) break;
      }
      simWorker?.flush();
      if (!coopMode) game.navigationDeadline = Infinity;
      // After a long frame, catch up over the next frames instead of
      // running a burst of ticks that makes the next frame long too. A
      // machine that can't keep up runs slower rather than spiralling.
      accumulator = Math.min(accumulator, catchUp);
    }
    renderer.artilleryPreview = null;
    renderer.machineGunPreview = buttons.placingGun && !paused && !tacticalMap.open ? placementFor(game, game.localPlayer, yaw) : holdGhost;
    // Ticks still owed are drawn at the latest state rather than extrapolated.
    // A worker's ticks come back a little after the frame that sent them, so
    // the screen keeps its own clock across those instead of the accumulator's.
    const alpha =
      coopState.client?.alpha(now) ??
      (simWorker && simWorkerReady
        ? Math.max(0, Math.min(1, 1 - (game.tick - simWorker.playout.shown) / (simWorkerSpan || 1)))
        : Math.min(1, accumulator * 30));
    // Co-op and the worker draw between states half a tick apart or more; every clock runs across that gap.
    renderer.tickSpan = coopState.client?.span ?? (simWorker && simWorkerReady ? simWorkerSpan : 1);
    renderer.soldierLead = coopState.client?.lead ?? 0;
    // The worker's soldier takes the mouse's look a frame late: this page's
    // copy turns with it now, where nothing but the mouse turns him.
    if (simWorker && !autoplay) {
      const p = game.localPlayer;
      if (p.hp > 0 && !p.downed && !p.mantle && !p.melee && p.mountedGun === undefined && p.tank === undefined && p.sidecar === undefined) {
        p.yaw = yaw;
        p.pitch = Math.max(-1.1, Math.min(1.1, pitch));
      }
    }
    const drawTick = renderer.drawTick(game, alpha);
    renderer.cameraReaction = battlefield.state(drawTick, cameraReactions && !calm && !paused);
    const drawStart = battlePerformance.begin();
    renderer.deathView = combatFeedback.camera(game, drawTick, weaponAim(game.localPlayer));
    introCamera(drawTick);
    if (renderer.flightView) renderer.flightView.mouse = autoplay && !reviewManual ? undefined : { yaw, pitch };
    renderer.draw(
      game,
      alpha,
      // A filmed set piece moves only when the review advances it, so its
      // frames don't depend on how long the software GPU took over the last.
      paused || (renderer.filmCamera && !intro) ? 0 : dt,
      !coopMode && params.has("overview"),
      !paused ? coopState.client?.predict(game, yaw, pitch, preferredFirstPerson, accumulator / stepSeconds(), now) : undefined,
      coopMode ? coopState.salutes : undefined,
      coopMode ? coopState.rallies : sergeantCalls(),
    );
    drawScope(drawTick, now);
    drawGlasses(dt);
    // At a field gun the look is where the handwheels have got the gun to.
    const laidGun = coopState.client ? mountedGun(game, game.localPlayer) : undefined;
    if (laidGun?.field) ({ yaw, pitch } = laidGun);
    updateTrainingMarker();
    updateDeathScreen(now);
    killerPin.draw(renderer, game, drawTick, !paused && !held("scoreboard") && !tacticalMap.open, spectator.current !== null);
    drawValour(now);
    drawHold();
    drawFlight(drawTick, dt);
    ironView.draw(game, !paused, audio);
    sectionView.draw(renderer, game, !paused && !tacticalMap.open && !glasses);
    updateSoundCues(now);
    introOverlay(drawTick);
    // The minimap turns with the view every frame, not at the HUD's 20 Hz.
    // The mouse's own yaw, so it never waits for a tick; a bot-driven review follows the soldier.
    if (!battleSidebar.hidden && game.localPlayer.hp > 0) minimap.turn(autoplay && !reviewManual ? game.localPlayer.yaw : yaw);
    // Enemies a sniper on your side has hit (src/soldier-classes.ts).
    markHud.draw(
      renderer,
      game.localPlayer,
      game.players,
      drawTick,
      !paused &&
        !held("scoreboard") &&
        !tacticalMap.open &&
        game.localPlayer.hp > 0 &&
        !(scoped(game.localPlayer) && sighted(game.localPlayer, game.tick, true)) &&
        !periscopeRaised(game.localPlayer),
    );
    if (coopHud) {
      const player = game.localPlayer;
      // In a split squad the friends on the other side are enemies: no markers.
      // Teammates on your side; in a public battle, your squad (src/player-squads.ts).
      const others = mates(player.id, coopState.humans, coopState.connected, coopState.pings).filter(
        (m) => game.players[m.seat]?.team === player.team && (!battleMode || playerSquad(m.seat) === playerSquad(player.id)),
      );
      const playing = !paused && !held("scoreboard") && !tacticalMap.open && player.hp > 0;
      const hearSignal = !paused && game.phase === "playing" && coopState.connected[player.id];
      coopRallyVoices.step(
        drawTick,
        coopState.rallyTicks,
        hearSignal ? (seat) => battlefield.coopVoice(game, seat, "on-me", coopState.rallies[seat]?.at) : undefined,
      );
      coopSaluteVoices.step(drawTick, coopState.salutes, hearSignal ? (seat) => battlefield.coopVoice(game, seat, "hold-line") : undefined);
      const showMarkers = playing && !(scoped(player) && sighted(player, game.tick, true)) && !periscopeRaised(player);
      coopHud.draw(
        renderer,
        player,
        others.map((mate) => {
          const soldier = game.players[mate.seat],
            crewed = soldier.tank;
          return { mate, soldier, tank: crewed === undefined ? undefined : game.tanks.list.find((t) => t.id === crewed) };
        }),
        drawTick,
        coopState.salutes,
        showMarkers,
      );
      // The newest regroup call among the other players.
      const rally = others
        .map((m) => coopState.rallies[m.seat])
        .reduce<RallyPoint | null>((a, r) => (r && (!a || r.tick > a.tick) ? r : a), null);
      coopHud.drawRally(renderer, player, showMarkers && hearSignal ? rally : null, drawTick);
      // Spots by you and your squad: an enemy where he is now, else the place.
      const spots = [player.id, ...others.map((m) => m.seat)].flatMap((seat) => {
        const mark = coopState.spots[seat];
        if (!spotShowing(mark, drawTick)) return [];
        const enemy = mark.enemy !== undefined ? game.players[mark.enemy] : undefined;
        if (mark.enemy !== undefined && (!enemy || enemy.hp <= 0)) return [];
        return [{ at: enemy ?? mark.at, enemy: !!enemy }];
      });
      coopHud.drawSpots(renderer, player, showMarkers ? spots : []);
      coopHud.salutes(game.tick, player.id, coopState.salutes, playing && coopState.connected[player.id], others);
      coopHud.connection(coopState.client && game.phase === "playing" ? coopState.client.connection(now) : undefined, others);
      if (netProfile?.recording) {
        if (netProfile.elapsedMs > maxNetProfileMs) saveNetProfile("15 minute limit");
        else coopHud.recording(netProfile.elapsedMs);
      }
    }
    battlePerformance.end("presentation", drawStart);
    if (now - uiTime > 50) {
      const hudStart = battlePerformance.begin();
      hud(now);
      battlePerformance.end("hud", hudStart);
      uiTime = now;
    }
  }
}
padPlay = new PadPlay({
  settings,
  get game() {
    return game;
  },
  get canvas() {
    return renderer.canvas;
  },
  get playing() {
    return started && !paused && !trainingDebriefOpen && game.phase === "playing";
  },
  get look() {
    return { yaw, pitch };
  },
  get glasses() {
    return glasses;
  },
  get inScope() {
    return inScope;
  },
  get scoped() {
    return scoped(game.localPlayer);
  },
  map: tacticalMap,
  callKey: mapCallKey,
  get voting() {
    return !!coopState.client && coopState.vote?.mine === null;
  },
  deployStep(by) {
    if (game.localPlayer.hp > 0) return false;
    const options = deployOptions(hudHost, game.localPlayer);
    if (options.length < 2) return false;
    const at = options.findIndex((o) => o.id === deployPick.choice);
    deployPick.choice = options[(Math.max(0, at) + by + options.length) % options.length].id;
    return true;
  },
  get works() {
    return buildChoices(game).length;
  },
  get next() {
    return !!training?.basic || game.hold?.phase === "build";
  },
  get other() {
    const p = game.localPlayer,
      crew = game.mission?.air;
    if (crew) return crew.pilot === p.id ? "sidearm" : "primary";
    return p.equippedSlot === "sidearm" ? "primary" : "sidearm";
  },
  turn(across, up) {
    chuteLook = performance.now();
    if (training?.basic && across) lookedAt = performance.now();
    yaw += across;
    pitch = Math.max(-1.1, Math.min(1.1, pitch + up));
  },
  pause,
  wake: () => audio?.wake(),
  handsChanged() {
    updateControlHints();
    updateBriefControls();
    tacticalMap.setShortcut(keyLabel(settings.bindings.tactical));
  },
});
const hudHost: HudHost = {
  get artilleryNotice() {
    return artilleryNotice;
  },
  get artilleryNoticeUntil() {
    return artilleryNoticeUntil;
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
    displayedFeed = v;
  },
  get displayedHud() {
    return displayedHud;
  },
  get displayedIdentity() {
    return displayedIdentity;
  },
  set displayedIdentity(v) {
    displayedIdentity = v;
  },
  get displayedScoreboard() {
    return displayedScoreboard;
  },
  set displayedScoreboard(v) {
    displayedScoreboard = v;
  },
  get el() {
    return el;
  },
  get emptyFlameNotice() {
    return emptyFlameNotice;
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
  get gasWarning() {
    return gasWarning;
  },
  get heatGauge() {
    return heatGauge;
  },
  get held() {
    return held;
  },
  get hitUntil() {
    return hitUntil;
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
  get minimapGas() {
    return minimapGas;
  },
  get nextChargeBreath() {
    return nextChargeBreath;
  },
  set nextChargeBreath(v) {
    nextChargeBreath = v;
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
    paused = v;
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
    spectateStep = v;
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
  get training() {
    return training;
  },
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
const coopSessionHost: CoopSessionHost = {
  headquarters,
  leaveFor,
  get accumulator() {
    return accumulator;
  },
  set accumulator(v) {
    accumulator = v;
  },
  get audio() {
    return audio;
  },
  set audio(v) {
    audio = v;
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
    chosenLoadout = v;
  },
  get clear() {
    return clear;
  },
  get coopEarlyHits() {
    return coopEarlyHits;
  },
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
    coopRoomSetup = v;
  },
  get coopRoomTeamSize() {
    return coopRoomTeamSize;
  },
  set coopRoomTeamSize(v) {
    coopRoomTeamSize = v;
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
    game = v;
  },
  get handle() {
    return handle;
  },
  get hitUntil() {
    return hitUntil;
  },
  set hitUntil(v) {
    hitUntil = v;
  },
  get loadoutPicker() {
    return loadoutPicker;
  },
  set loadoutPicker(v) {
    loadoutPicker = v;
  },
  get map() {
    return map;
  },
  get menu() {
    return menu;
  },
  get musterLast() {
    return musterLast;
  },
  set musterLast(v) {
    musterLast = v;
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
    nextPicking = v;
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
    paused = v;
  },
  get pitch() {
    return pitch;
  },
  set pitch(v) {
    pitch = v;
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
    onlineHonours = v;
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
    started = v;
  },
  get tanksOn() {
    return tanksOn;
  },
  get yaw() {
    return yaw;
  },
  set yaw(v) {
    yaw = v;
  },
};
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
    audioVolume = v;
  },
  get autoQuality() {
    return autoQuality;
  },
  set autoQuality(v) {
    autoQuality = v;
  },
  get autoQualityStored() {
    return autoQualityStored;
  },
  set autoQualityStored(v) {
    autoQualityStored = v;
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
    cameraReactions = v;
  },
  get chooseKit() {
    return chooseKit;
  },
  get chosenLoadout() {
    return chosenLoadout;
  },
  set chosenLoadout(v) {
    chosenLoadout = v;
  },
  get chosenSide() {
    return chosenSide;
  },
  set chosenSide(v) {
    chosenSide = v;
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
    coopRoomDifficulty = v;
  },
  get demo() {
    return demo;
  },
  get difficulty() {
    return difficulty;
  },
  set difficulty(v) {
    difficulty = v;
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
    followedRoom = v;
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
    pageVersus = v;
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
    qualityChoice = v;
  },
  get qualityLabel() {
    return qualityLabel;
  },
  get rainOn() {
    return rainOn;
  },
  set rainOn(v) {
    rainOn = v;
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
    started = v;
  },
  get tallyAdded() {
    return tallyAdded;
  },
  get tanksOn() {
    return tanksOn;
  },
  set tanksOn(v) {
    tanksOn = v;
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
  get trainingReset() {
    return trainingReset;
  },
  set trainingReset(v) {
    trainingReset = v;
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

try {
  installReviewHooks({
    renderReview,
    map,
    get reviewFrames() {
      return reviewFrames;
    },
    get started() {
      return started;
    },
    set started(v) {
      started = v;
    },
    get game() {
      return game;
    },
    get paused() {
      return paused;
    },
    get preferredFirstPerson() {
      return preferredFirstPerson;
    },
    set preferredFirstPerson(v) {
      preferredFirstPerson = v;
    },
    combatFeedback,
    get renderer() {
      return renderer;
    },
    training,
    get reviewManual() {
      return reviewManual;
    },
    get glasses() {
      return glasses;
    },
    set glasses(v) {
      glasses = v;
    },
    set reviewManual(v) {
      reviewManual = v;
    },
    keys,
    get yaw() {
      return yaw;
    },
    set yaw(v) {
      yaw = v;
    },
    get pitch() {
      return pitch;
    },
    set pitch(v) {
      pitch = v;
    },
    advanceReview,
    handle,
    start,
    showTrainingDebrief,
    combatReview,
    battlefield,
    hud,
    get filmAnchor() {
      return filmAnchor;
    },
    set filmAnchor(v) {
      filmAnchor = v;
    },
    params,
    get recording() {
      return recording;
    },
    coopReview,
    get audio() {
      return audio;
    },
  });
  menu(
    map.mission ? missionBriefs[map.mission.id].name : coopMode ? `${map.name} · co-op` : map.name,
    (battleMode
      ? "Players on both sides, bots filling every empty place; the battle moves to the next battlefield after each round. "
      : coopMode
        ? `Two to four players fight side by side, each from their own desktop browser; more can join while a round runs. See Controls for “Hold the line!” and “On me.” `
        : "") +
      (training
        ? "Sergeant Hobbs takes you from your first step to your first assault: move, shoot, throw, charge, call the guns, save a man, go over the top."
        : map.mission
          ? `${missionBriefs[map.mission.id].line} ${missionBriefs[map.mission.id].players}, three stars.`
          : ctfMode && !ctfOnly(map)
            ? `Capture the flag across the trench lines. Raid any of the enemy's three flags, carry it back to your support trench and defend your own. ${teamSize} soldiers per team · first to ${ctfRules.captureLimit} captures or eight minutes.${map.night ? " After dark you see about fifteen meters." : ""}`
            : mapBriefing(map, teamSize)),
    coopMode ? "Join squad" : training ? "Fall in" : "Begin operation",
    start,
    battleMode
      ? `<p id="coop-status" role="status">Public battle at ${map.name}: other players on both sides, bots in every empty place. You join the side that needs soldiers. Choose your kit; you deploy as soon as the battlefield is ready.</p>`
      : coopMode
        ? `${coopRoom && squadCode(coopRoom) ? `<p class="squad-code-line">Squad <b class="squad-code">${squadCode(coopRoom)}</b> · everyone in this squad sees the same name</p>` : ""}<p id="coop-status" role="status">${coopRoom && isSquadRoom(coopRoom) ? "Choose your kit, then press Join squad. Until someone joins, the squad isn't listed and nobody can find it." : "Choose your kit before joining."}</p><details class="training-settings coop-battlefields"><summary>Choose the battlefield · your teammate joins you there</summary>${battlefieldChoices()}</details>${modeChoice(chosenMap, gameMode, params)}${map.mission ? `<div class="brief"><b>YOUR ORDERS</b>${starsHTML(missionRecords()[map.mission.id])}${missionOrders(map.mission.id)}</div>` : ""}`
        : training
          ? `<details class="training-settings"><summary>Choose another battlefield</summary>${battlefieldChoices()}</details>`
          : `${careerCounts ? recordCard(career, factionFor(map, "blue"), preferredFirstPerson, ownName() ?? recordSeed) : ""}<h2 class="step-head" id="battlefields"><span class="step" aria-hidden="true"></span> Choose a battlefield</h2>${battlefieldChoices()}${modeChoice(chosenMap, gameMode, params)}${nameControlHTML(soldierTitle(firstSoldier()))}<div class="brief"><h2 class="step-head"><span class="step" aria-hidden="true"></span> Read your orders</h2>${operationOrderHead(firstSoldier(), map, recordSeed)}<b>${orderHeadings.intention} / ${map.mission ? missionBriefs[map.mission.id].name.toUpperCase() : ctfMode ? "CAPTURE THE FLAG" : map.hold ? "HOLD THE LINE" : map.offensive ? "ATTACK AND DEFEND" : map.scoring === "domination" ? "DOMINATION" : map.scoring === "eliminations" ? "HOLD THE LINE" : "CAPTURE"}</b>${map.mission ? starsHTML(missionRecords()[map.mission.id]) + missionOrders(map.mission.id) : ""}<p>${map.mission ? "" : ctfMode ? ctfBrief({ map }) : map.hold ? holdBrief({ map }) : map.offensive ? offensiveBrief(map) : map.scoring === "domination" ? `Capture flags ${map.sectors[0].id}–${map.sectors.at(-1)!.id}. Each uncontested flag earns one point every three seconds. Neutral flags take 15 seconds to capture alone; each extra soldier on the flag speeds it up, to twice as fast with five. Enemy flags must first be neutralized. Stay near the flag with a clear path to it. First to 300 points wins, or the higher score after eight minutes. Kills do not award team points.` : map.scoring === "eliminations" ? "Eliminate exposed enemies from the firing step. The trench floor hides you from opposing trenches. Near misses can drive bots into cover, opening a chance to advance." : "Hold sectors A, B, and C to earn points."}</p><b>${orderHeadings.method} / ENGAGE</b><p>${trained ? "You know the drill from training." : "New to the front? Basic training teaches you the lot in about seven minutes."} Controls lists every key.${map.terrain ? (map.id === "trenches" ? " Shoot and throw over the trench lip from the raised firing steps." : " Use ruined walls and sunken approaches for cover.") : ""}</p><b>${orderHeadings.administration} / SURVIVE</b><p>${map.sky ? "Press Q to open the floor plan. Stair towers at each end and amidships climb to the gallery and the top walk; the engine stations' stairs reach the gallery. Rails keep you aboard, and grenades break only crates." : map.artillery === false ? "Press Q to open the floor plan. Use the service passage or sunken yard to go around a blocked gallery. Grenades can break timber cover." : `Artillery: when the gold ARTILLERY READY banner shows, press ${keyLabel(settings.bindings.glasses)} to raise your field glasses. Left-click sends a ranging round onto the ground under the cross; watch where it bursts, mark the target again and right-click to fire for effect, about ${artilleryRules.warning / 30} seconds later. Anything you can see is in reach. ${keyLabel(settings.bindings.tactical)} opens the map for a blind call on a sector 15–70 m away. Ready 10 seconds in, then once a minute, shared with your side. Press F to switch to shrapnel (air bursts over men in the open) or smoke shells (a screen)${gasMap(map) ? `, or ${gasAgent(map).shells.toLowerCase()}` : ""}.`}${map.navalGunfire ? ` ${factions[factionFor(map, map.navalGunfire.team)].name}'s guns are the warships offshore. They fire flat and cannot reach dead ground behind the ridges or down the gullies; those sectors are dimmed on the map.` : ""}${map.mission ? "" : ` Badly wounded, you go down and bleed: crawl, fire your pistol and wait for a comrade to bandage you, or hold ${keyLabel(settings.bindings.interact)} to give up. Hold it beside a downed comrade to save them. You redeploy three seconds after death.`}</p>${supportsTanks(map) ? `<b>${orderHeadings.tanks}</b><p>${tankBrief(keyLabel(settings.bindings.interact))}</p>` : ""}</div>`,
  );

  // A visit that starts by itself keeps the loading cover up; any other reads
  // its briefing while the battlefield is built, with Begin disabled meanwhile.
  const behindCover = (deployed || autoJoin) && !touchVisit.notice && coverUp();
  if (!behindCover) liftCover();
  // (A hidden tab gets no animation frames, so it goes ahead after a second.)
  await new Promise<void>((done) => {
    requestAnimationFrame(() => setTimeout(done));
    setTimeout(done, 1000);
  });
  // On a phone the briefing works by touch, but the battle needs a computer:
  // building it can exhaust a phone's memory, so wait for "Try anyway".
  if (touchVisit.notice) {
    await phoneBriefing();
  }
  // The battlefield is then built in short slices, so the briefing stays live
  // (scrolling, map cards, settings) while it loads. Begin shows the stage.
  // `renderer` is only set once it is whole: input handlers check for it.
  const canvas = document.querySelector<HTMLCanvasElement>("#game")!;
  const device = webGpuWanted() ? await createWebGpuDevice(canvas) : undefined;
  const building = new Renderer(canvas, map, activeQuality(), { deferBuild: true, device });
  const builtQuality = activeQuality();
  await building.buildGradually({
    // Behind the cover nothing on the page needs quick answers, so it is laid faster.
    ...(behindCover ? { budgetMs: coveredSliceMs } : {}),
    onSlice: (stage) => showPreparing(stage),
    ...(params.has("loadTrace") ? { onSlowStep: (stage, ms) => console.info(`Slow battlefield step: ${stage} ${ms.toFixed(0)} ms`) } : {}),
  });
  renderer = building;
  // Render review frames must be whole: draws wait for their shaders in battle.
  if (renderReview || coopSmoke) renderer.patientInBattle = false;
  // The review steps its own frames and looks at the ground they leave.
  // ?groundworker=0 reshapes shelled ground on the page, to compare the two.
  else if (onUnlessOff("groundworker")) renderer.startGroundWorker();
  // Graphics changed while it was building.
  if (activeQuality() !== builtQuality) renderer.setQuality(activeQuality());
  // ?scatter=0 leaves out the near-camera ground scatter, for before/after looks and frame times.
  if (params.get("scatter") === "0") renderer.groundScatterOn = false;
  if (params.get("skyLife") === "0") renderer.skyLifeOn = false;
  if (params.get("botdebug") === "1" && !coopState.client) botDebug = new BotDebugView(document.body);
  // The co-op smoke check runs two clients on a software GPU. Keep the normal
  // input, network and HUD frame loop, with GPU submission covered by render review.
  if (coopSmoke || drawingOff) renderer.app.autoRender = false;
  if (drawingOff)
    setInterval(() => {
      renderer!.app.renderNextFrame = true;
    }, 5000);
  // ?standIns=0 draws every soldier in full; ?standIns=<metres> moves the switch.
  // ?profile: per-frame GPU and draw statistics for `npm run profile`.
  if (params.has("profile")) {
    const profile = new FrameProfile(
      renderer.app,
      () => (started ? game.tick : 0),
      () => renderer!.resolutionScale,
    );
    Object.assign(window, {
      sectorProfile: {
        start: () => profile.start(),
        mark: (label: string) => profile.mark(label),
        stop: () => profile.stop(),
        info: () => profile.info(),
        started: () => started && game.tick > 0,
        warmedUp: () => warmedUp,
        perf: () => battlePerformance.summary(),
        audio: () =>
          audio
            ? {
                ...structuredClone(audio.stats),
                music: structuredClone(audio.music.stats),
                bank: audio.bankStats ? { ...audio.bankStats } : undefined,
              }
            : undefined,
        scene: () => ({
          soldiers: game.players.length,
          alive: game.players.filter((p) => p.hp > 0).length,
          tanks: game.tanks.list.length,
          drawables: renderer!.drawables().total,
          // Static scenery shadow casters merged (src/engine/render/shadow-proxies.ts).
          shadowProxies: renderer!.shadowProxies ? { ...renderer!.shadowProxies } : null,
        }),
        breakdown: () => recordDrawBreakdown(renderer!.app, renderer!.app.root),
      },
    });
    // ?gpuhide=soldiers: what each group costs the GPU's scene pass (src/gpu-hide.ts).
    installGpuHide(renderer.app, renderer.camera.camera!.camera);
  }
  if (params.has("standIns")) renderer.standInDistance = Number(params.get("standIns")) > 0 ? Number(params.get("standIns")) : Infinity;
  let renderStart: number | undefined;
  renderer.app.on("prerender", () => {
    renderStart = started && !paused ? battlePerformance.begin() : undefined;
  });
  // Copy the WebGL surface while its drawing buffer is still available.
  renderer.app.on("postrender", () => {
    battlePerformance.end("renderSubmit", renderStart);
    if (renderStart !== undefined && reviewFrames % 30 === 0) {
      const drawables = renderer.drawables();
      battlePerformance.gauge("drawables", drawables.total);
      for (const [root, n] of Object.entries(drawables.roots)) battlePerformance.gauge(`drawables: ${root}`, n);
    }
    if (started) {
      reviewFrames++;
      recording?.frame(game, rawFrameMs, paused);
    }
  });
  renderer.drive();
  requestAnimationFrame(frame);
  // Build the bot navigation graph, then compile the match's shaders on a
  // stand-in deployment, so the first frames of the battle don't stall on them.
  // Behind the cover the battle waits for both. On a briefing they run in short
  // slices while it is read, and Begin, or a click on another map card, stops
  // them; a match deployed first builds what it still needs itself.
  let coverWaited = false;
  const briefingOver = () => started || leavingForMap || coverWaited;
  const warmUp = function* () {
    if (!coopMode && (bots || training)) yield* prepareNavigationWork(map);
    if (renderReview || coopSmoke) return;
    const standIn = new Game(new WorldCollision(map), true, 30, 12345, undefined, {
      map,
      teamSize: training?.basic ? basicTeamSize : training ? 4 : teamSize,
      humanPlayerIds: [0],
      humanTeam: playerSide(),
      ambientArtillery: false,
      tanks: training ? training.id === "tank" : tanksOn,
      rain: !training && rainOn,
    });
    // One tank a side, so their tracks and hulls have their shaders too.
    if (standIn.tanks.enabled) for (const team of ["blue", "red"] as const) deployTank(standIn, team, standIn.map.spawn[team], 0);
    const at = { ...standIn.map.spawn.blue, y: 5 };
    standIn.tanks.shells.push({ ...at, previous: at, id: 0, tank: 0, actor: 0, team: "blue", vx: 1, vy: 0, vz: 0, remaining: 1 });
    standIn.selectLoadout(standIn.players[0], chosenLoadout);
    standIn.players[0].command.firstPerson = true;
    // A weapon on the ground is drawn unlike one in the hands.
    dropOnDeath(standIn, standIn.players[0]);
    standIn.players[0].weaponDropped = false;
    yield "soldiers";
    yield* renderer.warmShadersWork(standIn);
    warmedUp = true;
  };
  const runWarmUp = async () => {
    if (briefingOver()) return;
    await runSliced(warmUp(), {
      cancelled: briefingOver,
      ...(behindCover ? { budgetMs: coveredSliceMs } : {}),
    }).catch((error) => {
      if (!(error instanceof WorkCancelled)) console.warn("Shader warm-up skipped", error);
    });
  };
  if (behindCover && (deployed || battleMode)) {
    coverProgress(0.82, "Bringing up the men");
    const waiting = window.setInterval(
        () => coverProgress(Math.min(0.97, 0.82 + (0.15 * (performance.now() - warmFrom)) / coveredWarmUpMs)),
        250,
      ),
      warmFrom = performance.now();
    // A slow graphics card is not kept waiting for ever: the rest compiles in the battle.
    await Promise.race([runWarmUp(), new Promise((done) => setTimeout(done, coveredWarmUpMs))]);
    clearInterval(waiting);
    // The stand-ins leave at the end of the frame that drew them last.
    if (warmedUp && !document.hidden)
      await new Promise<void>((done) => renderer.app.once("frameend", () => requestAnimationFrame(() => done())));
    coverWaited = !warmedUp;
    await goOver();
  } else {
    armPrimary();
    "requestIdleCallback" in window
      ? requestIdleCallback(() => void runWarmUp(), { timeout: 2000 })
      : setTimeout(() => void runWarmUp(), 500);
  }
} catch (error) {
  liftCover();
  if (document.pointerLockElement) document.exitPointerLock();
  menu(
    "Unable to initialize",
    "Bellum Magnum needs a desktop browser with WebGL 2, a keyboard and a mouse. " + escapeText(String(error)),
    "Reload",
    () => location.reload(),
  );
  console.error(error);
}
