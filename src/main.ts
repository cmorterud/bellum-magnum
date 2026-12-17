import { layoutOf } from "./ypres-layout";
import { battleEnding, type BattleEnding } from "./battle-endings";
import "./carry-over-start";
import type { DamageKind } from "./combat-history";
import type { HitZone } from "./weapon-stats";
import { crownLevel } from "./vegetation";
import type { DebrisKind } from "./environment-effects";
import { fieldGunRules, fieldGunSpecs } from "./field-gun-stats";
import { loadingFor } from "./field-guns";
import { angleDelta } from "./awareness";
import { emplacementRules, emplacementWeapon, gunAim, kitOwns, mountedGun, nearbyGun, placementFor, setsUpKit } from "./emplacements";
import { applyCoopDestruction, applyCoopSnapshot, CoopClient } from "./coop/client";
import { predictedFire } from "./coop/fire-prediction";
import { CoopHud, mates } from "./coop/hud";
import { difficultyHints, difficultyNames, isSquadRoom, newSquadRoom, squadLink, type SquadListing, squadCode } from "./coop/squads";
import { bindCoopHub, coopHubHTML, runSquadBoard, type CoopHubMap } from "./coop/squad-board";
import {
  coopMapIds,
  coopMapNames,
  coopMapRevision,
  coopProtocol,
  coopSeats,
  coopSetup,
  seatSide,
  seatSides,
  readDifficulty,
  readCoopMode,
  type CoopMode,
  coopTeamSize,
  isCoopMap,
  roomPattern,
  type CoopMapId,
  type CoopSetup,
  type Pings,
  type Presence,
  type RallyPoint,
  type RoomMessage,
  type Snapshot,
} from "./coop/protocol";
import { squadRosterHTML } from "./coop/squad-roster";
import {
  musterCodeHTML,
  musterHTML,
  musterLeader,
  musterMatchHTML,
  musterSeatsHTML,
  musterStatus,
  type MusterMap,
  type MusterView,
} from "./coop/muster";
import { downloadNetProfile, maxNetProfileMs, NetProfileRecorder } from "./coop/net-profile";
import { buildVersionLabel } from "./build-version";
import { CoopVoices } from "./coop/salute";
import { countEvent, eventName } from "./analytics";
import { TallyClient, TallyReporter, boardAllowed, reportingAllowed, type TallyCounts } from "./war-tally";
import { runWarOffice, warOfficeHTML } from "./war-office-board";
import { flightTicks, mortarAim, mortarSpread, mortarTargetBlocked, splashReport } from "./mortar";
import { mortarRules } from "./mortar-stats";
import { heatRules, ventSeconds, type BarrelHeat } from "./weapon-heat";
// Barrel heat for machine guns: fills as the barrel warms, red once it seizes.
const heatGauge = (b: BarrelHeat) =>
  `<div class="barrel-heat${b.overheated ? " overheated" : b.heat > 0.8 ? " hot" : ""}" aria-label="Barrel heat" title="Barrel heat · jams at full, fires again below ${Math.round(heatRules.resumeAt * 100)}%"><i style="width:${Math.round(b.heat * 100)}%"></i></div>`;
import { frameSeconds } from "./frame-timing";
import { CombatFeedback } from "./combat-feedback";
import { deathScreen } from "./death-sequence";
import { personalPoints, scoreboardTable } from "./scoreboard";
import { enemyAhead, hue, ownThenEnemy } from "./team-colors";
import {
  awardCourseGold,
  clearOpenBattle,
  enterBattle,
  saveOpenBattle,
  settleOpenBattle,
  insigniaFor,
  loadRecord,
  noInsignia,
  rankFor,
  saveRecord,
  type BattleResult,
} from "./career";
import { courseGoldHTML, entryReport, recordCard } from "./career-ui";
import { viewInsignia } from "./career-insignia";
import type { Entity } from "playcanvas";
import { TrainingSession, type TrainingArrival } from "./training";
import { bindTrainingMenu, trainingCue, trainingHUD, trainingMenu, trainingPrompt } from "./training-ui";
import { TrainingMarker } from "./training-markers";
import { trainingStations } from "./training-map";
import { markTrainingDone, shownHints, trainingDone } from "./onboarding";
import { bestSplits, medalFor, recordTrialTime } from "./training-trial";
import { onlineBoardHTML, trialResultHTML } from "./training-debrief";
import { LeaderboardClient, cleanName, leaderboardPlayer, trainingCourseRevision, type BoardReply } from "./training-leaderboard";
import { captureSpeed, resolveTeamSize } from "./combat-rules";
import { prepareNavigationWork, prepareNavigation } from "./navigation";
import { runSliced, WorkCancelled } from "./sliced-work";
import { ambientArtilleryExplosionProfile, artilleryExplosionProfile, grenadeExplosionProfile } from "./destruction";
import { battlePerformance } from "./battle-performance";
import { canDropEmptyFlame, flameRules, nearestFlame } from "./flamethrower";
import { nearestDrop } from "./weapon-drops";
import {
  board as boardSidecar,
  sidecarEngineVoice,
  nearbySidecar,
  rideOf,
  seatLabel,
  sidecarLabel,
  sidecarRules,
  type SeatName,
} from "./sidecar";
import {
  equipLoadout,
  switchWeapon,
  factionOverride,
  factions,
  factionFor,
  kitFor,
  loadoutIds,
  parseFactionOverride,
  scoped,
  type Loadout,
  type WeaponSlot,
  type FactionId,
} from "./loadouts";
import { battlefieldCard, battlefieldInfo } from "./battlefield-info";
import { LoadoutPicker, kitDetail, kitName } from "./loadout-picker";
import { weaponPicture } from "./kit-render";
import { publicAsset } from "./public-assets";
import { bindPhoneNotice, phoneNoticeHTML, touchVisit } from "./device-gate";
import { featureRowsHTML, startFeatureRows } from "./landing-clips";
import { armiesHTML, armyFor, startArmies } from "./armies";
import { LandingShowcase, showcaseRefusal } from "./showcase";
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
import { arrangeLandingPage } from "./landing-page";
import { heroCoopHTML, heroPitch, lastMapKey } from "./landing-shell";
import { prepareMap } from "./lazy-map";
import { LandingSoundscape } from "./landing-sound";
import "@fontsource/cinzel/latin-400.css";
import "@fontsource/cinzel/latin-700.css";
import wordmarkURL from "../docs/brand/wordmark-light.svg?url";
import { loadControls, saveControls, keyLabel, SprintInput, type ControlAction } from "./controls";
import { ControlsPanel } from "./controls-panel";
import { controlHints, type HintSituation } from "./control-hints";
import { forwardMenuWheel } from "./menu-wheel";
import { EscapePause } from "./escape-pause";
import { sighted } from "./player-view";
import { lmgBrace } from "./lmg-handling";
import { spreadRingRadius } from "./spread-reticle";
import { deploymentPoints } from "./deployment";
import { fortVauxMap } from "./fort-vaux-map";
import { springOffensiveMap } from "./spring-offensive-map";
import { fortAcoustics } from "./fort-acoustics";
import { withLayoutPatch } from "./map-layout-patch";
import { editorDraft } from "./map-editor-model";
import { battlefields } from "./battlefields";
import { weaponProfiles } from "./weapons";
import "./style.css";
import "./briefing.css";
import "./match-intro.css";
import { ArtilleryMap, mapCallKey } from "./artillery-map";
import { ArtilleryReadyWatch, artilleryReadiness, readyBanner, strikeBanner, type ArtilleryBanner } from "./artillery-prompt";
import { Minimap } from "./minimap";
import { BotDebugView } from "./bot-debug";
import { frontLineAmmoShown, frontLineFlagShown, frontLineRules } from "./hud-preset";
import { flagContains } from "./domination";
import { Renderer } from "./rendering";
import { Game } from "./simulation";
import { botSettingsFor } from "./bot-settings";
import { botCommand } from "./bot-brain";
import { ListenedCollision, WorldCollision } from "./collision-world";
import { mantleLook } from "./movement";
import { difficulties, type Event, type Difficulty, type Soldier } from "./sim-types";
import { idle, type Command } from "./command";
import { calloutText } from "./squads";
import { chargePromptReady, whistleNotice, whistleReadyIn } from "./charge";
import { meleeReach, meleeReady, meleeRules } from "./melee";
import { playChargeYell, playStandToRattle, playWhistle } from "./charge-audio";
import { playBladeHit, playBreath, playThrust } from "./melee-audio";
import { BattleAudio } from "./battle-audio";
import { mapSpace, enclosure } from "./gun-voices";
import { shotVoice } from "./weapon-sound";
import { aircraftAt, aircraftDrone, type Aircraft } from "./sky-life";
import { burnable, igniteFromChange } from "./timber-fire";
import { BattlefieldFeedback } from "./battlefield";
import { weaponAim } from "./recoil";
import { CrouchToggle, eyeHeightOf } from "./crouch";
import { careHud, dressingHint } from "./downed-hud";
import { periscopeRaised } from "./periscope";
import { PlaytestRecorder } from "./playtest";
import { AutoQuality, parseQuality, qualityStorageKey, type Quality, type QualityChoice } from "./graphics-quality";
import {
  mantleLanding,
  dist,
  groundHeight,
  industrialMap,
  blocked,
  beyondPlayArea,
  playArea,
  trenchGround,
  bodyBlocked,
  supportHeight,
} from "./map";
import { boundaryCountdown } from "./boundary";
import { dugouts, signboards } from "./trench-dressing";
import { lightAt } from "./night";
import { flareRules } from "./flares";
import { carriedFlag, ctfMap, ctfOnly, ctfRules, supportsCtf } from "./ctf";
import { CtfAnnouncer, ctfBrief, ctfDeployLine, ctfLabels, ctfPrompt, ctfStrip, modeChoice, type GameMode } from "./ctf-hud";
import { gasAgent, gasMap, masked } from "./gas";
import { artilleryTargetReason, requestArtillery } from "./artillery";
import { GasAudio, GasOverlay, GasScreen, gasNotice, gasStatus } from "./gas-ui";
import { reinforcementsLeft } from "./reinforcements";
import { dominationMap, flagStatus, redeployTicks } from "./offensive";
import {
  OffensiveNotices,
  offensiveBrief,
  offensiveClock,
  offensiveEndReason,
  offensiveFlagNote,
  offensiveStrip,
  offensiveSummary,
  padlock,
} from "./offensive-hud";
import { ReinforcementNotices, outOfReinforcements, reinforcementEndReason, reinforcementTally, spectateTarget } from "./reinforcement-hud";
import { soldierName } from "./soldier-names";
import {
  casualtyNote,
  casualtyReturn,
  deployNotice,
  operationOrderHead,
  orderHeadings,
  placeOfDeath,
  soldierIdentity,
  soldierTitle,
  soldierUnit,
  type SoldierIdentity,
} from "./soldier-record";
import { rainChoice, rainIntensity, rainStorageKey, supportsRain } from "./weather";
import { crewTank, supportsTanks, takeCommand, tankRules, toWorld, warmTankRoutes } from "./tanks";
import { TankHitFeedback } from "./tank-hit-feedback";
import { tankEngineVoice } from "./tank-audio";
import { battleFxSettings } from "./battle-fx";
import { FrameProfile } from "./frame-profile";
import { aboutGameHTML, takeAboutGame } from "./about-game";
import { tankBrief, tankChoice, tankNotice, tankPanel, tankPrompt, tankStorageKey } from "./tank-hud";
import { mapTraits } from "./map-traits";
import { mapBriefing } from "./briefings";
const root = document.querySelector<HTMLDivElement>("#ui")!;
// The static about article leaves the page before the HUD replaces the loading card.
takeAboutGame();
root.innerHTML = `<div id="hud"><header><div class="brand">BM <span>BELLUM MAGNUM</span></div><div class="match"><div><b class="blue" id="blue">0</b><span id="clock">08:00</span><b class="red" id="red">0</b></div><nav id="sectors"></nav></div><div class="hint">TAB · SCOREBOARD<br>ESC · PAUSE</div></header><div id="labels"></div><div id="reticle">＋</div><div id="spread-ring" class="hidden"></div><div id="hit">×</div><div id="tank-hit"></div><div id="capture"></div><div id="artillery-banner" hidden></div><div id="artillery-status"></div><footer><div id="health"></div><div class="controls">WASD MOVE　 SHIFT SPRINT　 RMB AIM　 LMB FIRE　 R RELOAD　 V BAYONET</div><div id="ammo"></div></footer><div id="suppression"></div><div id="charge-vignette"></div><div id="death-veil"></div><div id="damage"></div></div><div id="intro" class="intro" hidden></div><div id="menu" class="overlay"></div><div id="scoreboard" class="overlay hidden"></div>`;
const el = (id: string) => document.getElementById(id)!;
const tankHits = new TankHitFeedback();
let tankHit: { kind: string; text: string; until: number } | undefined;
const combatFeedback = new CombatFeedback(),
  combatOverlay = document.createElement("div");
combatOverlay.id = "combat-feedback";
el("hud").append(combatOverlay);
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
const spectateLabel = document.createElement("div");
spectateLabel.className = "spectate-label";
spectateLabel.setAttribute("role", "status");
let spectateNext = false;
// Resolves once the battlefield is built (or a phone skips the build): the clip reel starts then.
let markBattlefieldReady = () => {};
const battlefieldReady = new Promise<void>((resolve) => {
  markBattlefieldReady = resolve;
});
const fieldNotices = document.createElement("div");
fieldNotices.className = "field-notices";
const gasWarning = document.createElement("div");
gasWarning.className = "field-notice gas-warning";
gasWarning.setAttribute("role", "status");
const emptyFlameNotice = document.createElement("div");
emptyFlameNotice.className = "field-notice flame-warning";
emptyFlameNotice.setAttribute("role", "status");
fieldNotices.append(gasWarning, emptyFlameNotice);
// The periscope rifle's mirror shot away.
const periscopeNotice = document.createElement("div");
periscopeNotice.className = "periscope-notice";
periscopeNotice.setAttribute("role", "status");
let periscopeNoticeUntil = 0;
// Each life's name and unit, shown for five seconds of match time as it deploys.
const identityNotice = document.createElement("div");
identityNotice.className = "identity-notice";
identityNotice.setAttribute("role", "status");
let identityNoticeUntil = 0,
  displayedIdentity = "";
el("hud").append(
  battleSidebar,
  killNotice,
  boundaryNotice,
  flagNotice,
  reinforcementNotice,
  spectateLabel,
  fieldNotices,
  periscopeNotice,
  identityNotice,
);
const gasScreen = new GasScreen(el("hud")),
  minimapGas = new GasOverlay(),
  tacticalGas = new GasOverlay();
const gasAudio = new GasAudio(() => audio);
root.querySelector(".match")!.append(reinforcementTallyBox);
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
let settings = loadControls();
try {
  settings = loadControls(localStorage);
} catch {
  /* Storage can be blocked. */
}
battleFxSettings.shake = settings.cameraShake;
function persistSettings() {
  preferredFirstPerson = settings.firstPerson;
  battleFxSettings.shake = settings.cameraShake;
  sprintInput.reset();
  try {
    saveControls(settings, localStorage);
  } catch {
    /* Keep session settings. */
  }
  updateControlHints();
  updateBriefControls();
  tacticalMap.setShortcut(keyLabel(settings.bindings.tactical));
}
const controlsPanel = new ControlsPanel(settings, persistSettings);
forwardMenuWheel(el("menu"));
const isKey = (action: ControlAction, code: string) =>
  settings.bindings[action] === code || (settings.bindings[action] === "ShiftLeft" && code === "ShiftRight");
const held = (action: ControlAction) => [...keys].some((code) => isKey(action, code));
let hintSituation: HintSituation = { kind: "foot" },
  shownHintsKey = "";
function updateControlHints(situation = hintSituation) {
  hintSituation = situation;
  const hints = shownHints(controlHints(settings, situation), trained, !!mapTraits(map).practice),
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
  document.querySelector(".hint")!.innerHTML = `${keyLabel(settings.bindings.scoreboard)} · SCOREBOARD<br>ESC · PAUSE`;
}

let triggerDown = false;
// Front line HUD: pressing reload shows the ammo card briefly, even on a full magazine.
let ammoPeekUntil = 0;
let fire = false,
  aim = false,
  reload = false,
  mantle = false,
  grenade = false,
  smoke = false,
  melee = false,
  whistle = false;
let pendingEquip: WeaponSlot | undefined;
let placingGun = false,
  kitCommand: "deploy" | "pack" | undefined;
// Co-op: inputs still to carry a kit change to the room (chooseKit).
let coopKitSends = 0;
let pendingInteract = false;
let pendingRedeploy = false;
let pendingSalute = false;
let pendingRally = false;
// The last kit picked comes back on the next briefing: picking a map reloads the page.
const loadoutStorageKey = "sector-control-loadout";
const storedLoadout = (() => {
  try {
    return localStorage.getItem(loadoutStorageKey);
  } catch {
    return null;
  }
})();
let chosenLoadout: Loadout = (loadoutIds as string[]).includes(storedLoadout ?? "") ? (storedLoadout as Loadout) : "rifleman";
let loadoutPicker: LoadoutPicker | undefined;
const storedDifficulty = (() => {
  try {
    return localStorage.getItem("sector-control-difficulty");
  } catch {
    return null;
  }
})();
let difficulty: Difficulty = (difficulties as string[]).includes(new URLSearchParams(location.search).get("difficulty") ?? "")
  ? (new URLSearchParams(location.search).get("difficulty") as Difficulty)
  : (difficulties as string[]).includes(storedDifficulty ?? "")
    ? (storedDifficulty as Difficulty)
    : "regular";
// Short text callouts from nearby friendly soldiers and enemy grenade warnings.
let callout = "",
  calloutUntil = 0;
// The closing vignette and next breath of a player's bayonet charge.
const chargeVignette = el("charge-vignette");
// The player's own death (src/death-sequence.ts): the canvas loses colour and
// focus, a veil closes in from the edges, the heart slows and stops.
const deathVeil = el("death-veil");
let deathScreenFilter = "",
  nextHeartbeat = 0;
function updateDeathScreen(now: number) {
  const frame = paused ? null : renderer.deathFrame,
    screen = deathScreen(frame);
  if (screen.filter !== deathScreenFilter) {
    renderer.canvas.style.filter = deathScreenFilter = screen.filter;
  }
  deathVeil.style.setProperty("--death-dark", screen.veil.toFixed(3));
  deathVeil.style.setProperty("--death-red", screen.red.toFixed(3));
  combatOverlay.style.setProperty("--death-card", (frame ? frame.card : 1).toFixed(3));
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
let pendingArtillery: Command["artillery"], pendingFlare: Command["flare"], pendingGas: Command["gasStrike"];
let pendingMask = false;
const tacticalMap = new ArtilleryMap(
  () => game,
  (target, kind) => {
    if (kind === "flare") pendingFlare = target;
    else if (kind === "gas") pendingGas = target;
    else pendingArtillery = target;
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
const battlefield = new BattlefieldFeedback((cue) => audio?.play(cue));
let audioVolume = 0.65;
let cameraReactions = true;
let recording: PlaytestRecorder | undefined;
let rawFrameMs = 0;
tacticalMap.decorate = (grid) => tacticalGas.update(game, grid);
const params = new URLSearchParams(location.search);
const browserStorage = (() => {
  try {
    return localStorage;
  } catch {
    return undefined;
  }
})();
let trained = trainingDone(browserStorage);
// The service record across battles (src/career.ts), in this browser only.
let career = loadRecord(browserStorage);
// Someone who has fought here before (or chosen a kit): the landing page offers to carry on.
const returningSoldier = career.battles > 0 || storedLoadout !== null;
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
const coopHud = coopMode ? new CoopHud(el("hud")) : undefined;
const loopback = location.hostname === "localhost" || location.hostname === "127.0.0.1";
const coopEndpoint = import.meta.env.VITE_COOP_URL || (loopback ? `http://${location.hostname}:8787` : undefined);
// The shared Training Grounds board lives on the co-op Worker.
const leaderboard = new LeaderboardClient(coopEndpoint);
// So does the War Office tally of the whole war (src/war-tally.ts).
const warOffice = new TallyClient(coopEndpoint);
const coopReview = coopMode && loopback && params.has("coopReview");
const coopSmoke = coopReview && params.get("coopReview") === "smoke";
const bots = coopMode || params.get("bots") !== "0";
const autoplay = !coopMode && params.has("autoplay");
const demo = coopReview || (!coopMode && (params.has("demo") || autoplay));
let coopClient: CoopClient | undefined;
// ?botdebug=1 in a solo game: the bot debug map and decision log (src/bot-debug.ts).
let botDebug: BotDebugView | undefined;
// The squad leader moved the squad here after a round: this page joins its
// seat on its own once the battlefield is built (followSquad).
// &join=1 (Raise squad, or Join on the open squads list) goes straight into
// the squad with the last kit used, the same way.
const squadNext = coopMode && params.has("squadNext");
const autoJoin = squadNext || (coopMode && params.has("join"));
let movingSquad = false;
// The landing's "Join a squad" board (src/coop/squad-board.ts), and the
// briefing's remembered "Open squad" choice.
let stopSquadBoard: (() => void) | undefined;
const squadOpenKey = "bellum-magnum.squad-open";
let coopConnected: Presence = coopSeats.map(() => false);
// A short co-op notice that wins the HUD status line until coopNoticeUntil (performance.now ms).
let coopNotice = "",
  coopNoticeUntil = 0;
let coopPings: Pings = coopSeats.map(() => null);
// The seats with a player in them; the rest of the soldiers are bots.
let coopHumans: readonly number[] = [];
let coopSalutes: Snapshot["salutes"] = coopSeats.map(() => -1);
let coopRallies: Snapshot["rallies"] = coopSeats.map(() => null);
let coopRallyTicks: Snapshot["salutes"] = coopSeats.map(() => -1);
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
  if (!coopClient || !renderer || netProfile?.recording) return;
  netProfile ??= new NetProfileRecorder(new FrameProfile(renderer.app, () => (started ? game.tick : 0)));
  battlePerformance.enabled = true;
  battlePerformance.reset();
  netProfile.start();
  coopClient.probe = netProfile;
  coopHud?.recording(0);
}
function saveNetProfile(reason: string) {
  if (!netProfile?.recording) return;
  netProfile.mark(reason);
  if (coopClient) coopClient.probe = undefined;
  const seat = coopClient?.seat ?? (started ? game.localPlayerId : 0);
  const file = netProfile.finish(
    {
      build: buildVersionLabel(),
      protocol: coopProtocol,
      seat: seat === 1 ? 1 : 0,
      setup: coopRoomSetup ?? coopSetup(map.id as CoopMapId, tanksOn, rainOn, playerSide(), difficulty, pageCoopMode, pageVersus),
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
const firstSoldier = () => soldierIdentity(map, playerSide(), recordSeed + matchSerial, 0, careerRank());
// Graphics quality: ?quality= wins, then the stored choice, then Auto. Auto
// stores the level it settles on as "auto:<level>" so later visits start there.
const storedQuality = (() => {
  try {
    return localStorage.getItem(qualityStorageKey);
  } catch {
    return null;
  }
})();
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
const saveQuality = (value: string) => {
  try {
    localStorage.setItem(qualityStorageKey, value);
  } catch {
    /* per-viewer convenience only */
  }
};
let reviewFrames = 0;
// The briefing's warm-up (route graph, shaders) has finished: `npm run profile` waits for it.
let warmedUp = false;
let reviewManual = false;
// sectorRenderReview.film's still anchor (follow.fixed).
let filmAnchor: { x: number; z: number } | null = null;
const duration = Number(params.get("duration") ?? 480);
// The battlefield you last deployed to opens the next visit (main.ts start()).
const lastMap = (() => {
  try {
    return localStorage.getItem(lastMapKey);
  } catch {
    return null;
  }
})();
const requestedMap = params.get("map") ?? (params.has("mode") ? null : lastMap);
// Co-op fights on any battlefield but training; the room's first player picks it.
const coopMapFor = (id: unknown) => (isCoopMap(id) ? battlefields.find((battlefield) => battlefield.id === id) : undefined);
const defaultCoopMap = fortVauxMap;
// A first visit lands on the Spring Offensive (Cody, 2026-12-07): the biggest
// battle, with the zero hour barrage and the match intro over it.
const chosenMap = coopMode
  ? (coopMapFor(requestedMap) ?? defaultCoopMap)
  : ([...battlefields, industrialMap].find((battlefield) => battlefield.id === requestedMap) ?? springOffensiveMap);
// Lay the battlefield out in short slices before anything reads it, so the
// landing hero boot.ts painted (src/landing-shell.ts) stays live meanwhile:
// nothing on the page waits on a map being built.
await prepareMap(
  chosenMap,
  params.has("loadTrace") ? { onSlowStep: (stage, ms) => console.info(`Slow map step: ${chosenMap.id} ${stage} ${ms.toFixed(0)} ms`) } : {},
);
// ?mode=ctf plays capture the flag on a map that lays it out, and
// ?mode=domination plain domination on a map that plans an attack
// (src/offensive.ts). Otherwise the map's own mode: attack and defend where it
// plans one, else domination.
const ctfMode = ctfOnly(chosenMap) || (params.get("mode") === "ctf" && supportsCtf(chosenMap));
const laidOut = ctfMode ? ctfMap(chosenMap) : params.get("mode") === "domination" ? dominationMap(chosenMap) : chosenMap;
// The co-op room's mode this page plays (src/coop/protocol.ts CoopMode).
const pageCoopMode: CoopMode = ctfMode ? "ctf" : laidOut !== chosenMap ? "domination" : "map";
// With the battlefield's committed layout patch on top (src/map-layout-patch.ts),
// or with ?draft the map editor's draft kept in this browser (its Playtest):
// never in co-op, and never on the record.
const editorPatches =
  !coopMode && params.has("draft")
    ? editorDraft(
        chosenMap.id,
        (() => {
          try {
            return localStorage;
          } catch {
            return undefined;
          }
        })(),
      )
    : undefined;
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
const gameMode: GameMode = ctfMode ? "ctf" : map.offensive ? "offensive" : "domination";
const training = mapTraits(map).practice ? new TrainingSession() : undefined;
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
const careerRank = () => (careerCounts ? rankFor(career.merit) : undefined);
// The side the player fights for, picked on the briefing and remembered per
// battlefield. Blue (the map's first army) is the default; training and
// demos keep it. In co-op the room's first player picks it for
// both seats, and the invite link (?side=) brings the teammate to it.
const sideStorageKey = "sector-control-side";
const sideChoosable = () => !training && (coopMode || !demo);
let chosenSide: "blue" | "red" = (() => {
  if (coopMode && params.has("side")) return params.get("side") === "red" ? "red" : "blue";
  try {
    return (JSON.parse(localStorage.getItem(sideStorageKey) ?? "{}") as Record<string, string>)[map.id] === "red" ? "red" : "blue";
  } catch {
    return "blue";
  }
})();
const playerSide = (): "blue" | "red" => (sideChoosable() ? chosenSide : "blue");
// A split squad (CoopSetup.versus): Players 2 and 4 fight the other side.
// The invite link carries it (?versus=1) like the side.
let pageVersus = coopMode && params.get("versus") === "1";
function saveSide(side: "blue" | "red") {
  chosenSide = side;
  try {
    const all = JSON.parse(localStorage.getItem(sideStorageKey) ?? "{}") as Record<string, string>;
    if (side === "blue") delete all[map.id];
    else all[map.id] = side;
    localStorage.setItem(sideStorageKey, JSON.stringify(all));
  } catch {
    /* per-viewer convenience only */
  }
}
// Two tiles, one per army; attack and defend names each side's role.
function sideChoiceHTML() {
  if (!sideChoosable()) return "";
  const tile = (team: "blue" | "red") => {
    const army = factions[factionFor(map, team)];
    const role = map.offensive ? (map.offensive.attacker === team ? "Attacking" : "Defending") : "";
    return `<label class="side-tile${team === chosenSide ? " selected" : ""}" data-side="${team}"><input type="radio" name="side" value="${team}"${team === chosenSide ? " checked" : ""}><i class="side-swatch" style="background:${army.shirt}" aria-hidden="true"></i><span class="side-name">${army.name}</span><span class="side-role">${[role, team === "blue" ? "Default" : ""].filter(Boolean).join(" · ")}</span></label>`;
  };
  const note = coopMode
    ? `<p class="side-note">The room's first player picks the side; the invite link brings your teammate to it.</p>`
    : "";
  const split = coopMode
    ? `<label class="side-split"><input type="checkbox" id="coop-versus"${pageVersus ? " checked" : ""}> Split the squad: Players 2 and 4 fight on the other side, against you</label>`
    : "";
  return `<section class="side-choice" aria-labelledby="side-title"><h2 class="step-head" id="side-title"><span class="step" aria-hidden="true"></span> Choose your side</h2>${note}<div class="side-list" role="radiogroup" aria-label="Side">${tile("blue")}${tile("red")}</div>${split}</section>`;
}
let woundedThisMatch = false;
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
if (training) root.append(trainingOverlay, trainingAction);
const trainingMarker = training ? new TrainingMarker(root) : undefined;
// Tanks on the maps that have them: ?tanks=1 or 0 wins, then the briefing's last choice.
let tanksOn = params.has("tanks")
  ? params.get("tanks") !== "0"
  : params.get("tank") === "1"
    ? true
    : (() => {
        try {
          return localStorage.getItem(tankStorageKey) !== "0";
        } catch {
          return true;
        }
      })();
// Rain on the maps that have weather: ?rain=1 or 0 wins, then the briefing's
// last choice; it rains by default.
let rainOn = params.has("rain")
  ? params.get("rain") !== "0"
  : (() => {
      try {
        return localStorage.getItem(rainStorageKey) !== "0";
      } catch {
        return true;
      }
    })();
const requestedTeamSize = !coopMode && params.has("teamSize") ? Number(params.get("teamSize")) : undefined;
let preferredFirstPerson = params.has("view") ? params.get("view") === "first" : settings.firstPerson;
updateControlHints();
tacticalMap.setShortcut(keyLabel(settings.bindings.tactical));
const teamSize = coopMode ? coopTeamSize(map) : resolveTeamSize(map, requestedTeamSize);
function battlefieldChoices() {
  const choices = battlefields.map((battlefield) => {
    if (battlefield.id === map.id) return battlefieldCard(battlefield);
    const query = new URLSearchParams({ map: battlefield.id, view: preferredFirstPerson ? "first" : "third" });
    // A co-op room's briefing offers every battlefield co-op plays, in the same room.
    if (coopMode) {
      if (!coopMapFor(battlefield.id)) return "";
      query.delete("view");
      query.set("coop", coopRoom!);
      for (const key of ["coopReview", "quality"]) if (params.has(key)) query.set(key, params.get(key)!);
    }
    return battlefieldCard(battlefield, `?${query}`);
  });
  return `<nav class="map-choice" aria-label="Battlefield">${choices.join("")}</nav>`;
}
function updateBriefControls() {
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
      token === "WASD"
        ? ["forward", "left", "backward", "right"].map((a) => keyLabel(settings.bindings[a as ControlAction])).join("")
        : keyLabel(settings.bindings[menuKeys[token]]),
    );
  }
}
function sound(freq: number, length = 0.08, volume = 0.04) {
  audio?.tone(freq, length, volume);
}
function clear() {
  keys.clear();
  sprintInput.reset();
  tacticalMap.close();
  fire = false;
  triggerDown = false;
  aim = false;
  reload = false;
  mantle = false;
  grenade = false;
  smoke = false;
  melee = false;
  whistle = false;
  pendingArtillery = pendingGas = undefined;
  pendingMask = false;
  pendingEquip = undefined;
  kitCommand = undefined;
  placingGun = pendingInteract = false;
  pendingRedeploy = false;
  pendingSalute = false;
  pendingRally = false;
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
    localStorage.setItem(loadoutStorageKey, kit);
  } catch {
    /* per-viewer convenience only */
  }
  if (!game) return;
  if (!coopMode) {
    game.selectLoadout(game.localPlayer, kit);
    return;
  }
  if (!started || game.phase !== "playing") return;
  coopKitSends = 15;
  if (paused)
    coopClient?.input({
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
function menu(title: string, subtitle: string, button: string, action: () => void, extra = "") {
  el("menu").classList.remove("hidden");
  // The briefing reads top to bottom as the steps to deploy: battlefield, kit,
  // match settings, then the orders; the deploy bar stays on screen.
  const info = (battlefieldInfo as Record<string, { setting: string; factions: string } | undefined>)[map.id];
  const facts =
    info && !coopMode
      ? `<ul class="hero-facts"><li>${info.setting}</li><li>${info.factions}</li>${!training && bots ? `<li>${teamSize} v ${teamSize}</li>` : ""}</ul>`
      : "";
  // Only the landing briefing shows the reel of in-game clips (src/landing-clips.ts).
  // The co-op lobby is an invite page: it leaves the reel out.
  const landing = !started && action === start && !coopMode && !training;
  const beginButton =
    renderer || action !== start
      ? `<button id="primary">${button} <span>→</span></button>`
      : `<button id="primary" disabled aria-busy="true" data-label="${button}">Preparing battlefield…</button>`;
  el("menu").innerHTML =
    `<section class="panel briefing${landing ? " landing-page" : ""}" style="--hero:url('${publicAsset(`previews/${map.id}.jpg`)}')">${landing ? landingHeroHTML(subtitle, facts) : `<div class="briefing-hero"><div class="hero-text"><div class="eyebrow">${coopMode ? "CO-OP SQUAD" : "LOCAL OPERATIONS"} / ${map.name.toUpperCase()}</div><h1>${title}</h1>${facts}<p>${subtitle}</p><div class="hero-links">${heroLinksHTML()}</div></div></div>`}${landing ? landingClipsHTML() + armiesHTML(armyFor(map, playerSide())) : ""}${training ? "" : warOfficeHTML(tallyAdded)}${landing && coopEndpoint ? coopHubHTML(coopHubOptions()) : ""}${extra}${training ? trainingMenu(training, started) : ""}${started ? "" : sideChoiceHTML()}<div id="kit-slot"></div><section class="match-setup"><h2 class="step-head"><span class="step" aria-hidden="true"></span> Set up the match</h2><div class="match-options" id="match-options"></div></section><div class="briefing-settings"><button class="secondary" id="controls-settings">Controls</button><div class="audio-settings"><label>Battlefield volume <input id="volume" type="range" min="0" max="100" value="${Math.round(audioVolume * 100)}"></label><label><input id="camera-reactions" type="checkbox" ${cameraReactions ? "checked" : ""}> Blast camera motion</label><label>Graphics <select id="quality"><option value="auto">Auto · ${qualityLabel(autoQuality.quality)}${autoQuality.done ? "" : ", testing"}</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label></div></div><div class="fine">DESKTOP · HEADPHONES RECOMMENDED · WEBGL 2</div>${landing ? aboutGameHTML() : ""}<div class="deploy-bar"><div class="deploy-summary" id="deploy-summary"></div>${beginButton}</div></section>`;
  el("menu").classList.toggle("landing", landing);
  if (landing) {
    startFeatureRows(el("menu"), battlefieldReady);
    startArmies(el("menu"), battlefieldReady);
  }
  if (!training && warOfficeBoard) runWarOffice(document, warOffice);
  stopSquadBoard?.();
  if (landing && coopEndpoint) {
    bindCoopHub(el("menu"), coopHubMaps(), {
      link: (id, side, level, mode) => squadLink(location.pathname, hubSquadRoom, id, side, level, mode, true),
      chose: ({ difficulty: level, open }) => {
        try {
          localStorage.setItem(squadOpenKey, open ? "1" : "0");
          localStorage.setItem("sector-control-difficulty", level);
        } catch {
          /* this visit only */
        }
      },
    });
    if (warOfficeBoard) stopSquadBoard = runSquadBoard(el("menu"), coopEndpoint, squadNames, countOpenSquads);
  }
  // The orders follow the choices.
  const orders = el("menu").querySelector(".panel > .brief");
  if (orders) el("menu").querySelector(".match-setup")!.after(orders);
  updateDeploySummary();
  if (coopEndpoint && coopRoom && roomPattern.test(coopRoom) && document.getElementById("coop-status")) {
    el("coop-status").insertAdjacentHTML(
      "afterend",
      `
      <div class="coop-invite">
        <button type="button" class="secondary" id="coop-copy-invite">Copy invite link</button>
        <input id="coop-invite-url" type="text" aria-label="Room invite link" readonly hidden>
        <span id="coop-invite-status" role="status"></span>
      </div>`,
    );
    if (isSquadRoom(coopRoom)) {
      el("coop-copy-invite")
        .closest(".coop-invite")!
        .insertAdjacentHTML(
          "afterend",
          `
      <label class="squad-open"><input type="checkbox" id="squad-open" ${squadOpen() ? "checked" : ""}> Open squad: list it under Join a squad on the front page so anyone can drop in. The first player to join decides.</label>`,
        );
      (el("squad-open") as HTMLInputElement).onchange = (e) => {
        try {
          localStorage.setItem(squadOpenKey, (e.target as HTMLInputElement).checked ? "1" : "0");
        } catch {
          /* this visit only */
        }
      };
    }
    bindCoopInvite(coopRoom);
    followCoopRoom(coopRoom);
  }
  if (training) {
    bindTrainingMenu(el("menu"), training, {
      changed: () => {
        trainingReset = true;
      },
      refill: () => {
        if (trainingReset || game.localPlayer.hp <= 0) start();
        else {
          training.resupply(game);
          resume();
        }
      },
      restart: () => start(),
    });
  } else if (!coopMode || !started) {
    const select = addLoadoutChoice(chosenLoadout, started ? "Changes apply on your next spawn" : "Choose before deployment");
    chosenLoadout = select.value as Loadout;
    // Picking a side re-issues the kits in that army's equipment.
    for (const input of Array.from(el("menu").querySelectorAll<HTMLInputElement>('input[name="side"]')))
      input.onchange = () => {
        if (!input.checked) return;
        saveSide(input.value === "red" ? "red" : "blue");
        for (const tile of Array.from(el("menu").querySelectorAll<HTMLElement>(".side-tile")))
          tile.classList.toggle("selected", tile.dataset.side === chosenSide);
        select.setFaction(factionFor(map, chosenSide));
        updateDeploySummary();
      };
    // A split squad: the choice rides in the address, so the invite link carries it.
    const versusBox = document.getElementById("coop-versus") as HTMLInputElement | null;
    if (versusBox)
      versusBox.onchange = () => {
        pageVersus = versusBox.checked;
        const url = new URL(location.href);
        if (pageVersus) url.searchParams.set("versus", "1");
        else url.searchParams.delete("versus");
        window.history.replaceState(window.history.state, "", url);
      };
    if (supportsTanks(map)) {
      const armour = document.createElement("div");
      armour.className = "loadout-choice";
      armour.innerHTML = tankChoice(map, tanksOn) + (started ? "<small>Takes effect when you restart the match</small>" : "");
      el("match-options").append(armour);
      (el("tanks") as HTMLInputElement).onchange = (e) => {
        tanksOn = (e.target as HTMLInputElement).checked;
        // The anti-tank kit is only issued where tanks fight.
        select.setTanks(tanksOn);
        try {
          localStorage.setItem(tankStorageKey, tanksOn ? "1" : "0");
        } catch {
          /* per-viewer convenience only */
        }
      };
    }
    if (supportsRain(map)) {
      const weather = document.createElement("div");
      weather.className = "loadout-choice";
      weather.innerHTML = rainChoice(rainOn) + (started ? "<small>Takes effect when you restart the match</small>" : "");
      el("match-options").append(weather);
      (el("rain") as HTMLInputElement).onchange = (e) => {
        rainOn = (e.target as HTMLInputElement).checked;
        try {
          localStorage.setItem(rainStorageKey, rainOn ? "1" : "0");
        } catch {
          /* per-viewer convenience only */
        }
      };
    }
    select.onchange = () => chooseKit(select.value);
    // In co-op the room's first soldier sets it for the whole squad; anyone
    // joining a room that already has one sees it fixed (followCoopRoom).
    if (bots && (!coopMode || !started)) {
      const skill = document.createElement("div");
      skill.className = "loadout-choice difficulty-choice";
      skill.innerHTML = `<label>Bot difficulty <select id="difficulty">${difficultyOptionsHTML()}</select></label><small id="difficulty-note">${coopMode ? "Set by the first soldier in the squad, for every bot in both armies" : "Both teams' soldiers: reaction, aim, grenades and squad coordination"}</small>`;
      el("match-options").append(skill);
      const pick = el("difficulty") as HTMLSelectElement;
      pick.value = difficulty;
      pick.onchange = () => {
        difficulty = pick.value as Difficulty;
        try {
          localStorage.setItem("sector-control-difficulty", difficulty);
        } catch {
          /* per-viewer convenience only */
        }
        if (game && !coopMode) Object.assign(game.botSettings, botSettingsFor(game.map, difficulty));
      };
      if (coopRoomDifficulty) fixCoopDifficulty(coopRoomDifficulty);
    }
  }
  updateBriefControls();
  el("primary").onclick = () => action();
  el("controls-settings").onclick = () => controlsPanel.show(el("controls-settings"));
  el("volume").oninput = (e) => {
    audioVolume = Number((e.target as HTMLInputElement).value) / 100;
    audio?.volume(audioVolume);
    landingSound?.volume(audioVolume);
  };
  const quality = el("quality") as HTMLSelectElement;
  quality.value = qualityChoice;
  quality.onchange = () => {
    qualityChoice = quality.value as QualityChoice;
    if (qualityChoice === "auto") {
      autoQuality = new AutoQuality();
      autoQualityStored = false;
    }
    saveQuality(qualityChoice);
    renderer?.setQuality(activeQuality());
  };
  el("camera-reactions").onchange = (e) => (cameraReactions = (e.target as HTMLInputElement).checked);
  if (landing) wireLandingHero();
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
  landingSound?.leave();
  audio ??= new BattleAudio();
  audio.volume(audioVolume);
  audio.resume();
  if (demo || fromEscape) {
    mouseCaptureNeeded = !demo;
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
  // The landing page's live battle gives the renderer up to the match.
  showcase?.stop();
  showcase = undefined;
  if (!training && !coopMode && !demo && !mapTraits(map).testRange)
    try {
      localStorage.setItem(lastMapKey, map.id);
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
    training ? undefined : { difficulty },
    {
      map,
      teamSize: training ? 4 : teamSize,
      humanPlayerIds: autoplay && !training ? [] : [0],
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
  if (training) training.bestSplits = bestSplits(browserStorage);
  training?.begin(game, arrival);
  tallyReporter?.flush(performance.now());
  tallyReporter = tallyReports ? new TallyReporter((batch) => warOffice.send(batch), performance.now()) : undefined;
  tallyAdded = undefined;
  countStart();
  presentMatch(operationStart, walkingKeys);
}
// Play counts (src/analytics.ts): each deployed battle, and each training
// lesson once per visit, since lessons restart on every retry.
const countedLessons = new Set<string>();
function countStart() {
  if (training) {
    if (!countedLessons.has(training.id)) countEvent(eventName("training", training.id));
    countedLessons.add(training.id);
  } else countEvent(eventName("match", map.id, gameMode));
}
function presentMatch(operationStart: number | undefined, walkingKeys: readonly string[]) {
  lives = training ? [] : [soldierIdentity(map, game.localPlayer.team, recordSeed + matchSerial++, 0, careerRank())];
  beginIntro();
  woundedThisMatch = false;
  battleStartTick = game.tick;
  openBattleNoted = -Infinity;
  identityNoticeUntil = game.tick + 150;
  if (!coopMode && (bots || training)) {
    prepareNavigation(game.map);
    warmTankRoutes(game);
  }
  renderer.reset(game);
  battlefield.reset(game);
  combatFeedback.reset();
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
  audio.rain(game.rain, rainIntensity(0));
  // The weapon sound bank renders in a worker: the battle's own guns first.
  {
    const own = game.localPlayer.weaponId,
      ids = [own, ...game.players.map((q) => q.weaponId)];
    void audio.prepare(mapSpace(game.map), [...new Set(ids)], [...new Set(ids.map((id) => Number(shotVoice(id).toFixed(2))))]);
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
  hitUntil = damageUntil = 0;
  artilleryNotice = "";
  artilleryNoticeUntil = 0;
  artilleryWatch.reset();
  showArtilleryBanner(null);
  callout = "";
  calloutUntil = 0;
  crouchInput.reset();
  clear();
  for (const key of walkingKeys) keys.add(key);
  resume(coopMode);
  sound(500, 0.3);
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
    const burst = game.tick + 20,
      lit = Math.min(flareRules.burnTicks, game.standTo - burst - 15);
    if (!game.standingTo || lit > 90)
      game.flares.flares.push({
        id: ++game.flares.sequence,
        team: game.localPlayer.team,
        actor: game.localPlayerId,
        x: introFlare.x,
        z: introFlare.z,
        heading: Math.PI / 2,
        burstAt: burst,
        endsAt: burst + (game.standingTo ? lit : flareRules.burnTicks),
      });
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
  if (followedRoom || !coopEndpoint) return;
  followedRoom = true;
  let url: URL;
  try {
    url = new URL(`/coop/${room}/setup`, coopEndpoint);
  } catch {
    return;
  }
  void fetch(url, { cache: "no-store" })
    .then((response) => (response.ok ? response.json() : null))
    .then((answer) => {
      const setup = answer?.setup as
        | { map?: string; side?: string; difficulty?: string; mode?: string; versus?: boolean }
        | null
        | undefined;
      if (started || coopClient || !setup || !coopMapFor(setup.map)) return;
      fixCoopDifficulty(readDifficulty(setup.difficulty));
      const mode = readCoopMode(setup.mode),
        side = (setup.side ?? "blue") === playerSide();
      if (setup.map === map.id && side && mode === pageCoopMode && !!setup.versus === pageVersus) return;
      openCoopSetup(
        setup.map!,
        setup.side === "red" ? "red" : "blue",
        setup.map !== map.id
          ? `Your teammate is fighting at ${coopMapFor(setup.map)!.name}. Opening that battlefield…`
          : !side
            ? "Your teammate picked the other side. Joining them…"
            : "Your squad plays another mode here. Joining them…",
        mode,
        setup.versus === true,
      );
    })
    .catch(() => {
      /* the join still checks */
    });
}
// A room that already has soldiers fights at the difficulty its first one chose.
let coopRoomDifficulty: Difficulty | undefined;
function fixCoopDifficulty(room: Difficulty) {
  coopRoomDifficulty = room;
  difficulty = room;
  const pick = document.getElementById("difficulty") as HTMLSelectElement | null;
  if (!pick) return;
  pick.value = room;
  pick.disabled = true;
  const note = document.getElementById("difficulty-note");
  if (note) note.textContent = `This squad fights at ${difficultyNames[room]}, chosen by its first soldier`;
}
function difficultyOptionsHTML() {
  return difficulties
    .map((d) => `<option value="${d}">${difficultyNames[d]}${difficultyHints[d] ? ` · ${difficultyHints[d]}` : ""}</option>`)
    .join("");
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
  location.replace(`?${next}${location.hash}`);
}
function bindCoopInvite(room: string) {
  // The side is read when the link is copied: it may change on the briefing.
  const link = () => {
    const invite = new URL(location.origin);
    invite.pathname = location.pathname;
    invite.searchParams.set("coop", room);
    invite.searchParams.set("map", map.id);
    invite.searchParams.set("side", playerSide());
    if (pageVersus) invite.searchParams.set("versus", "1");
    return invite;
  };
  const copy = el("coop-copy-invite") as HTMLButtonElement;
  const field = el("coop-invite-url") as HTMLInputElement;
  const status = el("coop-invite-status");
  field.value = link().href;
  copy.onclick = async () => {
    const invite = link();
    field.value = invite.href;
    try {
      await navigator.clipboard.writeText(invite.href);
      field.hidden = true;
      status.textContent = "Invite link copied.";
    } catch {
      field.hidden = false;
      field.focus();
      field.select();
      status.textContent = "Copy the selected link to share it.";
    }
  };
}
function joinCoop() {
  if (coopClient) return;
  const status = el("coop-status");
  const primary = el("primary") as HTMLButtonElement;
  const kit = loadoutPicker!;
  if (!coopEndpoint || !coopRoom || !roomPattern.test(coopRoom)) {
    status.textContent = "Open a configured co-op room.";
    return;
  }
  primary.disabled = true;
  kit.disabled = true;
  countEvent("coop/join");
  status.textContent = "Connecting to your squad…";
  landingSound?.leave();
  audio ??= new BattleAudio();
  void audio.prepareCoopVoices();
  audio.resume();
  let url: URL;
  try {
    url = new URL(`/coop/${coopRoom}`, coopEndpoint);
  } catch {
    primary.disabled = false;
    kit.disabled = false;
    status.textContent = "The co-op server address is invalid.";
    return;
  }
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  const listed = isSquadRoom(coopRoom) && ((document.getElementById("squad-open") as HTMLInputElement | null)?.checked ?? squadOpen());
  let lobbySeated: Presence | undefined;
  const client = new CoopClient(
    url,
    chosenLoadout,
    {
      waiting: (seat) => {
        status.textContent = `Player ${seat + 1} · Waiting for squadmates. Send the invite link, or press Ready to start alone.`;
        showBriefingMuster("muster");
      },
      state: ({ state: snapshot, local, events, connected, pings, history, idle }, newRound) => {
        coopRoomSetup = snapshot.setup;
        coopRoomTeamSize = snapshot.teamSize;
        if (netProfileAuto && newRound && snapshot.phase === "playing" && !netProfile?.recording) startNetProfile();
        coopPings = pings ?? coopSeats.map(() => null);
        coopHumans = snapshot.humans ?? coopSeats;
        coopRallies = snapshot.rallies;
        coopRallyTicks = coopSeats.map((seat) => coopRallies[seat]?.tick ?? -1);
        if (newRound || !coopConnected[client.seat!]) {
          coopSaluteVoices.reset(snapshot.salutes);
          coopRallyVoices.reset(coopRallyTicks);
        }
        coopConnected = connected;
        coopSalutes = snapshot.salutes;
        const away = mates(client.seat!, coopHumans, connected, coopPings).find((m) => !m.connected);
        coopHud?.status(
          performance.now() < coopNoticeUntil
            ? coopNotice
            : snapshot.phase !== "playing"
              ? ""
              : idle !== undefined
                ? `You seem to be away · A bot takes over your soldier in ${idle} s unless you move`
                : away
                  ? `${away.name} disconnected · Waiting for them to rejoin`
                  : "",
        );
        if (newRound) {
          coopEarlyHits.clear();
          if (autoJoin) {
            const url = new URL(location.href);
            url.searchParams.delete("squadNext");
            url.searchParams.delete("join");
            window.history.replaceState(window.history.state, "", url);
          }
          game = new Game(new ListenedCollision(map, [renderer]), true, snapshot.duration, 12345, undefined, {
            map,
            humanPlayerIds: [...coopHumans],
            teamSize: snapshot.teamSize,
            tanks: snapshot.setup.tanks,
            rain: snapshot.setup.rain,
            humanTeam: snapshot.setup.side,
            humanSides: seatSides(snapshot.setup),
          });
          game.localPlayerId = client.seat!;
          applyCoopSnapshot(game, snapshot, local);
          presentMatch(battlePerformance.begin(), []);
        } else {
          renderer.remember(game);
          // Players join and leave mid-round; their soldiers change hands with bots.
          if (game.humanPlayerIds.join() !== coopHumans.join()) game.humanPlayerIds.splice(0, Infinity, ...coopHumans);
          game.localPlayerId = client.seat!;
          applyCoopSnapshot(game, snapshot, local);
        }
        // Craters, cut wire, broken cover and fallen buildings, replayed on this
        // map in the server's order; a gap rejoins for the whole history.
        const changes = events.flatMap((e) => (e.type === "destruction" ? [e.change] : []));
        if (!applyCoopDestruction(game, history ? [...history, ...changes] : changes) || game.map.destruction!.revision < snapshot.world)
          client.resync();
        const p = game.localPlayer,
          gun = mountedGun(game, p);
        // At a gun the mouse keeps its own look, held within the gun's arc.
        // Taking the server's (a round trip old) on every snapshot threw away
        // each move made since and the gun jerked back.
        if (gun?.field) client.keepLay(gun);
        if (gun) ({ yaw, pitch } = gunAim(gun, yaw, pitch));
        else if (p.mantle) yaw = mantleLook(p.mantle, yaw);
        if (p.hp <= 0) placingGun = false;
        game.events = events;
        for (const event of events) handle(event);
        if (snapshot.phase === "ended" && !document.getElementById("coop-rematch-status")) showCoopDebrief();
        battlefield.step(game);
      },
      rematch: (packet) => updateCoopRematch(packet, client.seat!),
      notice: (message) => {
        const line = document.getElementById("coop-rematch-status") ?? document.getElementById("coop-status");
        if (line) line.textContent = message;
      },
      squad: (packet) => {
        if (started || movingSquad) return;
        // The leader moved the squad before the first round: this page builds that battlefield.
        if (
          packet.setup.map !== map.id ||
          packet.setup.side !== playerSide() ||
          packet.setup.mode !== pageCoopMode ||
          !!packet.setup.versus !== pageVersus
        ) {
          followSquad(packet.setup);
          return;
        }
        if (!showBriefingMuster("muster")) return;
        const seat = client.seat!,
          seated = packet.seated;
        // Each arrival and departure is said on the page, with a chime.
        const was = lobbySeated ?? coopSeats.map((id) => id === seat);
        const came = coopSeats.filter((id) => seated[id] && !was[id] && id !== seat);
        const went = coopSeats.filter((id) => !seated[id] && was[id]);
        lobbySeated = seated;
        if (came.length) [660, 880].forEach((f, i) => setTimeout(() => sound(f, 0.09, 0.05), i * 110));
        const view: MusterView = {
          phase: "muster",
          localSeat: seat,
          seated,
          ready: packet.ready,
          away: packet.away ?? coopSeats.map(() => false),
          kits: packet.kits.map((kit) => musterKitName(kit)),
          setup: packet.setup,
          listed: packet.listed,
          code: squadCode(coopRoom!),
        };
        renderMuster(view);
        const news = [...came.map((id) => `Player ${id + 1} joined the squad`), ...went.map((id) => `Player ${id + 1} left`)];
        status.textContent = news.length ? `${news.join(" · ")} · ${musterStatus(view)}` : musterStatus(view);
        if (news.length) {
          status.classList.remove("squad-arrival");
          void status.offsetWidth;
          status.classList.add("squad-arrival");
        }
        // Ready with the chosen kit, or stand down to change it.
        const ready = packet.ready[seat],
          button = el("primary") as HTMLButtonElement;
        if (loadoutPicker) loadoutPicker.disabled = ready;
        button.innerHTML = ready ? "Cancel ready" : "Ready <span>→</span>";
        button.disabled = false;
        button.onclick = () => {
          if (client.readyUp(ready ? null : chosenLoadout)) button.disabled = true;
        };
      },
      // Your round striking home is marked as soon as the server says so, a
      // playout delay before the world it lands in is drawn.
      arrived: (events) => {
        for (const e of events)
          if (e.type === "impact" && e.hit && e.actor === client.seat) {
            coopEarlyHits.add(e.id);
            hitUntil = performance.now() + 150;
            sound(700, 0.035, 0.02);
          }
      },
      reconnecting: () => {
        clear();
        accumulator = 0;
        coopConnected = coopSeats.map(() => false);
        const rematch = document.getElementById("coop-rematch-status");
        if (rematch) {
          rematch.textContent = "Connection lost · Rejoining your seat…";
          (el("primary") as HTMLButtonElement).disabled = true;
        } else if (started) coopHud?.status("Connection lost · Rejoining your seat…");
        else status.textContent = "Rejoining your seat…";
      },
      // The server was updated or reset under the squad: everyone lands in a
      // fresh round of the same battle instead of a "room closed" screen.
      restarted: (wasPlaying) => {
        coopNotice = "The co-op server restarted · A fresh round is starting for the squad";
        coopNoticeUntil = performance.now() + 10_000;
        if (wasPlaying) coopHud?.status(coopNotice);
        else status.textContent = "The co-op server restarted · Rejoining the squad…";
      },
      error: (message, room) => {
        saveNetProfile(`room closed: ${message}`);
        coopClient = undefined;
        // The room fights elsewhere or for the other side: open that briefing in the same room.
        if (
          room &&
          (room.map !== map.id || room.side !== playerSide() || readCoopMode(room.mode) !== pageCoopMode) &&
          coopMapFor(room.map) &&
          !started
        ) {
          openCoopSetup(room.map, room.side, message, readCoopMode(room.mode), room.versus === true);
          return;
        }
        coopHud?.status("");
        const rematch = document.getElementById("coop-rematch-status");
        if (rematch) {
          rematch.textContent = message;
          if (loadoutPicker) loadoutPicker.disabled = true;
          const button = el("primary") as HTMLButtonElement;
          button.textContent = "Return to briefing";
          button.disabled = false;
          button.onclick = () => location.reload();
          return;
        }
        if (!started) {
          primary.disabled = false;
          kit.disabled = false;
          status.textContent = message;
          return;
        }
        paused = true;
        game.phase = "ended";
        clear();
        document.exitPointerLock();
        audio?.pause();
        menu(
          message.startsWith("You were idle") ? "Moved out for being idle" : "Co-op room closed",
          "Reload the invite link to join a new round.",
          "Return to briefing",
          () => location.reload(),
        );
        el("menu").querySelector("p")!.textContent = message;
      },
    },
    map,
    coopSetup(map.id as CoopMapId, tanksOn, rainOn, playerSide(), difficulty, pageCoopMode, pageVersus),
    listed,
  );
  coopClient = client;
}
function showCoopDebrief() {
  if (netProfileAuto) saveNetProfile("final whistle");
  paused = true;
  clear();
  document.exitPointerLock();
  const result = game.winner === "draw" ? "Draw" : game.winner === game.localPlayer.team ? "Victory" : "Defeat";
  const entry = serviceEntry(result);
  const score = `${ownThenEnemy(game)
    .map((team) => `${factions[factionFor(map, team)].name} ${game.scores[team]}`)
    .join(" / ")}`;
  // The muster leads, so who's ready and what's next read first; the
  // round's returns and scoreboard follow.
  menu(
    result,
    `Operation complete · ${score}`,
    "Ready for rematch",
    () => {},
    musterHTML("coop-rematch-status") + entry + (lives.length ? casualtyReturn(game, lives) : "") + table(),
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
  if (document.getElementById("coop-muster")) return true;
  const status = document.getElementById("coop-status"),
    hero = el("menu").querySelector(".briefing-hero");
  if (!status || !hero || !loadoutPicker) return false;
  for (const part of Array.from(
    el("menu").querySelectorAll<HTMLElement>(
      ".side-choice, .match-setup, .coop-invite, .squad-open, .coop-battlefields, .mode-choice, .squad-code-line, .panel > .brief",
    ),
  ))
    part.hidden = true;
  hero.insertAdjacentHTML("afterend", musterHTML(phase === "muster" ? "muster-status" : "coop-rematch-status"));
  // Before the first round the briefing's own status line becomes the muster's.
  if (phase === "muster") el("muster-status").replaceWith(status);
  else status.hidden = true;
  el("coop-muster").after(el("kit-slot"));
  bindMuster();
  return true;
}
function bindMuster() {
  const leave = document.createElement("button");
  leave.className = "secondary";
  leave.id = "leave-room";
  leave.textContent = "Leave squad";
  el("coop-muster").append(leave);
  leave.onclick = () => {
    coopClient?.leave();
    location.reload();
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
    invite.searchParams.set("join", "1");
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
      localStorage.setItem(squadOpenKey, listed.checked ? "1" : "0");
    } catch {
      /* this visit only */
    }
    coopClient?.list(listed.checked);
  };
}
// A kit's name in this army.
function musterKitName(kit: Loadout | null | undefined) {
  if (!kit) return null;
  try {
    return kitDetail(map, kit, tanksOn, factionFor(map, musterLast?.setup.side ?? playerSide())).name;
  } catch {
    return kit;
  }
}
// The modes a battlefield plays in co-op, its own first (src/ctf-hud.ts modeChoice offers the same).
function coopModesFor(mapId: string): { id: CoopMode; label: string }[] {
  const battlefield = coopMapFor(mapId)!;
  if (ctfOnly(battlefield)) return [{ id: "map" as const, label: "Capture the flag" }];
  return [
    { id: "map" as const, label: battlefield.offensive ? "Attack and defend" : "Domination" },
    ...(battlefield.offensive ? [{ id: "domination" as const, label: "Domination" }] : []),
    ...(supportsCtf(battlefield) ? [{ id: "ctf" as const, label: "Capture the flag" }] : []),
  ];
}
let musterMapList: MusterMap[] | undefined;
const musterMaps = () =>
  (musterMapList ??= coopHubMaps().map((m) => {
    const battlefield = coopMapFor(m.id)!;
    return { ...m, size: coopTeamSize(battlefield), tanks: supportsTanks(battlefield), rain: supportsRain(battlefield) };
  }));
let musterLast: MusterView | undefined,
  nextPicking = false;
// Fills the muster from the squad's latest news. The leader's half-made
// choices of the next match stay while they pick.
function renderMuster(v: MusterView) {
  const was = musterLast;
  musterLast = v;
  const seats = document.getElementById("muster-seats");
  if (!seats) return;
  seats.innerHTML = musterSeatsHTML(v, (seat) => factions[factionFor(map, seatSide(v.setup, seat))].name);
  el("muster-code").innerHTML = musterCodeHTML(v.code);
  const leads = musterLeader(v) === v.localSeat;
  const listed = el("muster-listed") as HTMLInputElement;
  listed.checked = v.listed;
  listed.disabled = !leads;
  listed.title = leads ? "" : "The squad leader decides";
  const same = JSON.stringify(was?.setup) === JSON.stringify(v.setup);
  if (leads && nextPicking && same && document.getElementById("coop-next-map")) return;
  nextPicking = false;
  el("muster-match").innerHTML = musterMatchHTML(v, musterMaps(), leads);
  if (leads) bindMatch();
}
// The leader's match choices: the squad moves when they press the button.
function bindMatch() {
  const mapPick = el("coop-next-map") as HTMLSelectElement,
    modePick = el("coop-next-mode") as HTMLSelectElement;
  const sidePick = el("coop-next-side") as HTMLSelectElement,
    levelPick = el("coop-next-difficulty") as HTMLSelectElement;
  const splitPick = el("coop-next-split") as HTMLSelectElement;
  const go = el("coop-next-go") as HTMLButtonElement,
    picks = [mapPick, modePick, sidePick, levelPick, splitPick];
  const chosen = () => {
    const last = musterLast!.setup,
      battlefield = coopMapFor(mapPick.value);
    if (!battlefield) return undefined;
    // Tanks and rain stay as they were on the same battlefield, and follow
    // the leader's own briefing choices on another.
    const here = battlefield.id === last.map;
    return coopSetup(
      battlefield.id as CoopMapId,
      here ? last.tanks : tanksOn,
      here ? last.rain : rainOn,
      sidePick.value === "red" ? "red" : "blue",
      readDifficulty(levelPick.value),
      readCoopMode(modePick.value),
      splitPick.value === "split",
    );
  };
  const offer = () => {
    const next = chosen();
    go.hidden = !next || JSON.stringify(next) === JSON.stringify(musterLast!.setup);
    go.disabled = false;
    go.textContent = next && next.map !== musterLast!.setup.map ? `Move the squad to ${coopMapNames[next.map]}` : "Move the squad";
  };
  mapPick.onchange = () => {
    // Another battlefield: its armies, its modes (a mode it also plays stays) and its picture.
    nextPicking = true;
    const m = musterMaps().find((x) => x.id === mapPick.value)!,
      mode = modePick.value;
    modePick.innerHTML = m.modes.map((o) => `<option value="${o.id}">${o.label}</option>`).join("");
    modePick.value = m.modes.some((o) => o.id === mode) ? mode : "map";
    modePick.disabled = m.modes.length < 2;
    for (const option of Array.from(sidePick.options)) option.textContent = m.sides[option.value as "blue" | "red"];
    el("muster-match")
      .querySelector<HTMLElement>(".muster-preview")!
      .style.setProperty("--preview", `url('${m.preview.replace(/'/g, "%27")}')`);
    offer();
  };
  modePick.onchange =
    sidePick.onchange =
    levelPick.onchange =
    splitPick.onchange =
      () => {
        nextPicking = true;
        offer();
      };
  go.onclick = () => {
    const next = chosen();
    if (next && coopClient?.next(next)) {
      for (const pick of picks) pick.disabled = true;
      go.disabled = true;
      el("coop-next-note").textContent = "Telling the squad…";
    }
  };
  offer();
}
// Everyone's page rebuilds the battlefield the leader picked and rejoins its
// seat there; the seat and the squad's invite link stay the same.
function followSquad(setup: CoopSetup) {
  if (movingSquad) return;
  movingSquad = true;
  const status = document.getElementById("coop-rematch-status") ?? document.getElementById("coop-status");
  if (status) status.textContent = `Moving the squad to ${coopMapNames[setup.map]}…`;
  (el("primary") as HTMLButtonElement).disabled = true;
  const next = new URLSearchParams(params);
  next.set("map", setup.map);
  next.set("side", setup.side);
  if (setup.versus) next.set("versus", "1");
  else next.delete("versus");
  next.set("difficulty", setup.difficulty);
  if (setup.mode === "map") next.delete("mode");
  else next.set("mode", setup.mode);
  next.delete("join");
  next.set("squadNext", "1");
  location.replace(`?${next}${location.hash}`);
}
function updateCoopRematch(packet: Extract<RoomMessage, { type: "rematch" }>, seat: number) {
  if (movingSquad) return;
  // This page's battlefield and side: the last round's, or the briefing's.
  const side = started && coopRoomSetup ? coopRoomSetup.side : playerSide();
  if (
    packet.setup.map !== map.id ||
    packet.setup.side !== side ||
    packet.setup.mode !== pageCoopMode ||
    !!packet.setup.versus !== (started && coopRoomSetup ? !!coopRoomSetup.versus : pageVersus)
  ) {
    followSquad(packet.setup);
    return;
  }
  if (!document.getElementById("coop-rematch-status") && (started || !showBriefingMuster("rematch"))) return;
  renderMuster({
    phase: "rematch",
    localSeat: seat,
    seated: packet.seated,
    ready: packet.ready,
    away: coopSeats.map((id) => packet.seated[id] && !packet.connected[id]),
    kits: packet.kits.map((kit) => musterKitName(kit)),
    setup: packet.setup,
    listed: packet.listed,
    code: squadCode(coopRoom!),
  });
  const status = el("coop-rematch-status");
  const button = el("primary") as HTMLButtonElement;
  const select = loadoutPicker!;
  const ready = packet.ready[seat];
  const others = mates(
    seat,
    coopSeats.filter((id) => packet.seated?.[id] ?? id < 2),
    packet.connected,
    [],
  );
  const away = others.find((m) => !m.connected),
    waiting = others.filter((m) => !packet.ready[m.seat]);
  const solo = others.length === 1;
  status.textContent = away
    ? `${away.name} disconnected · Waiting for them to rejoin`
    : ready
      ? waiting.length
        ? `You’re ready · Waiting for ${solo ? "your teammate" : waiting.map((m) => m.name).join(", ")}`
        : "You’re ready"
      : others.length && !waiting.length
        ? solo
          ? "Your teammate is ready"
          : "Everyone else is ready"
        : solo
          ? "Both players must ready up within one minute."
          : !others.length
            ? "Press Ready for the next round."
            : "Everyone must ready up within one minute.";
  if (packet.kit) select.value = packet.kit;
  select.disabled = ready;
  button.textContent = ready ? "Cancel ready" : "Ready for rematch";
  button.disabled = false;
  button.onclick = () => {
    if (!ready) chosenLoadout = select.value as Loadout;
    if (coopClient?.rematch(ready ? null : (select.value as Loadout))) button.disabled = true;
  };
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
  const callsignKey = "sector-control-callsign";
  if (result !== undefined) {
    const previousSplits = bestSplits(browserStorage);
    const saved = recordTrialTime(result.ticks, browserStorage, new Date(), result.splits);
    let name = "";
    try {
      name = browserStorage?.getItem(callsignKey) ?? "";
    } catch {
      /* Storage can be blocked. */
    }
    trial = trialResultHTML(result, saved, previousSplits, leaderboard.available, name);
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
    const input = el("leaderboard-name") as HTMLInputElement,
      post = el("leaderboard-post") as HTMLButtonElement;
    const player = leaderboardPlayer(browserStorage);
    const show = (reply: BoardReply) => {
      board.innerHTML = onlineBoardHTML(reply, cleanName(input.value));
    };
    const fail = (e: unknown) => {
      board.innerHTML = `<small class="leaderboard-error">${String(e instanceof Error ? e.message : e).replace(/[<>&]/g, "")}</small>`;
    };
    leaderboard.top(player).then(show, () => fail("The leaderboard can't be reached right now."));
    form.onsubmit = (event) => {
      event.preventDefault();
      const name = cleanName(input.value);
      input.value = name;
      try {
        browserStorage?.setItem(callsignKey, name);
      } catch {
        /* Storage can be blocked. */
      }
      post.disabled = true;
      post.textContent = "Posting…";
      leaderboard.submit({ revision: trainingCourseRevision, player, name, ticks: result.ticks, splits: result.splits }).then(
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
    coopClient?.input({
      ...idle(),
      yaw,
      pitch,
      crouch: game.localPlayer.crouched,
      prone: game.localPlayer.prone,
      firstPerson: preferredFirstPerson,
    });
    const seat = coopClient?.seat ?? game.localPlayerId;
    menu(
      "Operation menu",
      "The online match is still running.",
      "Resume operation",
      () => resume(),
      squadRosterHTML(
        seat,
        coopSeats.map((id) => coopHumans.includes(id)),
        coopSeats.map((id) => id === seat || coopConnected[id]),
        undefined,
        squadCode(coopRoom!),
      ) + '<button class="secondary" id="leave-room">Leave squad</button>',
    );
    addCoopKitChoice();
    el("leave-room").onclick = () => {
      coopClient?.leave();
      location.reload();
    };
    return;
  }
  menu(
    "Operation paused",
    training
      ? "Resume your exercise, change gear, resupply or choose another station below."
      : reinforcementsLeft(game, game.localPlayer.team)
        ? "Press Escape or click Resume to continue. Redeploy ends this life and respawns you in three seconds."
        : "Press Escape or click Resume to continue. Your side has no reinforcements left, so there is no redeploy.",
    "Resume operation",
    () => resume(),
    `<div class="pause-actions">
      <button class="secondary" id="redeploy" ${game.localPlayer.hp <= 0 || !reinforcementsLeft(game, game.localPlayer.team) ? "disabled" : ""} title="Die now and redeploy at your team spawn in three seconds">Redeploy</button>
      <button class="secondary" id="restart">${training ? "Restart exercise" : "Restart match"}</button>
      ${training ? `<button class="secondary" id="restart-trial">${training.trial ? "Restart timed course" : "Run the timed course"}</button>` : ""}
      <button class="secondary" id="select-map" aria-expanded="false" aria-controls="pause-map-picker">Select map</button>
    </div>
    <div id="pause-map-picker" class="pause-map-picker hidden">
      <p>Choosing a different battlefield ends this match.</p>
      ${battlefieldChoices()}
    </div>`,
  );
  el("redeploy").onclick = () => {
    pendingRedeploy = true;
    resume(true);
  };
  el("restart").onclick = () => {
    if (training) training.select(training.lesson, true);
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
// What the disabled Begin button says while the battlefield is built.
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
function showPreparing(stage: string | undefined) {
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
// Raise a co-op squad: a fresh room on this battlefield (or Fort Vaux where
// co-op doesn't fight) and side, whose briefing has the invite link to share.
function raiseSquadHref() {
  const battlefield = coopMapFor(map.id) ?? defaultCoopMap;
  return squadLink(location.pathname, newSquadRoom(), battlefield.id, playerSide());
}
// The landing's co-op hub (src/coop/squad-board.ts): every co-op battlefield,
// with each side's army, raised as one fresh squad name per page.
const hubSquadRoom = newSquadRoom();
function coopHubMaps(): CoopHubMap[] {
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
function coopHubOptions() {
  return {
    maps: coopHubMaps(),
    map: (coopMapFor(map.id) ?? defaultCoopMap).id,
    side: playerSide(),
    difficulty,
    board: warOfficeBoard,
    open: squadOpen(),
  };
}
// The hero's Co-op button says how many squads have room right now.
function countOpenSquads(open: number) {
  const count = document.getElementById("hero-coop-count");
  if (count) count.textContent = open ? `${open} open squad${open === 1 ? "" : "s"} now` : "Raise a squad with friends";
}
function squadLinkHTML(landing = false) {
  if (landing || coopMode || !coopEndpoint || mapTraits(map).practice) return "";
  return `<a class="secondary squad-link" href="${raiseSquadHref()}" title="Play this battle with up to three friends">Raise a co-op squad</a>`;
}
function squadNames(listing: SquadListing) {
  const battlefield = coopMapFor(listing.map);
  if (!battlefield) return undefined;
  return {
    map: battlefield.name,
    side: factions[factionFor(battlefield, listing.side)].name,
    href: squadLink(location.pathname, listing.room, listing.map, listing.side, undefined, undefined, true),
  };
}
// "Open squad": the room goes on the landing's Join a squad board. Remembered per browser.
function squadOpen() {
  try {
    return localStorage.getItem(squadOpenKey) !== "0";
  } catch {
    return true;
  }
}
// Everyone lands on the briefing with its clips; the Training Grounds are offered
// from the hero, called out until this browser finishes the guided course.
function trainingLink() {
  if (mapTraits(map).practice || coopMode) return "";
  return `<a class="secondary training-link${trained ? "" : " recommended"}" href="?map=training">${trained ? "Training Grounds" : "New here? Start in the Training Grounds"}</a>`;
}
function heroLinksHTML(landing = false) {
  return `${trainingLink()}${squadLinkHTML(landing)}<a class="secondary armory-link" href="armory/" target="_blank" rel="noopener">Armory</a>`;
}
// The landing page's first screen: the name, what the game is, one button to
// deploy, and the battlefield itself fighting behind it (src/showcase.ts).
// Until the live battle starts, and wherever it can't (phones, reduced motion),
// the battlefield's own picture stands in.
function landingHeroHTML(subtitle: string, facts: string) {
  return `<div class="briefing-hero landing-hero">
    <div class="hero-dip" aria-hidden="true"></div>
    <div class="hero-live-tag" hidden><span>LIVE</span> ${teamSize} v ${teamSize} · bots fighting in your browser right now</div>
    <div class="hero-text">
      <h1 class="hero-wordmark"><img src="${wordmarkURL}" alt="Bellum Magnum" width="1413" height="234"></h1>
      <div class="hero-pitch">${heroPitch}</div>
      <div class="hero-actions"><button type="button" class="hero-deploy" id="hero-deploy" disabled>Preparing battlefield…</button>${coopEndpoint ? heroCoopHTML() : ""}<div class="hero-links">${heroLinksHTML(true)}</div></div>
    </div>
    <aside class="hero-now" aria-label="Your battlefield">
      <div class="eyebrow">${returningSoldier ? "WHERE YOU LEFT OFF" : "YOUR BATTLEFIELD"}</div>
      <h2>${map.name}</h2>
      ${facts}
      <p>${subtitle}</p>
      <a class="hero-change" href="#landing-fields">Choose another battlefield</a>
    </aside>
    <a class="hero-scroll" href="#landing-briefing" aria-label="Read the briefing">Briefing</a>
  </div>`;
}
// "What a battle feels like": filmed clips beside what they show (src/landing-clips.ts).
function landingClipsHTML() {
  return featureRowsHTML();
}
// The live battle behind the landing hero (src/showcase.ts): the battlefield
// you are about to deploy to, same side and size, fought by bots.
function startShowcase() {
  const hero = el("menu").querySelector<HTMLElement>(".landing-hero");
  const refusal = showcaseRefusal(params, {
    landing: !!hero && !started && !coopMode && !training,
    phone: !!touchVisit.notice,
    reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
    scripted: autoplay || demo || params.has("playtest") || params.has("profile"),
  });
  if (refusal || !hero || !renderer) return;
  const dip = hero.querySelector<HTMLElement>(".hero-dip");
  let shownDip = -1;
  try {
    showcase = new LandingShowcase(
      {
        renderer,
        battlefield,
        map,
        create: (seed) => {
          const g = new Game(
            new ListenedCollision(map, [renderer]),
            true,
            30 * 60 * 20,
            4000 + seed,
            { difficulty },
            { map, teamSize, humanPlayerIds: [], humanTeam: playerSide(), tanks: tanksOn, rain: rainOn },
          );
          // Soldier zero wears the kit you chose, so Begin keeps his model too.
          g.selectLoadout(g.players[0], chosenLoadout);
          return g;
        },
        onDip: (opacity) => {
          const rounded = Math.round(opacity * 50) / 50;
          if (dip && rounded !== shownDip) {
            shownDip = rounded;
            dip.style.opacity = String(rounded);
          }
        },
        autoRender: !(coopSmoke || drawingOff),
        // ?showcase=1 keeps it on whatever the pace, for a look on a software GPU.
        onSlow:
          params.get("showcase") === "1"
            ? undefined
            : () => {
                console.info("Live battle too slow on this computer; showing the still picture");
                showcase?.stop();
                showcase = undefined;
                hero.classList.remove("live");
                hero.querySelector<HTMLElement>(".hero-live-tag")?.setAttribute("hidden", "");
                if (dip) dip.style.opacity = "0";
              },
      },
      Math.floor(Math.random() * 1000),
    );
  } catch (error) {
    console.warn("Live battle skipped", error);
    showcase = undefined;
    return;
  }
  showcase.show(heroVisible && !document.hidden);
  hero.classList.add("live");
  hero.querySelector<HTMLElement>(".hero-live-tag")?.removeAttribute("hidden");
}
// The hero's Deploy button is the briefing's own Begin button, wherever the
// page is scrolled to: it mirrors its label and state and presses it.
// While the hero is on screen the sticky deploy bar steps aside.
let showcase: LandingShowcase | undefined;
// A distant front behind the landing page (src/landing-sound.ts): silent
// until the soldier turns it on (remembered); never in scripted runs.
let landingSound: LandingSoundscape | undefined;
let heroObserver: IntersectionObserver | undefined;
let heroVisible = true;
function wireLandingHero() {
  const panel = el("menu").querySelector<HTMLElement>(".panel.landing-page"),
    hero = panel?.querySelector<HTMLElement>(".landing-hero"),
    deploy = document.getElementById("hero-deploy") as HTMLButtonElement | null,
    primary = document.getElementById("primary") as HTMLButtonElement | null;
  if (!panel || !hero || !deploy || !primary) return;
  const page = arrangeLandingPage(panel, {
    returning: returningSoldier,
    battlefieldName: map.name,
    monogram: publicAsset("favicon.svg"),
    kitName: () => loadoutPicker?.selected?.name,
  });
  // bellummagnum.com/#coop opens on the co-op hub: the page to share for co-op.
  if (location.hash === "#coop") requestAnimationFrame(() => panel.querySelector("#coop")?.scrollIntoView({ block: "start" }));
  // A returning soldier carries on with one click as the kit they chose last;
  // anyone else opens the deploy sheet to choose a side and kit first.
  const carryOn = returningSoldier && !panel.classList.contains("phone");
  if (carryOn) {
    deploy.insertAdjacentHTML("afterend", `<button type="button" class="hero-sheet-link">Change side or kit</button>`);
    hero.querySelector<HTMLButtonElement>(".hero-sheet-link")!.onclick = (e) => page?.open(e.currentTarget as HTMLElement);
  }
  const mirror = () => {
    const busy = primary.disabled || primary.hasAttribute("aria-busy");
    const text = (primary.textContent ?? "").replace("→", "").trim();
    if (!carryOn) {
      deploy.disabled = false;
      deploy.classList.remove("busy");
      deploy.innerHTML = `Deploy <span aria-hidden="true">→</span>`;
      return;
    }
    // Begin reads "Continue as <kit>" here; anything else it says (the
    // build's progress) is said here too.
    deploy.disabled = busy;
    deploy.classList.toggle("busy", busy);
    const kit = loadoutPicker?.selected?.name;
    if (!busy && /^begin operation$/i.test(text))
      deploy.innerHTML = `${kit ? `Continue as ${escapeText(kit)}` : "Deploy"} <span aria-hidden="true">→</span>`;
    else deploy.textContent = text || "Preparing battlefield…";
  };
  mirror();
  new MutationObserver(mirror).observe(primary, { attributes: true, childList: true, characterData: true, subtree: true });
  loadoutPicker?.element.addEventListener("kitchange", mirror);
  deploy.onclick = () => (carryOn ? primary.click() : page?.open(deploy));
  landingSound ??= new LandingSoundscape(!navigator.webdriver && !demo && !params.has("playtest") && !params.has("renderReview"));
  landingSound.volume(audioVolume);
  hero.append(landingSound.button("hero-sound"));
  page?.nav.querySelector(".landing-nav-deploy")?.before(landingSound.button("nav-sound"));
  landingSound.listen(panel);
  // The page's own colour starts where the hero ends.
  const measure = () => panel.style.setProperty("--hero-h", `${hero.offsetHeight}px`);
  measure();
  new ResizeObserver(measure).observe(hero);
  heroObserver?.disconnect();
  heroObserver = new IntersectionObserver(
    ([entry]) => {
      heroVisible = entry.isIntersecting;
      panel.classList.toggle("hero-in-view", entry.intersectionRatio > 0.35);
      showcase?.show(heroVisible && !document.hidden);
      landingSound?.scene(Math.min(1, entry.intersectionRatio / 0.6));
    },
    { root: panel, threshold: [0, 0.2, 0.35, 0.6] },
  );
  heroObserver.observe(hero);
  for (const link of Array.from(panel.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')))
    link.addEventListener("click", (e: MouseEvent) => {
      if (link.hasAttribute("data-close")) return;
      const target = panel.querySelector(link.getAttribute("href")!);
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    });
}
const escapeText = (text: string) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
document.addEventListener("visibilitychange", () => showcase?.show(heroVisible && !document.hidden));
// Enable the briefing's Begin button once the renderer is built.
function armPrimary() {
  const primary = document.getElementById("primary") as HTMLButtonElement | null;
  if (!primary?.dataset.label) return;
  primary.innerHTML = `${primary.dataset.label} <span>→</span>`;
  primary.disabled = false;
  primary.removeAttribute("aria-busy");
  delete primary.dataset.label;
  // Moved here by the squad leader: back into the seat without a click.
  if (autoJoin && !started && !coopClient) primary.click();
}
// Picking another map loads a new page. Mark the card at once, so the choice
// shows while the next battlefield loads.
let leavingForMap = false;
document.addEventListener("click", (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const card = (e.target as Element).closest?.<HTMLAnchorElement>(".map-choice a[data-battlefield]");
  if (!card) return;
  leavingForMap = true;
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
  reinforcementNotices.event(game, e, performance.now(), teamName);
  offensiveNotices.event(game, e, performance.now());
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
    lives.push(soldierIdentity(map, game.localPlayer.team, recordSeed + matchSerial - 1, lives.length, careerRank()));
    identityNoticeUntil = game.tick + 150;
  }
  if ((e.type === "death" || e.type === "respawn") && e.actor === game.localPlayerId) {
    crouchInput.reset();
    sprintInput.reset();
  }
  renderer.effect(e);
  battlefield.event(game, e);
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
  if (e.type === "artilleryImpact") {
    if (e.actor === game.localPlayerId && e.hits.some((hit) => hit.target !== game.localPlayerId)) hitUntil = performance.now() + 200;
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
    const heard = own && e.phase === "start" && !!coopClient?.melee.claims(e.kind);
    if (!heard && dist(listener, e.phase === "start" ? from : e.at) < 24) {
      if (e.phase === "start" && e.kind === "charge") playChargeYell(audio, own ? null : from, 1, own ? 0.045 : 0.05);
      else if (e.phase === "start") playThrust(audio, own ? null : from, e.kind === "butt");
      else
        playBladeHit(
          audio,
          own || struck ? null : e.at,
          e.kind === "butt",
          !!e.killed,
          undefined,
          !!game.players.find((q) => q.id === e.target)?.strawDummy,
        );
    }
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
    hitUntil = performance.now() + 150;
    sound(700, 0.035, 0.02);
  }
  if (e.type === "damage" && e.actor === game.localPlayerId) {
    damageUntil = performance.now() + 250;
    // Hit and still fighting: a wound for the service record.
    if (e.kind !== "gas" && game.localPlayer.hp > 0) woundedThisMatch = true;
    // Gas burns every half second; a thud each time would drown everything.
    if (e.kind !== "gas") sound(60, 0.2, 0.12);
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
  if (e.type === "reload" && e.actor === game.localPlayerId && game.localPlayer.weapon !== "serviceRifle") sound(240, 0.15);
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
    sound(440, 0.6);
    const ending = battleEnding(map, e.winner);
    if (ending) audio?.bugle(ending.call);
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
    const reason = offensiveEndReason(game) || reinforcementEndReason(game, teamName);
    menu(
      result,
      game.offensive
        ? `Operation complete · ${reason ? reason + " · " : ""}${offensiveSummary(game.offensive)}`
        : `Operation complete · ${reason ? reason + " · " : ""}${game.scoring === "ctf" ? "Capture the flag · " : game.scoring === "domination" ? "Domination · " : game.scoring === "eliminations" ? "Eliminations · " : ""}${ownThenEnemy(
            game,
          )
            .map((team) => `${factions[factionFor(map, team)].name} ${game.scores[team]}`)
            .join(" / ")}`,
      "Deploy again",
      start,
      (ending ? endingPassage(ending) : "") +
        serviceEntry(result, ending?.honour) +
        battlefieldChoices() +
        (lives.length ? casualtyReturn(game, lives) : "") +
        table(),
    );
  }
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
  });
  career = entry.record;
  saveRecord(career, browserStorage);
  Object.assign(viewInsignia, insigniaFor(career));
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
  noteOpenBattle(now);
  if (botDebug && !coopClient) {
    const me = game.localPlayer,
      look = weaponAim(me).yaw;
    botDebug.draw(game, { x: me.x + Math.sin(look) * 20, z: me.z - Math.cos(look) * 20 });
  }
  // Build this tick's HUD markup first and touch the DOM only where it changed:
  // rewriting unchanged innerHTML every 50 ms reparses and relayouts it.
  const staged: Partial<Record<keyof typeof hudTargets, string>> = {};
  const p = game.localPlayer;
  const playing = !paused && !held("scoreboard");
  const aimingScope = p.hp > 0 && !paused && !tacticalMap.open && scoped(p) && sighted(p, game.tick, true);
  const periscopeView = p.hp > 0 && !paused && !tacticalMap.open && periscopeRaised(p);
  // The bayonet reach cue (src/melee.ts): an enemy V would strike right now.
  const meleeCue =
    playing &&
    p.hp > 0 &&
    !tacticalMap.open &&
    !periscopeView &&
    !aimingScope &&
    !p.unarmed &&
    p.tank === undefined &&
    p.mountedGun === undefined &&
    !(game.ctf && carriedFlag(game, p)) &&
    meleeReady(game, p)
      ? meleeReach(game, p)
      : undefined;
  const meleeTarget = meleeCue?.target ? meleeCue : undefined;
  // A player's charge (src/melee.ts meleeRules.rush): the breath left, the
  // closing vignette and the breathing that quickens as it runs out.
  const charging = playing && p.hp > 0 && p.melee?.kind === "charge" && !p.melee.struck && game.humanPlayerIds.includes(p.id);
  const chargeAge = charging ? (game.tick - p.melee!.startTick) / meleeRules.rush.maxTicks : 0;
  const chargeBreath = Math.max(0, 1 - chargeAge);
  chargeVignette.style.opacity = charging ? (0.45 + 0.5 * Math.min(1, chargeAge)).toFixed(2) : "0";
  if (charging && audio && now >= nextChargeBreath) {
    playBreath(audio, Math.min(1, chargeAge));
    nextChargeBreath = now + 720 - 300 * Math.min(1, chargeAge);
  } else if (!charging) nextChargeBreath = 0;
  const mirrorText = !paused && now < periscopeNoticeUntil ? "MIRROR SHOT AWAY · AIM FROM THE SHOULDER UNTIL YOU REDEPLOY" : "";
  if (periscopeNotice.textContent !== mirrorText) periscopeNotice.textContent = mirrorText;
  const clearHUD = playing && !tacticalMap.open;
  // Training teaches the standard HUD, so the Front line preset waits for a battle.
  const frontLine = settings.hud === "frontLine" && !training;
  root.classList.toggle("hud-frontline", frontLine);
  root.classList.toggle("dead", p.hp <= 0);
  staged.combat = playing
    ? combatFeedback.html(
        game,
        renderer.deathView?.yaw ?? weaponAim(p).yaw,
        p.hp <= 0 ? deploymentChoice(p) + nextKitLine(p) : "",
        p.hp <= 0 && lives.length ? casualtyNote(lives.at(-1)!, game.map) : "",
      )
    : "";
  const identityText =
    playing && !tacticalMap.open && p.hp > 0 && lives.length > 0 && game.tick < identityNoticeUntil
      ? deployNotice(lives.at(-1)!) + (game.ctf ? ctfDeployLine(game) : "")
      : "";
  if (identityText !== displayedIdentity) identityNotice.innerHTML = displayedIdentity = identityText;
  // Through a scope or periscope the kill feed stays (players asked to see
  // their kills land); the stylesheet hides the minimap there instead.
  battleSidebar.hidden = !clearHUD || frontLine;
  if (!battleSidebar.hidden) {
    if (!aimingScope && !periscopeView) {
      minimap.update(game, game.scoring !== "eliminations" && (!training || training.combat));
      minimapGas.update(game, minimap.plane);
    }
    const feed = (game.ctf ? ctfAnnouncer.killFeed(game) : "") + combatFeedback.killFeed(game);
    if (feed !== displayedFeed) {
      killFeed.innerHTML = displayedFeed = feed;
    }
  }
  const confirmation = clearHUD ? combatFeedback.killConfirmation(game) : "";
  if (killNotice.textContent !== confirmation) killNotice.textContent = confirmation;
  const flagLine = clearHUD && game.ctf ? ctfAnnouncer.notice(game) : "";
  if (flagNotice.innerHTML !== flagLine) flagNotice.innerHTML = flagLine;
  root.classList.toggle("flag-carrier", !!game.ctf && p.hp > 0 && !!carriedFlag(game, p));
  const countdown = boundaryCountdown(game, p),
    outside = !paused && p.hp > 0 && countdown !== null && beyondPlayArea(p.x, p.z, game.map) > 0,
    boundaryText = outside ? `OUT OF BOUNDS · RETURN TO THE LINE · ${countdown ? `ARTILLERY IN ${countdown}` : "ARTILLERY INBOUND"}` : "";
  if (boundaryNotice.textContent !== boundaryText) boundaryNotice.textContent = boundaryText;
  const gasLine = paused ? { text: "", danger: false } : gasNotice(game, p, keyLabel(settings.bindings.mask));
  if (gasWarning.textContent !== gasLine.text) gasWarning.textContent = gasLine.text;
  gasWarning.classList.toggle("danger", gasLine.danger);
  const canDropFlame = clearHUD && canDropEmptyFlame(game, p);
  const emptyFlameText = canDropFlame ? `FLAME KIT EMPTY · PRESS ${keyLabel(settings.bindings.interact)} TO DROP` : "";
  if (emptyFlameNotice.textContent !== emptyFlameText) emptyFlameNotice.textContent = emptyFlameText;
  gasScreen.update(game, p, preferredFirstPerson && !renderer.deathView, !paused && !tacticalMap.open);
  root.classList.toggle("out-of-bounds", outside);
  offensiveNotices.tick(game, now);
  const attackNotice = paused ? "" : offensiveNotices.text(now);
  const tally = training ? "" : reinforcementTally(game),
    notice = paused ? "" : attackNotice || reinforcementNotices.text(now);
  if (reinforcementTallyBox.innerHTML !== tally) reinforcementTallyBox.innerHTML = tally;
  if (reinforcementNotice.textContent !== notice) reinforcementNotice.textContent = notice;
  reinforcementNotice.classList.toggle("urgent", attackNotice ? offensiveNotices.urgent(now) : reinforcementNotices.urgent(now));
  renderer.spectating = spectateTarget(game, renderer.spectating, spectateNext);
  spectateNext = false;
  const watched = renderer.spectating === null ? undefined : game.players[renderer.spectating];
  const watching = watched && !paused ? `WATCHING ${soldierName(watched, game.map)} · LMB NEXT` : "";
  if (spectateLabel.textContent !== watching) spectateLabel.textContent = watching;
  el("reticle").classList.toggle("hidden", sighted(p, game.tick, true) && !scoped(p) && !periscopeView);
  el("reticle").classList.toggle("melee-reach", !!meleeTarget);
  const ring = el("spread-ring"),
    ringRadius =
      paused || tacticalMap.open || renderer.deathView
        ? 0
        : Math.round(
            spreadRingRadius(
              p,
              game.tick,
              renderer.camera.camera!.fov,
              innerHeight,
              true,
              p.weapon === "machineGun" ? lmgBrace(p, game.map) : undefined,
            ),
          );
  ring.classList.toggle("hidden", !ringRadius);
  if (ringRadius && ring.style.getPropertyValue("--r") !== `${ringRadius}px`) ring.style.setProperty("--r", `${ringRadius}px`);
  // Your side's score sits on the left in blue, the enemy's on the right in red.
  const [ownSide, enemySide] = ownThenEnemy(game);
  el("blue").textContent = String(game.scores[ownSide]);
  el("red").textContent = String(game.scores[enemySide]);
  const t = Math.ceil((game.duration - game.tick) / 30);
  el("clock").textContent = `${Math.floor(t / 60)
    .toString()
    .padStart(2, "0")}:${(t % 60).toString().padStart(2, "0")}`;
  if (training) el("clock").textContent = "TRAINING";
  if (game.offensive) el("clock").textContent = offensiveClock(game);
  staged.sectors = game.ctf
    ? ctfStrip(game)
    : game.offensive
      ? offensiveStrip(game)
      : game.scoring === "eliminations"
        ? '<span class="sector">TRENCH DUEL · ELIMINATIONS</span>'
        : (game.scoring === "domination" ? `<span class="mode-tag">DOMINATION<small>FIRST TO ${game.scoreLimit}</small></span>` : "") +
          game.sectors
            .map(
              (s) =>
                `<span class="sector flag-sector ${s.contested ? "contested" : s.owner ? hue(game, s.owner) : ""}" title="${s.id}${s.name ? " · " + s.name : ""} · ${s.contested ? "Contested · scoring paused" : s.owner ? (s.owner === ownSide ? "Held by your side" : "Held by the enemy") : "Neutral"}">${s.id}<div class="bar"><i class="${enemyAhead(s.control, ownSide) ? "redbar" : ""}" style="width:${Math.abs(s.control) * 100}%"></i></div></span>`,
            )
            .join("");
  if (training) {
    el("blue").textContent = String(training.completed);
    el("red").textContent = String(trainingStations.length);
    staged.sectors = training.trial
      ? '<span class="mode-tag">TIMED COURSE<small>PAUSES DON\u2019T COUNT</small></span>'
      : '<span class="mode-tag">FIELD EXERCISES<small>NO TIME LIMIT</small></span>';
    trainingOverlay.hidden = !clearHUD;
    trainingAction.hidden = !clearHUD || p.hp <= 0 || training.free || params.has("overview");
    if (!trainingOverlay.hidden) staged.training = trainingHUD(training, game);
    if (!trainingAction.hidden) staged.trainingAction = trainingPrompt(training, game, settings);
  }
  staged.health = `<small>VITALS / ${factions[p.faction ?? factionFor(map, p.team)].name.toUpperCase()}</small><strong>${Math.ceil(p.hp)}<em> HP</em></strong><div class="bar"><i style="width:${p.hp}%"></i></div>${game.tick < p.protectedUntil && p.hp > 0 ? "<small>SPAWN PROTECTION</small>" : ""}`;
  root.classList.toggle("scoped", aimingScope);
  root.classList.toggle("periscope", periscopeView);
  staged.ammo = `<small>${p.weaponId ?? weaponProfiles[p.weapon].label}</small><strong>${Math.max(0, p.ammo - (coopClient?.fire.unconfirmed ?? 0))}<em> / ${p.reserve}</em></strong><small>${game.ctf && p.hp > 0 && carriedFlag(game, p) ? "SLUNG · BOTH HANDS ON THE FLAG" : p.melee ? (p.melee.kind === "charge" ? "BAYONET CHARGE / RECOVERY" : "MELEE / RECOVERY") : p.reloadAt ? "RELOADING · " + ((p.reloadAt - game.tick) / 30).toFixed(1) + "s" : p.weapon === "serviceRifle" && game.tick < p.nextShot ? "CYCLING BOLT · " + ((p.nextShot - game.tick) / 30).toFixed(1) + "s" : p.weapon === "serviceRifle" ? "BOLT ACTION · CLICK TO FIRE" : p.weapon === "machineGun" ? "AUTO · HOLD TO FIRE / BRACE FOR ACCURACY" : "SEMI · CLICK TO FIRE"}</small><small>${keyLabel(settings.bindings.grenade)} · GRENADES ${p.grenades}　 ${keyLabel(settings.bindings.smoke)} · SMOKE ${p.smokes}</small>`;
  const readyIn = Math.max(0, Math.ceil((game.artillery.readyAt[p.team] - game.tick) / 30));
  const flareIn = Math.max(0, Math.ceil((game.flares.readyAt[p.team] - game.tick) / 30));
  const whistleIn = Math.ceil(whistleReadyIn(game, p.team) / 30);
  staged.ammo += `<small>${keyLabel(settings.bindings.whistle)} · WHISTLE ${whistleIn ? whistleIn + "s" : "READY"}</small>`;
  const battery = artilleryReadiness(game, p);
  staged.ammo += `<small${battery.ready ? ' class="artillery-ready"' : ""}>${keyLabel(settings.bindings.tactical)} · ${
    game.map.artillery === false
      ? "FLOOR PLAN"
      : `${battery.ready ? "CALL ARTILLERY · READY" : `ARTILLERY ${readyIn ? readyIn + "s" : "FIRING"}`}${game.map.night ? ` · FLARE ${flareIn ? flareIn + "s" : "READY"}` : ""}`
  }</small>`;
  if (!paused && artilleryWatch.update(game, p, now, !!training)) audio?.fieldTelephone("ready");
  // Opening the map answers the prompt; it does not come back on closing.
  if (tacticalMap.open) artilleryWatch.until = 0;
  showArtilleryBanner(
    !playing || tacticalMap.open || p.hp <= 0
      ? null
      : (strikeBanner(game, p) ??
          (now < artilleryWatch.until ? readyBanner(keyLabel(settings.bindings.tactical), !!gasMap(game.map)) : null)),
  );
  if (gasMap(game.map)) staged.ammo += `<small>${gasStatus(game, p, keyLabel(settings.bindings.mask))}</small>`;
  tacticalMap.update();
  el("artillery-status").textContent = now < artilleryNoticeUntil ? artilleryNotice : now < calloutUntil ? callout : "";
  const sector =
    game.scoring !== "eliminations" && !game.ctf
      ? game.sectors.find((s) => (game.scoring === "domination" ? flagContains(game, p, s) : dist(s, p) <= 8))
      : undefined;
  if (sector)
    staged.health += `<small>${game.scoring === "domination" ? "FLAG" : "SECTOR"} ${sector.id}${sector.name ? " · " + sector.name.toUpperCase() : ""} · ${sector.contested ? "CONTESTED" : (sector.owner?.toUpperCase() ?? "NEUTRAL")}</small>`;
  const ledge = map.terrain && !p.mantle && !p.hop && !p.fall && mantleLanding(p, { x: Math.sin(p.yaw), z: -Math.cos(p.yaw) }, game.map);
  staged.capture =
    p.hp <= 0
      ? outOfReinforcements(game, p)
        ? "<h2>NO REINFORCEMENTS</h2>"
        : `<h2>SOLDIER DOWN</h2><p>Redeploying in ${Math.ceil((p.respawnAt - game.tick) / 30)}s</p>`
      : p.mantle
        ? "<small>CLIMBING TRENCH EDGE</small>"
        : ledge && !(game.scoring === "domination" && sector)
          ? `<small>${keyLabel(settings.bindings.mantle)} · MANTLE</small>`
          : p.melee?.kind === "charge" && !p.melee.struck
            ? `<small class="charge-prompt">BAYONET CHARGE · KEEP SPRINTING</small><div class="bar"><i style="width:${Math.round(chargeBreath * 100)}%"></i></div>`
            : meleeTarget && !chargePromptReady(game, p)
              ? `<small class="charge-prompt">${keyLabel(settings.bindings.melee)} · ${meleeTarget.kind === "bayonet" ? "BAYONET" : "RIFLE BUTT"}</small>`
              : chargePromptReady(game, p)
                ? `<small class="charge-prompt">${keyLabel(settings.bindings.melee)} · BAYONET CHARGE</small>`
                : sector
                  ? `<small>${game.scoring === "domination" ? "FLAG" : "SECTOR"} ${sector.id}${sector.name ? " · " + sector.name.toUpperCase() : ""} · ${offensiveFlagNote(game, sector) ?? (sector.contested ? "CONTESTED" : sector.owner === p.team ? "DEFENDING" : sector.owner ? "NEUTRALIZING" : "CAPTURING")}${!game.offensive && !sector.contested && sector.owner !== p.team && (sector.capturers ?? 0) > 1 ? ` · ${sector.capturers} SOLDIERS ×${captureSpeed(sector.capturers!)}` : ""}</small><div class="bar"><i class="${enemyAhead(sector.control, p.team) ? "redbar" : ""}" style="width:${Math.abs(sector.control) * 100}%"></i></div>`
                  : "";
  const flagPrompt = game.ctf && !p.mantle ? ctfPrompt(game, p) : "";
  if (flagPrompt) staged.capture = flagPrompt + (ledge ? `<small>${keyLabel(settings.bindings.mantle)} · MANTLE</small>` : "");
  const gun = mountedGun(game, p);
  const nearby = p.hp > 0 && !gun && !canDropFlame && game.emplacements.size ? nearbyGun(game, p) : undefined;
  const deployKey = keyLabel(settings.bindings.emplace),
    useKey = keyLabel(settings.bindings.interact);
  const placement = renderer.machineGunPreview;
  if (gun?.mortar) {
    const aim = mortarAim(game, gun),
      refused = mortarTargetBlocked(game, aim);
    const loading = refused
      ? "TOO CLOSE TO A DEPLOYMENT LINE"
      : gun.ammo === 0
        ? "NO BOMBS · RESUPPLY ON RESPAWN"
        : game.tick < gun.readyAt
          ? `SETTING UP · ${((gun.readyAt - game.tick) / 30).toFixed(1)}s`
          : game.tick < gun.nextShot
            ? `LOADING · ${((gun.nextShot - game.tick) / 30).toFixed(1)}s`
            : "READY · LMB DROP BOMB";
    const traverse = 50 + ((gun.yaw - gun.baseYaw) / emplacementRules.traverse) * 50;
    const key = (action: ControlAction) => keyLabel(settings.bindings[action]);
    staged.ammo =
      `<small>${gun.weaponId} · ${Math.ceil(gun.hp)} HP</small><strong>${gun.ammo}<em> / ${mortarRules.bombs} BOMBS</em></strong>` +
      `<small class="mortar-card">RANGE ${Math.round(gun.mortar.range)} m · FLIGHT ${(flightTicks(gun.mortar.range) / 30).toFixed(1)} s · SPREAD ±${mortarSpread(gun).toFixed(1)} m</small>` +
      `<small${refused ? ' class="mortar-refused"' : ""}>${loading}</small><div class="gun-traverse" aria-label="Mortar traverse"><i style="left:${traverse}%"></i></div>` +
      `<small>${key("forward")}/${key("backward")} · RANGE ${mortarRules.minRange}–${mortarRules.maxRange} m　 ${useKey} · STAND UP</small>`;
  } else if (gun?.field) {
    const field = gun.field,
      spec = fieldGunSpecs[field.model];
    const loaded = field.loaded ? field.loaded.toUpperCase() : "—";
    const state = gun.reloadAt
      ? `LOADING ${field.shell.toUpperCase()} · ${((gun.reloadAt - game.tick) / 30).toFixed(1)}s${field.assisted ? " · LOADER HELPING" : ""}`
      : `${loaded} LOADED · LMB FIRE`;
    const traverse = 50 + (angleDelta(gun.baseYaw, gun.yaw) / fieldGunRules.traverse) * 50;
    const other = field.shell === "ap" ? "HE" : "AP";
    staged.ammo =
      `<small>${spec.name} · ${Math.ceil(gun.hp)} HP</small><strong>${loaded}<em> ${field.shell === "ap" ? "ARMOUR-PIERCING" : "HIGH EXPLOSIVE"} NEXT</em></strong>` +
      `<small>${state}</small><div class="gun-traverse" aria-label="Gun traverse"><i style="left:${traverse}%"></i></div>` +
      `<small>${keyLabel(settings.bindings.reload)} · LOAD ${other}　 ${useKey} · STAND UP</small>`;
  } else if (gun) {
    const loading = gun.reloadAt
      ? `RELOADING · ${((gun.reloadAt - game.tick) / 30).toFixed(1)}s`
      : gun.barrel.overheated
        ? `BARREL OVERHEATED · COOLING ${ventSeconds(gun.barrel).toFixed(1)}s`
        : "90° TRAVERSE · HOLD FIRE";
    const traverse = 50 + ((gun.yaw - gun.baseYaw) / emplacementRules.traverse) * 50;
    staged.ammo = `<small>${gun.weaponId} · ${Math.ceil(gun.hp)} HP</small><strong>${gun.ammo}<em> / ${gun.reserve}</em></strong><small>${loading}</small>${heatGauge(gun.barrel)}<div class="gun-traverse" aria-label="Gun traverse"><i style="left:${traverse}%"></i></div><small>${useKey} · DISMOUNT</small>`;
  } else if (placement) {
    staged.capture = placement.valid
      ? `<small>LMB · SET UP ${emplacementWeapon(p, game.map.era).toUpperCase()}　 ${deployKey} · CANCEL</small>`
      : `<small>${placement.reason}　 ${deployKey} · CANCEL</small>`;
  } else if (nearby) {
    const setup = nearby.readyAt - game.tick;
    const pack = nearby.owner === p.id && kitOwns(p, nearby) ? `　 ${deployKey} · PACK UP` : "";
    const action =
      setup > 0
        ? `SETTING UP · ${(setup / 30).toFixed(1)}s`
        : nearby.operator !== undefined
          ? "IN USE"
          : nearby.field
            ? `${useKey} · LAY THE GUN${nearby.team !== p.team ? " · TURN IT ON THE ENEMY" : ""}`
            : `${useKey} · MOUNT${pack}`;
    staged.capture = `<small>${nearby.weaponId} · ${action}</small>`;
  } else if (p.hp > 0 && setsUpKit(p)) {
    const mortar = p.loadout === "mortar",
      packed = p.packedEmplacement;
    staged.ammo += `<small>${
      p.emplacementLost
        ? `${mortar ? "MORTAR" : "EMPLACEMENT"} LOST · RESUPPLY ON RESPAWN`
        : game.emplacements.has(p.id)
          ? `${deployKey} · PACK UP WHEN NEAR YOUR ${mortar ? "MORTAR" : "GUN"}`
          : `${deployKey} · ${mortar ? `SET UP MORTAR · ${packed?.ammo ?? mortarRules.bombs} BOMBS` : "PREVIEW EMPLACEMENT"}`
    }</small>`;
  }
  const loading = !gun && !nearby && p.hp > 0 ? loadingFor(game, p) : undefined;
  if (loading) staged.capture = `<small>${loading.weaponId} · LOADING · THE GUN FIRES FASTER WITH YOU HERE</small>`;
  const pickup = !gun && !nearby && !placement && p.hp > 0 && p.flameKit === undefined && nearestFlame(game, p);
  if (pickup)
    staged.capture = `<small>${keyLabel(settings.bindings.interact)} · EXCHANGE PRIMARY FOR FLAME KIT · ${(pickup.fuel / 30).toFixed(1)}s FUEL</small>`;
  // A weapon on the ground within reach: take it in place of the primary.
  const ground = !gun && !nearby && !placement && !pickup && !crewTank(game, p) ? nearestDrop(game, p) : undefined;
  if (ground) {
    const carried = p.inventory?.primary.id ?? p.weaponId ?? "";
    const rounds = ground.weapon.ammo + ground.weapon.reserve;
    staged.capture = `<small><b>${keyLabel(settings.bindings.interact)} · TAKE ${ground.weapon.id.toUpperCase()}</b> · ${rounds ? `${ground.weapon.ammo} + ${ground.weapon.reserve} ROUNDS` : "EMPTY"} · DROPS YOUR ${carried.toUpperCase()}</small>`;
  }
  if (!gun && p.weapon === "machineGun" && p.hp > 0) {
    staged.ammo = staged.ammo.replace(
      "<small>AUTO · HOLD TO FIRE / BRACE FOR ACCURACY</small>",
      `<small>${p.barrel.overheated ? `BARREL OVERHEATED · COOLING ${ventSeconds(p.barrel).toFixed(1)}s` : "AUTO · HOLD TO FIRE / BRACE FOR ACCURACY"}</small>${heatGauge(p.barrel)}`,
    );
  }
  const crewed = p.hp > 0 ? crewTank(game, p) : undefined;
  if (crewed) {
    const key = (action: ControlAction) => keyLabel(settings.bindings[action]);
    staged.ammo =
      tankPanel(game, p, { interact: useKey, forward: key("forward"), backward: key("backward"), left: key("left"), right: key("right") }) +
      (gasMap(game.map) ? `<small>${gasStatus(game, p, keyLabel(settings.bindings.mask))}</small>` : "");
    staged.capture = "";
  } else if (!gun && !nearby && !placement && !pickup && !ground && !canDropFlame && p.hp > 0 && game.tanks.list.length) {
    const prompt = tankPrompt(game, p, useKey);
    if (prompt) staged.capture = prompt;
  }
  // The patrol car (src/sidecar.ts): a seat in reach, or the ride.
  const ride = p.hp > 0 ? rideOf(game, p) : undefined;
  if (ride) {
    const { bike, seat } = ride,
      key = (action: ControlAction) => keyLabel(settings.bindings[action]);
    const kmh = Math.round(Math.abs(bike.speed) * 3.6);
    const head = `<small>PATROL CAR · ${seatLabel[seat]} · ${Math.ceil((bike.hp / sidecarRules.hp) * 100)}%</small>`;
    if (seat === "driver")
      staged.ammo = `${head}<strong>${kmh}<em> km/h</em></strong><small>${key("forward")} · DRIVE WHERE YOU LOOK　 ${key("backward")} · BRAKE / REVERSE　 ${useKey} · GET OFF</small>`;
    else if (seat === "gunner")
      staged.ammo = `${head}<strong>${bike.gun.ammo}<em> / ${bike.gun.reserve}</em></strong><small>${bike.gun.reloadAt ? "RELOADING" : "HOLD FIRE · TURNS ALL ROUND"}　 ${useKey} · GET OFF</small>`;
    else staged.ammo += `${head}<small>${useKey} · GET OFF</small>`;
    staged.capture = "";
  } else if (p.hp > 0 && !gun && !nearby && !ground && game.sidecars.list.length) {
    const near = nearbySidecar(game, p);
    if (near) staged.capture = `<small><b>${useKey} · RIDE ${seatLabel[near.seat]}</b> · PATROL CAR ${sidecarLabel(near.bike)}</small>`;
  }
  // Wounded: down and bleeding, tending a comrade, or dressing your own.
  const care = careHud(game, p, useKey);
  if (care) staged.capture = care;
  staged.health += dressingHint(p, useKey);
  root.classList.toggle("downed", !!p.downed);
  root.classList.toggle(
    "ammo-hidden",
    frontLine &&
      !frontLineAmmoShown({
        crewing: !!crewed || !!gun,
        reloading: !!p.reloadAt,
        overheated: p.weapon === "machineGun" && p.barrel.overheated,
        now,
        peekUntil: ammoPeekUntil,
      }),
  );
  const artilleryReady = p.hp > 0 && !p.downed && artilleryReadiness(game, p).ready;
  updateControlHints(
    crewed
      ? { kind: "tank", artillery: artilleryReady }
      : gun
        ? { kind: gun.mortar ? "mortar" : gun.field ? "fieldGun" : "gun" }
        : {
            kind: "foot",
            scoped: scoped(p),
            flame: p.weapon === "flamethrower",
            gas: gasLine.danger,
            antiTank: p.loadout === "antiTank" && p.equippedSlot !== "sidearm",
            emplacement: placement
              ? "preview"
              : !setsUpKit(p) || p.emplacementLost
                ? undefined
                : game.emplacements.has(p.id)
                  ? "placed"
                  : "carry",
            mortar: p.loadout === "mortar",
            pickup: ground ? ground.weapon.id : undefined,
            artillery: artilleryReady,
          },
  );
  if (!gun && !crewed && p.weapon === "flamethrower")
    staged.ammo = `<small>WEX-INSPIRED FLAME KIT · ${flameRules.range}m</small><strong>${(p.ammo / 30).toFixed(1)}<em>s FUEL</em></strong><small>${p.ammo > 0 ? "HOLD FIRE" : "OUT OF FUEL"} · ${keyLabel(settings.bindings.sidearm)} PISTOL</small>`;
  el("suppression").style.opacity = p.hp > 0 ? String(Math.max(p.suppression * 0.22, (crewed?.splash ?? 0) * 0.55)) : "0";
  const plate = tankHit && game.tick < tankHit.until ? tankHit : undefined;
  el("hit").style.opacity = now < hitUntil || (plate && plate.kind !== "ricochet") ? "1" : "0";
  el("hit").classList.toggle("armour", !!plate && plate.kind !== "ricochet" && now >= hitUntil);
  const plateLabel = el("tank-hit");
  plateLabel.textContent = plate?.text ?? "";
  plateLabel.className = plate ? plate.kind : "";
  el("damage").style.opacity = now < damageUntil ? ".65" : "0";
  const scoreboard = el("scoreboard");
  const showScoreboard = held("scoreboard");
  scoreboard.classList.toggle("hidden", !showScoreboard);
  if (showScoreboard) {
    const standings = table();
    if (standings !== displayedScoreboard) {
      const scroll = scoreboard.querySelector(".rosters")?.scrollTop ?? 0;
      scoreboard.innerHTML = `<section class="panel"><div class="eyebrow">LIVE OPERATION</div><h2>Scoreboard</h2>${standings}</section>`;
      scoreboard.querySelector(".rosters")!.scrollTop = scroll;
      displayedScoreboard = standings;
    }
  }
  el("labels").classList.toggle("aiming", aim);
  staged.labels = game.ctf
    ? ctfLabels(game, (v) => renderer.project(v), p)
    : game.scoring === "eliminations" || (training && (!training.combat || (!training.free && training.nextGoal === "capture")))
      ? ""
      : game.sectors
          .map((s) => {
            const v = renderer.project({
              x: s.x,
              y: (s.y ?? groundHeight(s.x, s.z, game.map)) + 4,
              z: s.z,
            });
            return v.z > 0 && (!frontLine || frontLineFlagShown(dist(p, s)))
              ? `<div class="objective ${s.contested ? "contested" : s.owner ? hue(game, s.owner) : ""} ${flagStatus(game, s)}" aria-label="${s.id}${s.name ? " · " + s.name : ""}${s.contested ? " · Contested" : ""}${flagStatus(game, s) === "open" ? "" : " · Locked"}" style="left:${v.x}px;top:${v.y}px">${s.id}${flagStatus(game, s) === "open" ? "" : padlock}${s.contested ? " · !" : ""}<small>${Math.round(dist(p, s))}m</small></div>`
              : "";
          })
          .join("");
  for (const key of Object.keys(staged) as (keyof typeof hudTargets)[]) {
    const markup = staged[key]!;
    if (displayedHud[key] !== markup) hudTargets[key]().innerHTML = displayedHud[key] = markup;
  }
}
function command(): Command {
  const c = idle();
  const x = Number(held("right")) - Number(held("left")),
    z = Number(held("forward")) - Number(held("backward"));
  // toward: a patrol car goes where the camera looks (src/sidecar.ts driveToward).
  c.drive = { throttle: z, turn: x, toward: yaw };
  c.x = x * Math.cos(yaw) + z * Math.sin(yaw);
  c.z = x * Math.sin(yaw) - z * Math.cos(yaw);
  c.yaw = yaw;
  c.pitch = pitch;
  c.crouch = crouchInput.active || crouchInput.prone;
  c.prone = crouchInput.prone;
  c.sprint = settings.toggleSprint ? sprintInput.active : held("sprint");
  c.fire =
    !placingGun &&
    (fire ||
      (triggerDown &&
        (game.localPlayer.mountedGun !== undefined ||
          game.localPlayer.tank !== undefined ||
          rideOf(game, game.localPlayer)?.seat === "gunner" ||
          game.localPlayer.weapon === "machineGun" ||
          game.localPlayer.weapon === "flamethrower"))) &&
    !tacticalMap.open;
  c.interact = !tacticalMap.open && (pendingInteract || held("interact"));
  pendingInteract = false;
  c.deployGun = kitCommand === "deploy";
  c.packGun = kitCommand === "pack";
  kitCommand = undefined;
  c.equip = pendingEquip;
  pendingEquip = undefined;
  if (coopMode && coopKitSends > 0) {
    c.loadout = chosenLoadout;
    coopKitSends--;
  }
  fire = false;
  c.artillery = pendingArtillery;
  c.flare = pendingFlare;
  c.gasStrike = pendingGas;
  c.gasMask = pendingMask;
  pendingArtillery = pendingFlare = pendingGas = undefined;
  pendingMask = false;
  c.aim = aim && !tacticalMap.open;
  c.firstPerson = preferredFirstPerson;
  c.reload = reload;
  // At a field gun, R calls for the other round.
  const fieldGun = reload ? mountedGun(game, game.localPlayer) : undefined;
  if (fieldGun?.field) c.shell = fieldGun.field.shell === "ap" ? "he" : "ap";
  c.mantle = mantle;
  c.grenade = grenade;
  c.smoke = smoke;
  c.melee = melee;
  c.whistle = whistle && !tacticalMap.open;
  melee = whistle = false;
  reload = false;
  mantle = false;
  grenade = false;
  smoke = false;
  return c;
}
// The deploy choice shown while down: the main spawn and every open forward point.
// The death card names the kit the next life brings and where to change it.
function nextKitLine(p: Soldier) {
  if (training || outOfReinforcements(game, p)) return "";
  const next = coopMode ? chosenLoadout : (p.pendingLoadout ?? chosenLoadout);
  return `<small class="deploy-heading next-kit">NEXT LIFE: ${kitName(next).toUpperCase()} · PRESS <kbd>ESC</kbd> TO CHANGE KIT</small>`;
}
function deploymentChoice(p: Soldier) {
  if (!map.deployments || map.offensive) return "";
  const points = deploymentPoints(game, p.team);
  if (p.deployAt && !points.some((q) => q.sector === p.deployAt)) p.deployAt = undefined;
  if (!points.length) return `<small class="deploy-heading">DEPLOYING AT THE REAR LINES · HOLD A HOME FLAG TO DEPLOY FORWARD</small>`;
  const option = (key: number, label: string, chosen: boolean) =>
    `<span class="deploy-option${chosen ? " chosen" : ""}"><kbd>${key}</kbd>${label}</span>`;
  return `<small class="deploy-heading">CHOOSE WHERE TO DEPLOY · PRESS <kbd>1</kbd>–<kbd>${points.length + 1}</kbd></small><p class="deploy-choice">${[option(1, "Rear lines", !p.deployAt), ...points.map((q, i) => option(i + 2, `${q.sector} ${q.name}`, p.deployAt === q.sector))].join("")}</p>`;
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
  if (e.code === "F9" && coopClient && !e.repeat) {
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
  if (game.localPlayer.hp <= 0 && map.deployments && /^Digit[1-5]$/.test(e.code)) {
    if (!e.repeat) {
      const p = game.localPlayer,
        n = Number(e.code.slice(5)) - 1;
      p.deployAt = n === 0 ? undefined : (deploymentPoints(game, p.team)[n - 1]?.sector ?? p.deployAt);
    }
    return;
  }
  if (mouseCaptureNeeded && !e.repeat && Object.values(settings.bindings).includes(e.code)) captureMouse();
  keys.add(e.code);
  if (isKey("sprint", e.code)) sprintInput.press(e.repeat, settings.toggleSprint);
  if (isKey("crouch", e.code) && game.localPlayer.hp > 0) crouchInput.press(e.repeat);
  if (isKey("prone", e.code) && game.localPlayer.hp > 0) crouchInput.pressProne(e.repeat);
  if (isKey("tactical", e.code) && !e.repeat && game.localPlayer.mountedGun === undefined) {
    fire = aim = grenade = smoke = mantle = melee = placingGun = false;
    tacticalMap.toggle();
  }
  if (tacticalMap.open && e.code === mapCallKey && !e.repeat) tacticalMap.toggleMode();
  // The mask works with the map open too: gas does not wait.
  if (isKey("mask", e.code) && !e.repeat && game.localPlayer.hp > 0) pendingMask = true;
  if (tacticalMap.open && !isKey("reload", e.code)) return;
  const player = game.localPlayer;
  if (isKey("interact", e.code) && !e.repeat) pendingInteract = true;
  if (
    isKey("emplace", e.code) &&
    !e.repeat &&
    player.hp > 0 &&
    setsUpKit(player) &&
    player.mountedGun === undefined &&
    !player.emplacementLost
  ) {
    if (game.emplacements.has(player.id)) kitCommand = "pack";
    else placingGun = !placingGun;
  }
  if (isKey("view", e.code) && !e.repeat) {
    preferredFirstPerson = !preferredFirstPerson;
    settings.firstPerson = preferredFirstPerson;
    try {
      saveControls(settings, localStorage);
    } catch {
      /* Session preference remains. */
    }
  }
  if (isKey("primary", e.code) && !e.repeat) pendingEquip = "primary";
  if (isKey("sidearm", e.code) && !e.repeat) pendingEquip = "sidearm";
  if (isKey("reload", e.code)) {
    reload = true;
    ammoPeekUntil = performance.now() + frontLineRules.ammoPeekMs;
  }
  // From the belly, Space gets up rather than hopping.
  if (isKey("mantle", e.code) && !e.repeat) {
    if (crouchInput.prone) crouchInput.rise();
    else mantle = true;
  }
  if (isKey("grenade", e.code) && !e.repeat) grenade = true;
  if (isKey("smoke", e.code) && !e.repeat) smoke = true;
  if (isKey("melee", e.code) && !e.repeat) melee = true;
  if (isKey("whistle", e.code) && !e.repeat) whistle = true;
  if (coopMode && isKey("salute", e.code) && !e.repeat) pendingSalute = true;
  if (coopMode && isKey("rally", e.code) && !e.repeat) pendingRally = true;
});
window.addEventListener("keyup", (e) => {
  keys.delete(e.code);
  if (e.code === "Escape") escapePause.release();
});
window.addEventListener("mousemove", (e) => {
  if (paused) return;
  if (tacticalMap.open) {
    tacticalMap.move(e, document.pointerLockElement === renderer.canvas);
    return;
  }
  const sensitivity = aim ? (scoped(game.localPlayer) ? 0.0005 : 0.0013) : 0.002;
  yaw += e.movementX * sensitivity;
  pitch = Math.max(-1.1, Math.min(1.1, pitch - e.movementY * sensitivity));
});
window.addEventListener("mousedown", (e) => {
  if (paused) return;
  if (mouseCaptureNeeded && !tacticalMap.open && e.target === renderer.canvas) {
    captureMouse();
    return;
  }
  if (started && intro && e.target === renderer.canvas && skipIntro()) return;
  if (tacticalMap.open) {
    fire = aim = false;
    if (e.button === 2) tacticalMap.close();
    if (e.button === 0) {
      triggerDown = true;
      if (document.pointerLockElement === renderer.canvas) tacticalMap.select();
    }
    return;
  }
  // Out of reinforcements, the trigger cycles which teammate you watch.
  if (outOfReinforcements(game, game.localPlayer)) {
    if (e.button === 0) spectateNext = true;
    return;
  }
  if (placingGun) {
    if (e.button === 0 && placementFor(game, game.localPlayer, yaw).valid) {
      kitCommand = "deploy";
      placingGun = false;
      fire = triggerDown = false;
    }
    if (e.button === 2) placingGun = false;
    return;
  }
  if (e.button === 0) {
    if (!triggerDown) fire = true;
    triggerDown = true;
  }
  if (e.button === 2) aim = true;
});
window.addEventListener("mouseup", (e) => {
  if (e.button === 0) triggerDown = false;
  if (e.button === 2) aim = false;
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
function stepSimulation() {
  const input = autoplay && !reviewManual && game.localPlayer.hp > 0 ? botCommand(game, game.localPlayer) : command();
  input.firstPerson = preferredFirstPerson;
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
  input.redeploy = pendingRedeploy;
  pendingRedeploy = false;
  if (coopMode) {
    const fired = coopClient?.input(input, { salute: pendingSalute, rally: pendingRally }, game.localPlayer);
    // V pressed: the thrust is heard now, not a round trip later.
    const lunged = coopClient?.melee.take();
    if (lunged && audio) {
      if (lunged.kind === "charge") playChargeYell(audio, null, 1, 0.045);
      else playThrust(audio, null, lunged.kind === "butt");
    }
    pendingSalute = pendingRally = false;
    // The shot is seen and heard at the trigger; the server's round follows.
    if (fired && coopClient) {
      const drawn = { ...(coopClient.drawn ?? game.localPlayer), yaw, pitch, ...coopClient.fire.recoil };
      handle(predictedFire(drawn, eyeHeightOf(drawn), -++coopPredictedShots, game.tick));
    }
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
  // A start beep when the clock first runs, a click for each station split.
  if (training?.trial?.started && !clockWasRunning) sound(880, 0.12, 0.05);
  if (training?.splitAt !== undefined && training.nextStation !== null) sound(1175, 0.07, 0.04);
  battlePerformance.end("simulation", simStart);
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
  if (player.hp <= 0) placingGun = false;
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
    start({ x: player.x, z: player.z, yaw, pitch });
  }
}
function advanceReview(ticks: number) {
  if (!renderReview || !started || paused || !Number.isInteger(ticks) || ticks < 0 || ticks > 900) throw Error("Invalid review advance");
  for (let i = 0; i < ticks && !paused && game.phase === "playing"; i++) {
    stepSimulation();
    renderer.deathView = combatFeedback.camera(game, game.tick, weaponAim(game.localPlayer));
    renderer.draw(game, 1, 1 / 30, params.has("overview"));
  }
  accumulator = 0;
  hud(performance.now());
  updateTrainingMarker();
  return { tick: game.tick, frames: reviewFrames };
}
function combatReview(stage: string) {
  if (!renderReview || map.id !== "industrial" || !["hit", "dying", "death", "respawn", "assist", "kill"].includes(stage))
    throw Error("Unknown combat review");
  reviewManual = true;
  keys.clear();
  triggerDown = fire = aim = reload = mantle = grenade = smoke = melee = false;
  pendingEquip = pendingArtillery = undefined;
  pendingRedeploy = false;
  preferredFirstPerson = true;
  chosenLoadout = "rifleman";
  start();
  game.commandOverride = () => idle();
  const player = game.localPlayer,
    ally = game.players[1],
    enemy = game.players[game.teamSize];
  for (const [p, x, z] of [
    [player, 0, 6],
    [ally, -6, 6],
    [enemy, 0, -6],
  ] as const) {
    game.selectLoadout(p, "rifleman");
    Object.assign(p, { x, y: 0, z, vx: 0, vz: 0, protectedUntil: 0, command: { ...idle(), firstPerson: p.id === game.localPlayerId } });
  }
  if (stage === "death" || stage === "dying") {
    game.selectLoadout(player, "marksman");
    aim = true;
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
const coopCatchUpInputs = 6;

function updateTrainingMarker() {
  if (!training) return;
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

// An error thrown anywhere in a frame must not end the loop: the picture kept
// drawing (the engine has its own loop) while the battle stood still for good.
// The next frame is asked for first; the error is still reported.
let frameErrors = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  try {
    runFrame(now);
  } catch (error) {
    if (frameErrors++ < 5) console.error("Frame failed", error);
    last = Math.max(last, now);
  }
}
function runFrame(now: number) {
  battlePerformance.frame(now, game?.tick ?? 0, !started || paused);
  rawFrameMs = now - last;
  renderer?.resolutionFrame(
    rawFrameMs,
    (started ? !paused : !!showcase?.running) && !renderReview && !(qualityChoice === "auto" && !autoQualityStored),
  );
  if (started && !paused && !renderReview && qualityChoice === "auto" && !autoQualityStored) {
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
    if (!paused && !renderReview) {
      const p = game.localPlayer,
        view = weaponAim(p);
      audio?.listener(
        { x: p.x, y: p.y + eyeHeightOf(p), z: p.z },
        combatFeedback.camera(game, game.tick, view)?.yaw ?? view.yaw,
        combatFeedback.camera(game, game.tick, view)?.pitch ?? view.pitch,
      );
      audio?.muffle(Math.max(battlefield.state(game.tick).muffle, renderer.deathFrame?.muffle ?? 0));
      if (game.tick % 6 === 0) audio?.surroundings(enclosure(game.map, p));
      if (game.map.fort) audio?.fortRoom(fortAcoustics(game.map.fort, p));
      if (game.rain && game.tick % 15 === 0) audio?.rain(true, rainIntensity(game.tick / 30));
      if (audio && game.tick % 2 === 0) {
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
      if (game.tick % 3 === 0 && renderer.skyLifeOn) {
        const drone = aircraftDrone(aircraftAt(game.map, game.tick / 30, skyPlanes), { x: p.x, y: p.y + eyeHeightOf(p), z: p.z });
        audio?.aircraft(drone.level, drone.pitch);
      }
      gasAudio.volume(audioVolume);
      gasAudio.update(game.localPlayer.hp > 0 && masked(game.localPlayer, game.tick), gasScreen.breath, gasScreen.kind);
      accumulator += dt;
      let steps = 0;
      // All of this frame's ticks share one navigation rebuild budget.
      if (!coopMode) game.navigationDeadline = performance.now() + navigationFrameMs;
      const catchUp = coopMode ? coopCatchUpInputs : maxCatchUpTicks;
      while (accumulator >= 1 / 30 && steps++ < catchUp) {
        accumulator -= 1 / 30;
        stepSimulation();
        if (paused) break;
      }
      if (!coopMode) game.navigationDeadline = Infinity;
      // After a long frame, catch up over the next frames instead of
      // running a burst of ticks that makes the next frame long too. A
      // machine that can't keep up runs slower rather than spiralling.
      accumulator = Math.min(accumulator, catchUp / 30);
    }
    renderer.artilleryPreview = null;
    renderer.machineGunPreview = placingGun && !paused && !tacticalMap.open ? placementFor(game, game.localPlayer, yaw) : undefined;
    // Ticks still owed are drawn at the latest state rather than extrapolated.
    const alpha = coopClient?.alpha(now) ?? Math.min(1, accumulator * 30);
    // Co-op draws between snapshots two ticks apart; every clock runs across that gap.
    renderer.tickSpan = coopClient?.span ?? 1;
    renderer.soldierLead = coopClient?.lead ?? 0;
    const drawTick = renderer.drawTick(game, alpha);
    renderer.cameraReaction = battlefield.state(drawTick, cameraReactions && !paused);
    const drawStart = battlePerformance.begin();
    renderer.deathView = combatFeedback.camera(game, drawTick, weaponAim(game.localPlayer));
    introCamera(drawTick);
    renderer.draw(
      game,
      alpha,
      // A filmed set piece moves only when the review advances it, so its
      // frames don't depend on how long the software GPU took over the last.
      paused || (renderer.filmCamera && !intro) ? 0 : dt,
      !coopMode && params.has("overview"),
      !paused ? coopClient?.predict(game, yaw, pitch, preferredFirstPerson, accumulator * 30, now) : undefined,
      coopMode ? coopSalutes : undefined,
      coopMode ? coopRallies : undefined,
    );
    // At a field gun the look is where the handwheels have got the gun to.
    const laidGun = coopClient ? mountedGun(game, game.localPlayer) : undefined;
    if (laidGun?.field) ({ yaw, pitch } = laidGun);
    updateTrainingMarker();
    updateDeathScreen(now);
    introOverlay(drawTick);
    // The minimap turns with the view every frame, not at the HUD's 20 Hz.
    // The mouse's own yaw, so it never waits for a tick; a bot-driven review follows the soldier.
    if (!battleSidebar.hidden && game.localPlayer.hp > 0) minimap.turn(autoplay && !reviewManual ? game.localPlayer.yaw : yaw);
    if (coopHud) {
      const player = game.localPlayer;
      // In a split squad the friends on the other side are enemies: no markers.
      const others = mates(player.id, coopHumans, coopConnected, coopPings).filter((m) => game.players[m.seat]?.team === player.team);
      const playing = !paused && !held("scoreboard") && !tacticalMap.open && player.hp > 0;
      const hearSignal = !paused && game.phase === "playing" && coopConnected[player.id];
      coopRallyVoices.step(
        drawTick,
        coopRallyTicks,
        hearSignal ? (seat) => battlefield.coopVoice(game, seat, "on-me", coopRallies[seat]?.at) : undefined,
      );
      coopSaluteVoices.step(drawTick, coopSalutes, hearSignal ? (seat) => battlefield.coopVoice(game, seat, "hold-line") : undefined);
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
        coopSalutes,
        showMarkers,
      );
      // The newest regroup call among the other players.
      const rally = others
        .map((m) => coopRallies[m.seat])
        .reduce<RallyPoint | null>((a, r) => (r && (!a || r.tick > a.tick) ? r : a), null);
      coopHud.drawRally(renderer, player, showMarkers && hearSignal ? rally : null, drawTick);
      coopHud.salutes(game.tick, player.id, coopSalutes, playing && coopConnected[player.id], others);
      coopHud.connection(coopClient && game.phase === "playing" ? coopClient.connection(now) : undefined, others);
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
  } else showcase?.frame(dt);
}
try {
  // Explicit diagnostic mode: advance the real simulation and presentation
  // without waiting for a software GPU to display every intermediate frame.
  // Normal play never installs this bridge or changes its frame loop.
  const reviewScripts = new Map<number, (tick: number, soldier: Soldier) => Partial<Command>>();
  if (renderReview)
    Object.assign(window, {
      sectorRenderReview: {
        playArea: () => map.playArea ?? { width: map.width, depth: map.depth },
        state: () => ({
          frames: reviewFrames,
          tick: started ? game.tick : 0,
          paused,
          ...(started
            ? {
                teamSize: game.teamSize,
                player: {
                  x: game.localPlayer.x,
                  z: game.localPlayer.z,
                  crouched: game.localPlayer.crouched,
                  firstPerson: preferredFirstPerson,
                  ammo: game.localPlayer.ammo,
                  hp: game.localPlayer.hp,
                  assists: game.localPlayer.assists,
                },
                combat: {
                  marker: combatFeedback.marker(game),
                  view: renderer.deathView,
                  report: game.localPlayer.lastDeath,
                  fov: renderer.camera.camera!.fov,
                },
              }
            : {}),
          ...(training && started
            ? {
                training: {
                  id: training.id,
                  loadout: game.localPlayer.loadout,
                  faction: game.localPlayer.faction,
                  free: training.free,
                  collapses: renderer.soldierStats.collapses,
                },
              }
            : {}),
        }),
        emplacement: () => ({
          count: game.emplacements.size,
          preview: renderer.machineGunPreview?.valid,
          gun: game.emplacements.get(0),
          mounted: game.localPlayer.mountedGun !== undefined,
          goals: training ? [...training.progress[training.lesson]] : [],
        }),
        manual: () => {
          reviewManual = true;
        },
        // The live local soldier, to stage a pose (a reload, a weapon) for a capture.
        local: () => game.localPlayer,
        // Seat the player (and teammates in the other seats) on their side's
        // motorcycle (src/sidecar.ts); returns the machine. seat null leaves the
        // player off it, to film bots riding.
        ride: (seat: SeatName | null = "driver", others: SeatName[] = []) => {
          const p = game.localPlayer,
            b = game.sidecars.list.find((o) => o.team === p.team && o.state === "ready");
          if (!b) return undefined;
          if (seat) boardSidecar(game, b, p, seat);
          for (const s of others) {
            const q = game.players.find((o) => o.team === p.team && o.hp > 0 && o !== p && o.sidecar === undefined);
            if (q) boardSidecar(game, b, q, s);
          }
          return b;
        },
        // Autoplay has no human soldier: count the local one as human, for
        // player-only behaviour such as the bayonet lunge (src/melee.ts).
        human: () => {
          const h = game.humanPlayerIds as number[];
          if (!h.includes(game.localPlayerId)) h.push(game.localPlayerId);
          return h;
        },
        // Kill a soldier by a shot from a point (default: the player), to watch
        // its weapon fall (src/weapon-drops.ts). Returns the live drop list.
        kill: (id: number, from?: { x: number; y: number; z: number }, kind: "bullet" | "grenade" = "bullet") => {
          const p = game.localPlayer,
            q = game.players[id];
          (
            game as unknown as {
              damage: (
                v: Soldier,
                n: number,
                s: number,
                t: Soldier["team"],
                d: { kind: string; weapon: string; from: { x: number; y: number; z: number } },
              ) => void;
            }
          ).damage(q, 1000, p.id, p.team, { kind, weapon: "review", from: from ?? { x: p.x, y: p.y + 1.6, z: p.z } });
          return game.weaponDrops.list;
        },
        drops: () => game.weaponDrops.list,
        // Stand a row of one side's soldiers in front of the player, facing it, to
        // look at their uniforms (?factions= picks the armies). Slot `loadouts`
        // cycles through the kits; nobody moves or fires.
        lineup: (team: "blue" | "red" = "red", count = 5, distance = 4, loadouts: Loadout[] = ["rifleman", "marksman", "emplacement"]) => {
          reviewManual = true;
          keys.clear();
          triggerDown = fire = aim = false;
          preferredFirstPerson = true;
          game.commandOverride = (_, q) => ({ ...idle(), yaw: q.yaw });
          const p = game.localPlayer,
            heading = p.yaw;
          const row = game.players.filter((q) => q.team === team && q.id !== 0).slice(0, Math.max(1, Math.min(12, count)));
          row.forEach((q, i) => {
            equipLoadout(q, loadouts[i % loadouts.length], kitFor(map));
            const side = (i - (row.length - 1) / 2) * 1.1,
              x = p.x + Math.sin(heading) * distance + Math.cos(heading) * side,
              z = p.z - Math.cos(heading) * distance + Math.sin(heading) * side;
            Object.assign(q, {
              x,
              z,
              y: groundHeight(x, z, game.map),
              vx: 0,
              vz: 0,
              hp: 100,
              yaw: heading + Math.PI - (i - (row.length - 1) / 2) * 0.25,
              pitch: 0,
              protectedUntil: Infinity,
              crouched: false,
              command: idle(),
            });
          });
          Object.assign(p, { protectedUntil: Infinity });
          yaw = p.yaw;
          pitch = p.pitch = -0.06;
          renderer.remember(game);
          advanceReview(12);
          return row.map((q) => ({ id: q.id, faction: q.faction, loadout: q.loadout, weapon: q.weaponId }));
        },
        // The wounded (src/downed.ts), in front of the player: one down with the
        // pistol, one kneeling to bandage another, and one dragging a fourth
        // away to the player's right.
        wounded: (distance = 4.5, turn = 0, self = false) => {
          reviewManual = true;
          keys.clear();
          triggerDown = fire = aim = false;
          preferredFirstPerson = true;
          const p = game.localPlayer,
            h = p.yaw,
            t = game.tick;
          const row = game.players.filter((q) => q.team === "blue" && q.id !== 0).slice(0, 5);
          if (row.length < 5) throw Error("Needs five soldiers on the blue side");
          const at = (side: number, ahead: number) => ({
            x: p.x + Math.sin(h) * ahead + Math.cos(h) * side,
            z: p.z - Math.cos(h) * ahead + Math.sin(h) * side,
          });
          const put = (q: Soldier, side: number, ahead: number, heading: number) => {
            const a = at(side, ahead);
            Object.assign(q, {
              ...a,
              y: groundHeight(a.x, a.z, game.map),
              vx: 0,
              vz: 0,
              hp: 100,
              yaw: heading,
              pitch: 0,
              protectedUntil: Infinity,
              crouched: false,
              command: idle(),
              downed: null,
              tending: null,
              downedThisLife: false,
              rescueOf: undefined,
            });
          };
          const down = (q: Soldier) => {
            q.hp = 20;
            q.downed = {
              since: t - 40,
              bleedUntil: t + 1e6,
              wound: { kind: "bullet", weapon: "Rifle", source: -1, tick: t, damage: 85 },
              team: null,
              giveUp: 0,
            };
            if (q.inventory && q.equippedSlot !== "sidearm") switchWeapon(q, "sidearm", t);
          };
          const face = (q: Soldier, r: Soldier) => Math.atan2(r.x - q.x, -(r.z - q.z));
          const [a, b, c, d, e] = row;
          put(a, -2.4, distance, h + Math.PI - 0.6 + turn);
          down(a);
          a.lastShotAt = t;
          a.command = { ...idle(), aim: true };
          put(c, 0, distance + 0.3, h + Math.PI / 2 + turn);
          down(c);
          put(b, 0.05, distance - 0.75, 0);
          b.yaw = face(b, c);
          b.tending = { target: c.id, since: t - 20, progress: 50, dragging: false };
          c.downed!.rescuer = b.id;
          put(e, 2.0, distance + 0.5, 0);
          down(e);
          put(d, 2.9, distance + 0.9, 0);
          d.yaw = face(d, e);
          d.tending = { target: e.id, since: t - 20, progress: 0, dragging: true };
          e.downed!.rescuer = d.id;
          e.yaw = face(d, e) + Math.PI;
          const away = { x: Math.cos(h), z: Math.sin(h) };
          game.commandOverride = (_, q) =>
            q === a
              ? { ...idle(), yaw: q.yaw, aim: true }
              : q === b
                ? { ...idle(), yaw: q.yaw, interact: true }
                : q === d
                  ? { ...idle(), yaw: face(d, e), interact: true, x: away.x, z: away.z }
                  : { ...idle(), yaw: q.yaw };
          Object.assign(p, { protectedUntil: Infinity });
          yaw = p.yaw;
          pitch = p.pitch = -0.12;
          if (self) {
            down(p);
            p.downed!.bleedUntil = t + 19 * 30;
          }
          renderer.remember(game);
          advanceReview(30);
          return row.map((q) => ({
            id: q.id,
            weapon: q.weapon,
            downed: !!q.downed,
            tending: q.tending?.dragging ? "drag" : q.tending ? "bandage" : "",
          }));
        },
        // A stretcher party crossing in front of the player, left to right
        // (src/stretcher.ts); `waiting` leaves the casualty on the ground with the
        // stretcher beside them and the bearers arriving.
        stretcher: (distance = 5, waiting = false) => {
          reviewManual = true;
          keys.clear();
          triggerDown = fire = aim = false;
          preferredFirstPerson = true;
          const p = game.localPlayer,
            h = p.yaw,
            t = game.tick;
          const [q, front, back] = game.players.filter((o) => o.team === "blue" && o.id !== 0).slice(5, 8);
          if (!back) throw Error("Needs eight soldiers on the blue side");
          const across = { x: Math.cos(h), z: Math.sin(h) },
            ahead = { x: Math.sin(h) * distance, z: -Math.cos(h) * distance };
          const put = (o: Soldier, along: number) => {
            const x = p.x + ahead.x + across.x * along,
              z = p.z + ahead.z + across.z * along;
            Object.assign(o, {
              x,
              z,
              y: groundHeight(x, z, game.map),
              vx: 0,
              vz: 0,
              hp: 100,
              pitch: 0,
              yaw: Math.atan2(across.x, -across.z),
              protectedUntil: Infinity,
              command: idle(),
              downed: null,
              tending: null,
              rescueOf: undefined,
              carrying: false,
            });
          };
          put(front, waiting ? -0.6 : 1.05);
          put(back, waiting ? -2.6 : -1.05);
          put(q, 0);
          q.hp = 20;
          q.downed = {
            since: t - 60,
            bleedUntil: t + 1e6,
            wound: { kind: "bullet", weapon: "Rifle", source: -1, tick: t, damage: 85 },
            team: null,
            giveUp: 0,
            rescuer: front.id,
          };
          if (q.inventory && q.equippedSlot !== "sidearm") switchWeapon(q, "sidearm", t);
          game.stretchers.parties = [
            {
              id: ++game.stretchers.sequence,
              team: "blue",
              casualty: q.id,
              front: front.id,
              back: back.id,
              aidPost: { x: p.x + ahead.x + across.x * 60, z: p.z + ahead.z + across.z * 60 },
              route: [],
              routeAt: Infinity,
              ...(waiting ? {} : { liftedAt: t - 60 }),
            },
          ];
          game.stretchers.parties[0].route = [game.stretchers.parties[0].aidPost];
          game.commandOverride = (_, o) => (o === front || o === back ? (undefined as unknown as Command) : { ...idle(), yaw: o.yaw });
          Object.assign(p, { protectedUntil: Infinity });
          yaw = p.yaw;
          pitch = p.pitch = -0.12;
          renderer.remember(game);
          advanceReview(waiting ? 4 : 20);
          return { casualty: q.id, front: front.id, back: back.id };
        },
        // Stand the player still at a point, looking along yaw/pitch (radians),
        // for close views of the ground (scatter, decals, puddles).
        stand: (x: number, z: number, heading: number, tilt = -0.25) => {
          reviewManual = true;
          keys.clear();
          triggerDown = fire = aim = false;
          preferredFirstPerson = true;
          game.commandOverride = () => ({ ...idle(), firstPerson: true, yaw: heading, pitch: tilt });
          const p = game.localPlayer;
          Object.assign(p, { x, z, y: groundHeight(x, z, game.map), vx: 0, vz: 0, yaw: heading, pitch: tilt, protectedUntil: Infinity });
          yaw = heading;
          pitch = tilt;
          renderer.remember(game);
          advanceReview(6);
          return { x: p.x, z: p.z, y: p.y };
        },
        // Arm the player (first person) with one army's kit to look at the view
        // weapon: `loadout`, the slot in hand, aimed or at the hip, and `idle`
        // seconds already stood still (for the grip shifts). "flame" hands the
        // flame kit over instead.
        arms: (
          faction: FactionId,
          loadout: Loadout | "flame" = "rifleman",
          slot: WeaponSlot = "primary",
          aimed = false,
          idleTicks = 6,
          tilt = -0.05,
        ) => {
          reviewManual = true;
          keys.clear();
          triggerDown = fire = false;
          aim = aimed;
          preferredFirstPerson = true;
          const p = game.localPlayer;
          p.faction = faction;
          equipLoadout(p, loadout === "flame" ? "rifleman" : loadout, kitFor(map));
          if (loadout === "flame" && p.inventory) {
            p.inventory.primary = {
              kind: "flamethrower",
              id: "Wex-inspired flame kit",
              ammo: 100,
              reserve: 0,
              nextShot: 0,
              lastShotAt: -1000,
            };
            p.weapon = "flamethrower";
            p.weaponId = p.inventory.primary.id;
            p.ammo = 100;
          } else if (p.equippedSlot !== slot) {
            p.throwUntil = 0;
            p.melee = null;
            switchWeapon(p, slot, game.tick);
            p.weaponChange = undefined;
          }
          Object.assign(p, { vx: 0, vz: 0, pitch: tilt, protectedUntil: Infinity, crouched: false, aimSince: aimed ? game.tick - 60 : -1 });
          yaw = p.yaw;
          pitch = tilt;
          game.commandOverride = (_, q) =>
            q.id === p.id ? { ...idle(), firstPerson: true, yaw, pitch: tilt, aim: aimed } : { ...idle(), yaw: q.yaw };
          renderer.remember(game);
          advanceReview(idleTicks);
          return { weapon: p.weaponId, kind: p.weapon, slot: p.equippedSlot };
        },
        // Drive one soldier by a script of the review tick (others stand idle and
        // face where they are), to film gait and turns from the player's view.
        // `also` keeps soldiers already driven, to film several at once.
        drive: (id: number, script: (tick: number, soldier: Soldier) => Partial<Command>, also = false) => {
          if (!also) reviewScripts.clear();
          reviewScripts.set(id, script);
          reviewManual = true;
          game.commandOverride = (_, q) => {
            const run = reviewScripts.get(q.id);
            return run ? { ...idle(), yaw: q.yaw, ...run(game.tick, q) } : { ...idle(), yaw: q.yaw };
          };
        },
        // Kill soldiers in place, each by a given cause (src/death-style.ts), to
        // film the death styles: [id, kind, zone?, automatic?] per soldier.
        // The killing round comes from the player.
        deaths: (list: [number, string, string?, boolean?][]) => {
          reviewManual = true;
          for (const [id, kind, zone, automatic] of list) {
            const q = game.players[id];
            if (!q || q.hp <= 0) continue;
            const amount = q.hp;
            Object.assign(q, { hp: 0, mode: "Respawn", respawnAt: game.tick + 100000 });
            const weapon = game.localPlayer.weapon;
            if (automatic) game.localPlayer.weapon = "machineGun";
            handle({
              id: -1,
              tick: game.tick,
              type: "damage",
              actor: id,
              source: 0,
              amount,
              kind: kind as DamageKind,
              ...(zone ? { zone: zone as HitZone } : {}),
            });
            game.localPlayer.weapon = weapon;
            handle({ id: -1, tick: game.tick, type: "death", actor: id });
          }
          return advanceReview(1);
        },
        training: (index: number) => {
          if (!training) throw Error("Not a training operation");
          training.select(index, true);
          start();
          return training.id;
        },
        trainingRoute: () => ({ point: training && trainingCue(training, game)?.at, yaw }),
        // Open the course debrief as if a timed run had just finished in `ticks`.
        trainingDebrief: (result?: { ticks: number; splits: number[] }) => {
          if (!training) throw Error("Not a training operation");
          training.trialResult = result;
          showTrainingDebrief(training);
        },
        advance: advanceReview,
        // Rain: show the water as it stands this many seconds into the downpour.
        flood: (seconds: number) => {
          if (!game.rain) throw Error("No rain on this operation");
          game.rainSince = game.tick - Math.round(seconds * 30);
          renderer.draw(game, 1, 0, false);
          return { tick: game.tick };
        },
        // Night maps: put a flare over a point at once, and read the light the rule sees there.
        flare: (x: number, z: number) => {
          game.flares.flares.push({
            id: ++game.flares.sequence,
            team: "blue",
            actor: 0,
            x,
            z,
            heading: Math.PI / 2,
            burstAt: game.tick,
            endsAt: game.tick + flareRules.burnTicks,
          });
        },
        light: (x: number, z: number) => lightAt(game, { x, z }),
        combat: combatReview,
        // The anti-tank kit: stand off an enemy tank's flank with the kit raised,
        // as a German (Tankgewehr) or British (armour-piercing SMLE) soldier.
        // The periscope rifle on Gallipoli. "first": the player in a captured
        // Lone Pine bay with the frame raised, looking through the mirror.
        // "third": three ANZAC soldiers a few metres off, frames raised, facing the player.
        periscope: (view: "first" | "third" = "first") => {
          reviewManual = true;
          keys.clear();
          const p = game.localPlayer;
          if (view === "first") {
            game.commandOverride = () => idle();
            p.faction = factionFor(map, "blue");
            equipLoadout(p, "periscope");
            const x = 14,
              z = 42;
            Object.assign(p, {
              x,
              z,
              y: groundHeight(x, z, game.map),
              vx: 0,
              vz: 0,
              yaw: Math.PI / 2,
              pitch: 0.05,
              protectedUntil: Infinity,
            });
            yaw = p.yaw;
            pitch = p.pitch;
            preferredFirstPerson = true;
            aim = true;
            p.command = { ...idle(), firstPerson: true, aim: true, yaw, pitch };
            renderer.remember(game);
            advanceReview(24);
            return { lift: p.periscope?.lift, weapon: p.weaponId };
          }
          preferredFirstPerson = true;
          aim = false;
          const row = game.players.filter((q) => q.team === "blue" && q.id !== 0).slice(0, 3);
          const ids = new Set(row.map((q) => q.id));
          game.commandOverride = (_, q) => (ids.has(q.id) ? { ...idle(), aim: true, yaw: q.yaw, pitch: 0 } : { ...idle(), yaw: q.yaw });
          row.forEach((q, i) => {
            equipLoadout(q, "periscope");
            const x = p.x + Math.sin(p.yaw) * 4 + Math.cos(p.yaw) * (i - 1) * 1.4,
              z = p.z - Math.cos(p.yaw) * 4 + Math.sin(p.yaw) * (i - 1) * 1.4;
            Object.assign(q, {
              x,
              z,
              y: groundHeight(x, z, game.map),
              vx: 0,
              vz: 0,
              hp: 100,
              yaw: p.yaw + Math.PI * 0.75,
              pitch: 0,
              protectedUntil: Infinity,
              command: idle(),
            });
          });
          Object.assign(p, { protectedUntil: Infinity });
          yaw = p.yaw;
          pitch = p.pitch = -0.05;
          renderer.remember(game);
          advanceReview(24);
          return row.map((q) => ({ id: q.id, lift: q.periscope?.lift, weapon: q.weaponId }));
        },
        // Capture the flag: carriers holding their flags. "first": the player
        // carries flag E in first person. "third": two Blue carriers and a Red
        // one a few metres in front of the player, and a fourth far off (`far` m).
        // Capture the flag: the player stands `distance` m from a flag's stand,
        // looking at it (`side` metres off the line from the stand to the map's centre).
        ctfLook: (id: string, distance = 12, side = 0, tilt = 0.05) => {
          const f = game.ctf?.flags.find((q) => q.id === id);
          if (!f) throw Error("No such flag");
          const dx = -f.home.x,
            dz = -f.home.z,
            l = Math.hypot(dx, dz) || 1,
            x = f.home.x + (dx / l) * distance - (dz / l) * side,
            z = f.home.z + (dz / l) * distance + (dx / l) * side;
          const heading = Math.atan2(f.home.x - x, -(f.home.z - z));
          reviewManual = true;
          keys.clear();
          triggerDown = fire = aim = false;
          preferredFirstPerson = true;
          game.commandOverride = (_, q) =>
            q.id === game.localPlayerId ? { ...idle(), firstPerson: true, yaw: heading, pitch: tilt } : { ...idle(), yaw: q.yaw };
          const p = game.localPlayer;
          Object.assign(p, { x, z, y: groundHeight(x, z, game.map), vx: 0, vz: 0, yaw: heading, pitch: tilt, protectedUntil: Infinity });
          yaw = heading;
          pitch = tilt;
          renderer.remember(game);
          advanceReview(6);
          return { x, z, flag: f.home };
        },
        ctfCarry: (view: "first" | "third" = "third", far = 45, walk = false) => {
          if (!game.ctf) throw Error("Not a capture the flag match");
          reviewManual = true;
          keys.clear();
          triggerDown = fire = aim = false;
          preferredFirstPerson = true;
          const p = game.localPlayer,
            flag = (id: string) => game.ctf!.flags.find((f) => f.id === id)!;
          const carry = (q: Soldier, id: string) => {
            const f = flag(id);
            f.state = "carried";
            f.carrier = q.id;
            f.at = null;
          };
          for (const f of game.ctf.flags)
            if (f.state === "carried") {
              f.state = "home";
              f.carrier = null;
            }
          Object.assign(p, { protectedUntil: Infinity, vx: 0, vz: 0 });
          if (view === "first") {
            carry(p, "E");
            game.commandOverride = (_, q) =>
              q.id === p.id ? { ...idle(), firstPerson: true, yaw, pitch, z: walk ? -1 : 0 } : { ...idle(), yaw: q.yaw };
            renderer.remember(game);
            advanceReview(walk ? 30 : 12);
            return { carrying: "E", weapon: p.weaponId };
          }
          const blue = game.players.filter((q) => q.team === "blue" && q.id !== p.id && q.hp > 0).slice(0, 3),
            red = game.players.filter((q) => q.team === "red" && q.hp > 0).slice(0, 1);
          const row = [
            [blue[0], "D", -2.2, 6],
            [blue[1], "E", 0.4, 7.5],
            [red[0], "A", 2.6, 6.5],
            [blue[2], "F", 3, far],
          ] as const;
          const ids = new Set<number>();
          for (const [q, id, side, ahead] of row) {
            if (!q) continue;
            ids.add(q.id);
            const x = p.x + Math.sin(p.yaw) * ahead + Math.cos(p.yaw) * side,
              z = p.z - Math.cos(p.yaw) * ahead + Math.sin(p.yaw) * side;
            Object.assign(q, {
              x,
              z,
              y: groundHeight(x, z, game.map),
              vx: 0,
              vz: 0,
              hp: 100,
              yaw: p.yaw + (id === "E" ? Math.PI * 0.5 : id === "A" ? Math.PI * 1.2 : Math.PI * 0.8),
              pitch: 0,
              protectedUntil: Infinity,
              command: idle(),
              downed: undefined,
            });
            carry(q, id);
          }
          game.commandOverride = (_, q) =>
            q.id === p.id
              ? { ...idle(), firstPerson: true, yaw, pitch }
              : ids.has(q.id) && walk
                ? { ...idle(), yaw: q.yaw, z: -Math.cos(q.yaw), x: Math.sin(q.yaw) }
                : { ...idle(), yaw: q.yaw };
          renderer.remember(game);
          advanceReview(walk ? 20 : 6);
          return row.map(([q, id]) => ({ id: q?.id, flag: id }));
        },
        antiTank: (stage: "aim" | "fire" | "status", side: "german" | "british" = "german", range = 22) => {
          const p = game.localPlayer;
          reviewManual = true;
          keys.clear();
          preferredFirstPerson = true;
          if (stage === "aim") {
            p.team = side === "german" ? "red" : "blue";
            p.faction = side;
            equipLoadout(p, "antiTank");
          }
          const t = game.tanks.list.find((t) => t.team !== p.team && (stage === "status" || t.state !== "wreck"));
          if (!t) throw Error("No enemy tank in the field");
          if (stage === "status") return { weapon: p.weaponId, tank: t.name, hull: t.hp, state: t.state };
          if (stage === "aim") {
            const spot = toWorld(t, 1.2, -(tankRules.width / 2 + range));
            Object.assign(p, { ...spot, y: groundHeight(spot.x, spot.z, game.map), vx: 0, vz: 0, protectedUntil: Infinity });
          }
          p.yaw = Math.atan2(t.x - p.x, -(t.z - p.z));
          p.pitch = Math.atan2(t.y + 1.3 - (p.y + 1.65), Math.hypot(t.x - p.x, t.z - p.z));
          yaw = p.yaw;
          pitch = p.pitch;
          aim = true;
          p.command = { ...idle(), firstPerson: true, aim: true };
          if (stage === "fire") {
            p.nextShot = 0;
            p.ammo = Math.max(1, p.ammo);
            fire = true;
          }
          if (stage === "aim") renderer.remember(game);
          advanceReview(stage === "aim" ? 24 : 3);
          return { weapon: p.weaponId, tank: t.name, hull: t.hp, state: t.state };
        },
        // The trench mortar: set up behind Blue's line, laid on a few Red soldiers
        // in the next line ahead, then fire and watch the bomb in flight and land.
        mortar: (stage: "aim" | "fire" | "status" | "look" | "turn", range = 60) => {
          const p = game.localPlayer;
          reviewManual = true;
          keys.clear();
          preferredFirstPerson = true;
          if (stage === "aim") {
            game.commandOverride = () => idle();
            p.faction = factionFor(map, "blue");
            equipLoadout(p, "mortar");
            const spot = map.terrain?.firingPositions?.find((f) => f.team === "blue") ?? { x: -30, z: 0 };
            const heading = Math.atan2(map.spawn.red.x - spot.x, -(map.spawn.red.z - spot.z));
            for (let back = 2; back < 14; back += 0.5) {
              const x = spot.x - Math.sin(heading) * back,
                z = spot.z + Math.cos(heading) * back;
              Object.assign(p, {
                x,
                z,
                y: groundHeight(x, z, game.map),
                vx: 0,
                vz: 0,
                yaw: heading,
                pitch: 0.08,
                protectedUntil: Infinity,
              });
              if (placementFor(game, p, heading).valid) break;
            }
            yaw = p.yaw;
            pitch = p.pitch;
            p.command = { ...idle(), firstPerson: true, yaw, pitch };
            kitCommand = "deploy";
            advanceReview(1);
            advanceReview(emplacementRules.setupTicks + 1);
            pendingInteract = true;
            advanceReview(2);
            const gun = mountedGun(game, p);
            if (!gun?.mortar) throw Error("Mortar did not set up");
            gun.mortar.range = range;
            const aim = mortarAim(game, gun);
            game.players
              .filter((q) => q.team === "red")
              .slice(0, 3)
              .forEach((q, i) =>
                Object.assign(q, {
                  x: aim.x + (i - 1) * 1.6,
                  z: aim.z + (i % 2) * 1.2,
                  y: groundHeight(aim.x, aim.z, game.map),
                  vx: 0,
                  vz: 0,
                  hp: 100,
                  protectedUntil: 0,
                }),
              );
            renderer.remember(game);
            advanceReview(75);
          }
          if (stage === "turn") {
            yaw = p.yaw + 0.3;
            advanceReview(3);
          }
          if (stage === "look") {
            // Stand up and step round to look back at the laid tube.
            const own = game.emplacements.get(0);
            if (!own) throw Error("No mortar laid");
            pendingInteract = true;
            advanceReview(2);
            const x = own.at.x + Math.cos(own.baseYaw) * 1.9 + Math.sin(own.baseYaw) * 0.9,
              z = own.at.z + Math.sin(own.baseYaw) * 1.9 - Math.cos(own.baseYaw) * 0.9;
            Object.assign(p, { x, z, y: own.at.y, vx: 0, vz: 0, yaw: Math.atan2(own.at.x - x, -(own.at.z - z)), pitch: -0.42 });
            yaw = p.yaw;
            pitch = p.pitch;
            p.command = { ...idle(), firstPerson: true, yaw, pitch };
            renderer.remember(game);
            advanceReview(3);
            return { weapon: own.weaponId };
          }
          const gun = mountedGun(game, p);
          if (stage === "fire") {
            fire = true;
            advanceReview(1);
            fire = false;
            advanceReview(Math.round(flightTicks(gun?.mortar?.range ?? range) * 0.55));
          }
          return {
            weapon: gun?.weaponId,
            range: gun?.mortar?.range,
            bombs: gun?.ammo,
            spread: gun ? mortarSpread(gun) : undefined,
            flying: game.mortars.bombs.length,
            x: p.x,
            z: p.z,
          };
        },
        // Capture the flag: stand a few metres from Red's north stand, or carry Red's centre flag.
        ctf: (stage: "pickup" | "carry") => {
          const ctf = game.ctf;
          if (!ctf) throw Error("Not a capture-the-flag operation");
          reviewManual = true;
          keys.clear();
          preferredFirstPerson = false;
          const p = game.localPlayer,
            f = ctf.flags.find((f) => f.id === (stage === "pickup" ? "D" : "E"))!;
          const [x, z, tx, tz] = stage === "pickup" ? [f.home.x + 0.6, f.home.z + 5, f.home.x, f.home.z] : [-20.5, -12, -20.5, -30];
          if (stage === "carry") Object.assign(f, { state: "carried", carrier: 0, at: null });
          Object.assign(p, {
            x,
            z,
            y: groundHeight(x, z, game.map),
            vx: 0,
            vz: 0,
            yaw: Math.atan2(tx - x, -(tz - z)),
            pitch: -0.12,
            protectedUntil: Infinity,
          });
          yaw = p.yaw;
          pitch = p.pitch;
          p.command = { ...idle(), firstPerson: false };
          renderer.remember(game);
          advanceReview(2);
          return { flag: f.id, state: f.state, carrier: f.carrier };
        },
        // Debris: throw each kind a few metres in front of the player (first person,
        // nobody moving), then let it land, to check colours and litter.
        debris: (
          kinds: DebrisKind[] = ["earth", "chalk", "sand", "stone", "brick", "concrete", "wood", "leaf", "metal"],
          count = 12,
          distance = 4,
        ) => {
          reviewManual = true;
          keys.clear();
          triggerDown = fire = aim = false;
          preferredFirstPerson = true;
          game.commandOverride = (_, q) => ({ ...idle(), yaw: q.yaw });
          const p = game.localPlayer;
          Object.assign(p, { protectedUntil: Infinity });
          pitch = p.pitch = -0.35;
          yaw = p.yaw;
          const x = p.x + Math.sin(p.yaw) * distance,
            z = p.z - Math.cos(p.yaw) * distance;
          const result = renderer.reviewDebris({ x, y: groundHeight(x, z, game.map) + 1.2, z }, kinds, count);
          advanceReview(45);
          return { ...result, drawn: renderer.debrisDrawn };
        },
        // Mud on every soldier's legs (0..1), and the match light at a moment of
        // match time (the sun's climb, Ypres showers; undefined releases it).
        // Set the nearest timber to the player alight (src/timber-fire.ts) and
        // run the fire for `ticks`; reports the sites and the timber's state.
        fire: (ticks = 60, count = 1) => {
          reviewManual = true;
          const p = game.localPlayer,
            objects = game.map.destruction?.objects ?? {};
          const wood = Object.values(objects)
            .filter((o) => burnable(o.original) && o.stage < 2)
            .sort((a, b) => Math.hypot(a.original.x - p.x, a.original.z - p.z) - Math.hypot(b.original.x - p.x, b.original.z - p.z))
            .slice(0, count);
          igniteFromChange(
            game.fires,
            game.map,
            { kind: "flame", objects: wood.map((o) => ({ id: o.id, hp: o.hp, stage: o.stage })) } as never,
            game.tick,
          );
          advanceReview(ticks);
          return {
            fires: game.fires.list.map((f) => ({ ...f })),
            wood: wood.map((o) => ({ id: o.id, hp: o.hp, stage: o.stage, x: o.original.x, z: o.original.z, y: o.original.baseY ?? 0 })),
          };
        },
        mud: (level: number) => {
          reviewManual = true;
          renderer.reviewMud(level);
          advanceReview(2);
        },
        sun: (seconds?: number) => {
          reviewManual = true;
          renderer.reviewMatchLight(seconds);
          advanceReview(1);
          const sun = renderer.reviewMatchLight(seconds, true);
          advanceReview(1);
          return sun;
        },
        // Aircraft and rats (src/sky-life.ts) at a moment of match time.
        skyLife: (seconds: number) => {
          reviewManual = true;
          const placed = renderer.reviewSkyLife(seconds);
          advanceReview(2);
          return { ...placed, planes: aircraftAt(game.map, seconds), stats: renderer.skyLifeStats };
        },
        // Torn crowns: a pinpoint blast in each of the nearest crowned trees takes
        // them past crownThinAt but not to a snapped trunk, so they shed and thin.
        crowns: (count = 8, damage = 50) => {
          reviewManual = true;
          const p = game.localPlayer,
            pin = {
              ...artilleryExplosionProfile,
              damage: 0,
              structuralDamage: damage,
              structuralRadius: 0.05,
              craterRadius: 0,
              craterDepth: 0,
              terrainReach: 0,
            };
          const trees = Object.values(game.map.destruction?.objects ?? {})
            .filter((o) => crownLevel(o.original, o) === 2)
            .sort((a, b) => Math.hypot(a.original.x - p.x, a.original.z - p.z) - Math.hypot(b.original.x - p.x, b.original.z - p.z))
            .slice(0, count);
          for (const o of trees) {
            const b = o.original;
            game.explode({ x: b.x, y: (b.baseY ?? 0) + b.h / 2, z: b.z }, -1, null, pin);
          }
          advanceReview(2);
          return trees.map((o) => ({
            id: o.id,
            x: o.original.x,
            z: o.original.z,
            h: o.original.h,
            hp: o.hp,
            crown: crownLevel(o.original, o),
          }));
        },
        // Visible shadow casters grouped by name, for shadow-budget checks.
        shadowCasters: (culled = false) => renderer.shadowCasters(culled),
        // Last frame's draw calls and triangles, for draw-budget checks.
        renderStats: () => {
          const st = renderer.app.stats as unknown as { drawCalls: { total: number; shadow: number }; frame: { triangles: number } };
          return { drawCalls: st.drawCalls.total, shadowDraws: st.drawCalls.shadow, triangles: st.frame.triangles };
        },
        // Hold the camera at eye, looking at target, for overviews (null releases it).
        aerial: (eye: { x: number; y: number; z: number } | null, target?: { x: number; y: number; z: number }) => {
          reviewManual = true;
          renderer.reviewCamera = eye && target ? { eye, target } : undefined;
          advanceReview(2);
          const weapon = renderer.app.root.findByName("first-person weapon and arms") as Entity | null;
          for (const component of weapon?.findComponents("render") ?? []) component.enabled = !eye;
        },
        // Land a field-gun shell on the ground at x, z (polish D4: spray, fading
        // scorch, rain filling the crater); returns the crater it cut.
        shell: (x: number, z: number, heavy: boolean | "grenade" = false) => {
          const at = { x, y: groundHeight(x, z, game.map) + 0.1, z },
            profile = heavy === "grenade" ? grenadeExplosionProfile : heavy ? ambientArtilleryExplosionProfile : artilleryExplosionProfile;
          game.explode(at, -1, null, profile);
          // The burst itself, as the renderer sees a real one.
          renderer.effect(
            heavy === "grenade"
              ? {
                  id: -1,
                  tick: game.tick,
                  type: "grenadeExplosion",
                  actor: -1,
                  grenade: 900000 + game.tick,
                  at,
                  radius: profile.radius,
                  hits: [],
                }
              : {
                  id: -1,
                  tick: game.tick,
                  type: "artilleryImpact",
                  actor: -1,
                  mission: -1,
                  shell: 900000 + game.tick,
                  at,
                  radius: profile.radius,
                  hits: [],
                  ...(heavy ? { ambient: true } : {}),
                },
          );
          advanceReview(2);
          return game.map.destruction?.craters.at(-1) ?? null;
        },
        // Kit buildings' solid exterior wall panels (no window or door), to aim
        // blast() at; out is the side the street is on (+1/-1 along the thin axis).
        walls: (building?: string) =>
          game.map.boxes
            .filter(
              (b) =>
                b.architecture?.part === "wall" &&
                b.architecture.exterior !== undefined &&
                !b.architecture.opening &&
                !b.architecture.gableSlope &&
                !b.architecture.fragment &&
                (building === undefined || b.architecture.building === building) &&
                game.map.buildings?.some((q) => q.kit && q.id === b.architecture!.building),
            )
            .map((b) => ({
              id: b.id!,
              building: b.architecture!.building,
              level: b.architecture!.level,
              row: b.architecture!.wallRow,
              x: b.x,
              z: b.z,
              w: b.w,
              d: b.d,
              h: b.h,
              baseY: b.baseY ?? 0,
              out: b.architecture!.exterior!,
              stage: game.map.destruction?.objects[b.id!]?.stage,
            })),
        // A burst at a point in the air, such as against a house wall (round
        // blast holes, src/wall-holes.ts); returns the hole it broke, if any.
        blast: (x: number, y: number, z: number, kind: "grenade" | "shell" = "grenade") => {
          const at = { x, y, z },
            profile = kind === "grenade" ? grenadeExplosionProfile : artilleryExplosionProfile;
          const before = game.map.destruction?.revision ?? 0;
          game.explode(at, -1, null, profile);
          renderer.effect(
            kind === "grenade"
              ? {
                  id: -1,
                  tick: game.tick,
                  type: "grenadeExplosion",
                  actor: -1,
                  grenade: 900000 + game.tick,
                  at,
                  radius: profile.radius,
                  hits: [],
                }
              : {
                  id: -1,
                  tick: game.tick,
                  type: "artilleryImpact",
                  actor: -1,
                  mission: -1,
                  shell: 900000 + game.tick,
                  at,
                  radius: profile.radius,
                  hits: [],
                },
          );
          const breaks = game.events.flatMap((e) =>
            e.type === "destruction" && e.change.revision > before && e.change.breaks ? [e.change.breaks] : [],
          );
          advanceReview(2);
          return breaks;
        },
        // Trench lining (polish D3): set the panels within 1.6 m of x, z to a
        // damage stage, as shellfire would, to look at broken revetments.
        lining: (x: number, z: number, stage: 1 | 2 = 1) => {
          const state = game.map.destruction!,
            objects = Object.values(state.objects).filter((o) => o.lining && Math.hypot(o.original.x - x, o.original.z - z) < 1.6);
          for (const o of objects) {
            o.stage = stage;
            o.hp = stage === 2 ? 0 : o.maxHp / 2;
          }
          state.revision++;
          renderer.updateWorld({
            revision: state.revision,
            kind: "review",
            at: { x, y: 0, z },
            crater: null,
            terrain: [],
            objects: objects.map((o) => ({ id: o.id, hp: o.hp, stage: o.stage })),
            patches: [],
            geometry: false,
          });
          advanceReview(2);
          return objects.map((o) => o.id);
        },
        // Kit collapse: knock out one wing's bearing walls of a kit building (by
        // id, or the first) with pinpoint blasts, so the rest of the wing leans
        // and falls; "step" advances that many ticks and reports what moved.
        collapse: (stage: "start" | "step" = "start", building?: string | number, wing?: string) => {
          if (stage === "step") {
            const ticks = Number(building ?? 1);
            advanceReview(ticks);
            return { tick: game.tick, failing: Object.keys(game.map.destruction?.failing ?? {}).length, view: renderer.kitCollapseStats };
          }
          const target = game.map.buildings?.find((b) => b.kit && (building === undefined || b.id === building));
          if (!target?.kit) throw Error("No kit building on this operation");
          const kit = target.kit,
            chosen = kit.wings.find((w) => w.id === wing) ?? kit.wings[0];
          const others = new Set(kit.wings.filter((w) => w !== chosen).flatMap((w) => w.parts)),
            pin = {
              ...artilleryExplosionProfile,
              damage: 0,
              structuralDamage: 300,
              structuralRadius: 0.05,
              craterRadius: 0,
              craterDepth: 0,
              terrainReach: 0,
            };
          for (const id of chosen.bearing.filter((id) => !others.has(id) && !kit.survivors.includes(id))) {
            const o = game.map.destruction!.objects[id];
            if (!o || o.stage === 2) continue;
            const b = o.original;
            game.explode({ x: b.x, y: (b.baseY ?? 0) + b.h / 2, z: b.z }, -1, null, pin);
          }
          const parts = chosen.parts.map((id) => game.map.destruction!.objects[id]?.original).filter((b) => !!b);
          const at = { x: parts.reduce((n, b) => n + b.x, 0) / parts.length, z: parts.reduce((n, b) => n + b.z, 0) / parts.length };
          return { building: target.id, wing: chosen.id, at, failing: Object.keys(game.map.destruction?.failing ?? {}).length };
        },
        // Blow `count` ground-floor outer walls (not bearing ones) out of a kit
        // building with pinpoint blasts, so daylight comes in (polish D8);
        // returns the building's centre and floor height to look from.
        breach: (building?: string, count = 3, stage: 1 | 2 = 2) => {
          reviewManual = true;
          const target = game.map.buildings?.find((b) => b.kit && (building === undefined || b.id === building));
          if (!target?.kit) throw Error("No kit building on this operation");
          const pin = {
            ...artilleryExplosionProfile,
            damage: 0,
            structuralDamage: stage === 2 ? 300 : 30,
            structuralRadius: 0.05,
            craterRadius: 0,
            craterDepth: 0,
            terrainReach: 0,
          };
          const walls = Object.values(game.map.destruction!.objects)
            .filter(
              (o) =>
                o.stage < stage &&
                o.original.architecture?.building === target.id &&
                o.original.architecture.part === "wall" &&
                o.original.architecture.exterior !== undefined &&
                o.original.architecture.level === 0 &&
                !o.original.architecture.bearing &&
                !target.kit!.wings.some((w) => w.bearing.includes(o.id)),
            )
            .slice(0, count);
          for (const o of walls) {
            const b = o.original;
            game.explode({ x: b.x, y: (b.baseY ?? 0) + b.h / 2, z: b.z }, -1, null, pin);
          }
          advanceReview(45);
          return {
            building: target.id,
            relit: renderer.roomRelights,
            x: target.x,
            z: target.z,
            y: target.baseY,
            w: target.w,
            d: target.d,
            walls: walls.map((o) => ({ id: o.id, stage: o.stage, x: o.original.x, z: o.original.z })),
          };
        },
        survey: (firstPerson: boolean, detail?: string) => {
          const poses: Record<string, [number, number, number, number]> = {
            training: [0, 66, 0, 47],
            industrial: [-18, 3, 0, 0],
            trenches: [-10, -16, 8, -8],
            "night-raid": [-10, -16, 8, -8],
            verdun: [-10, -18, 8, 0],
            "spring-offensive": [-30, -4, 0, 0],
            gallipoli: [-80, 0, -40, 8],
            village: [-40, -30, 10, -10],
            headland: [-35, -4, 5, -9],
            sawmill: [-74, -4, 20, 6],
            railhead: [-20.5, -20.5, 4, 4],
            "fort-vaux": [-6.4, 5.6, 5, -3],
          };
          const villageDetails: Record<string, [number, number, number, number]> = {
            school: [-40, 52, -54, 66],
            inn: [62, 4, 76, 16],
            street: [-36, -4, -6, 8],
            "manor-room": [-73.3, -46.4, -76.8, -49.6],
          };
          const fortDetails: Record<string, [number, number, number, number]> = {
            cistern: poses["fort-vaux"],
            barracks: [-35.4, 2, -23, -1],
            casemate: [34.5, 1, 23, -1],
            yard: [-6, 19, 7, 18],
          };
          if (map.fort) {
            const {
              yard,
              yardPassage: { z },
            } = map.fort;
            fortDetails["yard-west"] = [yard.x0 - 5.5, z, 0, z];
            fortDetails["yard-east"] = [yard.x1 + 5.5, z, 0, z];
            fortDetails["barracks-junction"] = [-29, 1.7, -29, 7.04];
            fortDetails["service-junction"] = [-5.5, -16, 0, -15.5];
            fortDetails["service-cistern"] = [0, -11.5, 0, -7];
          }
          // Across the boundary wire behind Blue's spawn, and up Blue's front line to its trench block.
          // "no-mans-land" looks from the centre over a crater pond to Blue's wire belt.
          // Authored on the old 45 m layout; layoutOf carries them to Ypres's wider one.
          // The boundary views also step back over Ypres's rear (map.layoutRear), where the west wire now stands.
          const { widen: wideX } = layoutOf(map),
            rearX = map.layoutRear ?? 0,
            trenchDetails: Record<string, [number, number, number, number]> = Object.fromEntries(
              Object.entries({
                "boundary-wire": [-76, 30, -84, 42],
                "trench-block": [-28, 70, -28, 88],
                "boundary-walk": [-76, 22, -92, 22],
                "no-mans-land": [-3, -25, -12, -17],
                "flooded-crater": [-12, 29, -7, 34],
              }).map(([k, [x, z, tx, tz]]) => {
                const back = k.startsWith("boundary-") ? rearX : 0;
                return [k, [wideX(x) - back, z, wideX(tx) - back, tz]];
              }),
            );
          // Along a rear trench to its first dugout, and in front of the first signboard.
          const dressed = map.backdrop && !!map.terrain?.trenchLines?.length,
            dugout = dressed ? dugouts(map)[0] : undefined,
            sign = dressed ? signboards(map)[0] : undefined;
          // From the trench floor behind a Blue firing step, east toward the parapet
          // and the low sun: the shadowed bank a Blue player looks at most.
          const step = map.terrain?.firingPositions?.find((f) => f.team === "blue" && Math.abs(f.z) < 12);
          if (step) trenchDetails["firing-step"] = [step.x - 2.6, step.z + 0.6, step.x + 40, step.z + 0.6];
          if (dugout) trenchDetails["trench-dugout"] = [dugout.x - dugout.rear * 1.2, dugout.z + 4.5, dugout.x, dugout.z];
          if (sign) trenchDetails["trench-sign"] = [sign.x + sign.facing * 1.6, sign.z + 1.6, sign.x, sign.z];
          // Zeppelin viewpoints carry the deck they stand on: [x, z, toward x, toward z, deck].
          const zeppelinDetails: Record<string, [number, number, number, number, number]> = {
            keel: [-47, -1, -20, -1, 0],
            station: [-35, 3, -25, -3, 0],
            gallery: [-48, 0, -30, 0, 5.1],
            "bomb-bay": [-8.5, -3.5, 3, 2, 0],
            top: [-50, -1.2, 0, 0, 12.75],
            "engine-car": [-25.5, 9.6, 40, 8.5, 0],
          };
          // Verdun: across the boundary wire behind Blue's spawn, and a walk out through it;
          // north out of the woods past the wire; west to the village, east to the fort's
          // ridge; and south along the continuing front.
          // Authored on the 208 m field; they step back with the west edge (verdunRear since PR 359).
          const verdunBack = map.playArea ? map.playArea.width / 2 - 104 : 0;
          const verdunDetails: Record<string, [number, number, number, number]> = {
            "boundary-wire": [-99 - verdunBack, 22, -108 - verdunBack, 32],
            "boundary-walk": [-100 - verdunBack, 6, -116 - verdunBack, 6],
            "dead-zone-woods": [-52, -57, -58, -96],
            "west-horizon": [-97, 30, -186, 46],
            "east-horizon": [97, -36, 222, -46],
            "south-front": [58, 56, 68, 140],
            // Through the woods to Chapitre Wood (B), across Thiaumont (C), and along Blue's front trench.
            woods: [-36, -53, -54, -36],
            relay: [-15, 5, 0, 0],
            "front-trench": [-67, -28, -67, -48],
            // Past a flooded shell scar to Blue's wire in front of its front line.
            "no-mans-land": [-46, -12, -58, -21],
          };
          if (map.id === "verdun") {
            if (trenchDetails["trench-dugout"]) verdunDetails["trench-dugout"] = trenchDetails["trench-dugout"];
            if (trenchDetails["trench-sign"]) verdunDetails["trench-sign"] = trenchDetails["trench-sign"];
          }
          // Gallipoli: up from the beach, across the Nek and Lone Pine, along Monash Valley and down from the summit.
          const gallipoliDetails: Record<string, [number, number, number, number]> = {
            beach: [-84, -24, -20, -30],
            "north-lane": [-70, -50, 10, -40],
            "south-lane": [-70, 40, 10, 42],
            monash: [-21, 30, -21, -20],
            nek: [-12, -42, 30, -42],
            "lone-pine": [-14, 42, 30, 42],
            summit: [70, -38, -60, 10],
            "pine-roofs": [13, 53, 15, 22],
            pier: [-82, 16, -120, -4],
          };
          // Sawmill Valley: from Blue's hide over the valley, across the mill bridge,
          // into Blue's blockhouse and its flag ring, along the stream and from the east knoll back west.
          const sawmillDetails: Record<string, [number, number, number, number]> = {
            perch: [-63, -69, -48, -55],
            hide: [-60, -71, -63, -66],
            nest: [-6, 5, 0, 0],
            inside: [-138, 2, -144, -1],
            steps: [-132, -10, -142, -4],
            floor: [-90, 5, -30, -5],
            logs: [-86, -8, -93, -14.4],
            bridge: [-14, 10, 10, -8],
            blockhouse: [-121, 6, -141, 0],
            stream: [22, -41, -4, 18],
            east: [111, 5, -30, -8],
            shed: [-129, 8, -140, 14],
          };
          const view = detail
            ? map.id === "sawmill"
              ? sawmillDetails[detail]
              : map.fort
                ? fortDetails[detail]
                : map.sky
                  ? zeppelinDetails[detail]
                  : map.id === "village"
                    ? villageDetails[detail]
                    : map.id === "verdun"
                      ? verdunDetails[detail]
                      : map.id === "gallipoli"
                        ? gallipoliDetails[detail]
                        : trenchGround(map)
                          ? trenchDetails[detail]
                          : undefined
            : map.sky
              ? zeppelinDetails.keel
              : poses[map.id];
          if (!view) throw Error("Unknown review viewpoint");
          const [x, z, tx, tz] = view,
            p = game.localPlayer,
            deck = map.sky ? view[4] : undefined;
          const floor = (x: number, z: number) =>
            deck === undefined ? groundHeight(x, z, game.map) : supportHeight(x, z, game.map, deck + 0.23, 0.45);
          const unclear = (x: number, z: number) =>
            deck === undefined
              ? blocked(x, z, 0.7, game.map)
              : Math.abs(floor(x, z) - deck) > 0.3 || bodyBlocked(x, z, floor(x, z), 0.6, game.map);
          let at = { x, z };
          for (const dx of [0, -2, 2, -4, 4])
            for (const dz of [0, -2, 2, -4, 4]) if (!unclear(x + dx, z + dz) && unclear(at.x, at.z)) at = { x: x + dx, z: z + dz };
          if (unclear(at.x, at.z)) throw Error("Review camera has no clear footing");
          game.respawn(p);
          Object.assign(p, {
            ...at,
            y: floor(at.x, at.z),
            yaw: Math.atan2(tx - at.x, -(tz - at.z)),
            pitch: -0.04,
            protectedUntil: Infinity,
          });
          yaw = p.yaw;
          pitch = p.pitch;
          preferredFirstPerson = firstPerson;
          p.command = { ...idle(), firstPerson };
          battlefield.reset(game);
          renderer.remember(game);
          renderer.draw(game, 1, 0, false);
          hud(performance.now());
          const weapon = renderer.app.root.findByName("first-person weapon and arms") as Entity | null;
          for (const component of weapon?.findComponents("render") ?? []) component.enabled = !detail;
          return { tick: game.tick, frames: reviewFrames };
        },
        // Gas shells: skip ahead and stand the player at a point looking at
        // another, masked or not, optionally beside a gas shell cloud.
        // With cloud.shells, the cloud is still a second out and arrives by shell.
        gas: (
          tick: number,
          x: number,
          z: number,
          tx: number,
          tz: number,
          mask: boolean,
          firstPerson = true,
          cloud?: { x: number; z: number; shells?: boolean },
          opts: { maskAge?: number; doff?: boolean; faces?: number } = {},
        ) => {
          reviewManual = true;
          game.tick = Math.max(game.tick, Math.round(tick));
          const p = game.localPlayer;
          game.respawn(p);
          Object.assign(p, {
            x,
            z,
            y: groundHeight(x, z, game.map),
            yaw: Math.atan2(tx - x, -(tz - z)),
            pitch: -0.04,
            protectedUntil: Infinity,
            vx: 0,
            vz: 0,
          });
          p.gasMask = mask ? { worn: !opts.doff, since: game.tick - (opts.maskAge ?? 60), from: opts.doff ? 1 : 0 } : null;
          // `faces` masked comrades standing in a row facing the camera, for close looks.
          const mates = game.players.filter((o) => o !== p && o.team === p.team);
          mates.slice(0, opts.faces ?? 0).forEach((s, i) => {
            const side = (i - (opts.faces! - 1) / 2) * 0.75,
              fx = Math.sin(p.yaw),
              fz = -Math.cos(p.yaw);
            const sx = x + fx * 2.2 + fz * -side,
              sz = z + fz * 2.2 - fx * -side;
            game.respawn(s);
            Object.assign(s, {
              x: sx,
              z: sz,
              y: groundHeight(sx, sz, game.map),
              yaw: p.yaw + Math.PI,
              pitch: 0,
              protectedUntil: Infinity,
              vx: 0,
              vz: 0,
              gasMask: { worn: true, since: game.tick - 60, from: 1 },
            });
            s.command = { ...idle() };
          });
          if (cloud)
            game.gas.clouds.push({
              id: ++game.gas.sequence,
              team: "red",
              actor: game.teamSize,
              x: cloud.x,
              z: cloud.z,
              heading: Math.PI / 2,
              ...(cloud.shells
                ? { landAt: game.tick + 30, endsAt: game.tick + 900, launched: 0, bursts: [] }
                : { landAt: game.tick - 150, endsAt: game.tick + 720 }),
            });
          yaw = p.yaw;
          pitch = p.pitch;
          preferredFirstPerson = firstPerson;
          p.command = { ...idle(), firstPerson };
          renderer.remember(game);
          renderer.draw(game, 1, 0, false);
          hud(performance.now());
          return { tick: game.tick, hp: p.hp, masked: masked(p, game.tick) };
        },
        // Field batteries: with `target`, Blue's tactical-map fire mission on that
        // point; then stand the player at (x, z) looking at (tx, ty, tz) and run on.
        // Field batteries: with `target`, a tactical-map fire mission on that point
        // (Blue's, or Red's with target.red); then stand the player at (x, z)
        // looking at (tx, ty, tz) and run on.
        battery: (
          x: number,
          z: number,
          tx: number,
          ty: number,
          tz: number,
          ticks: number,
          target?: { x: number; z: number; red?: boolean },
          firstPerson = true,
        ) => {
          reviewManual = true;
          const p = game.localPlayer;
          if (target) {
            const team = target.red ? "red" : "blue",
              caller = target.red ? game.players.find((q) => q.team === "red")! : p,
              side = target.red ? 1 : -1;
            game.respawn(caller);
            game.artillery.readyAt[team] = 0;
            game.artillery.missions = game.artillery.missions.filter((m) => m.team !== team);
            Object.assign(caller, {
              x: target.x + side * 40,
              z: target.z,
              y: groundHeight(target.x + side * 40, target.z, game.map),
              hp: 100,
            });
            // Autoplay has no human soldier; stand one in for the call only.
            const humans = game.humanPlayerIds as number[],
              stand = !humans.includes(caller.id);
            if (stand) humans.push(caller.id);
            const spot = { x: target.x, z: target.z, area: true },
              why = artilleryTargetReason(game, caller, spot),
              called = !why && requestArtillery(game, caller, spot);
            if (stand) humans.splice(humans.indexOf(caller.id), 1);
            if (!called) throw Error("Fire mission refused: " + why);
          }
          const y = groundHeight(x, z, game.map),
            eye = y + 1.6;
          Object.assign(p, {
            x,
            z,
            y,
            yaw: Math.atan2(tx - x, -(tz - z)),
            pitch: Math.atan2(ty - eye, Math.hypot(tx - x, tz - z)),
            protectedUntil: Infinity,
            vx: 0,
            vz: 0,
            hp: 100,
          });
          yaw = p.yaw;
          pitch = p.pitch;
          preferredFirstPerson = firstPerson;
          p.command = { ...idle(), firstPerson, yaw, pitch };
          const weapon = renderer.app.root.findByName("first-person weapon and arms") as Entity | null;
          for (const component of weapon?.findComponents("render") ?? []) component.enabled = false;
          renderer.remember(game);
          advanceReview(Math.round(ticks));
          return { tick: game.tick, ...renderer.batteries };
        },
        // README set pieces (tools/readme-media.mjs). Put a free camera at
        // (x, y, z) looking at (tx, ty, tz), heights in metres above the ground
        // under each point, then run the battle on `ticks`. With `follow`, x/z
        // and tx/tz are offsets from that soldier or the first live tank or
        // motorcycle of a side. The player stands idle and unseen; null hands the view back.
        // With follow.fixed, the anchor is where that was on the first call, so
        // a still camera can frame someone who then walks through the shot.
        film: (
          shot: {
            x: number;
            y: number;
            z: number;
            tx: number;
            ty: number;
            tz: number;
            fov?: number;
            follow?: { tank?: "blue" | "red"; sidecar?: "blue" | "red"; soldier?: number; fixed?: boolean };
          } | null,
          ticks = 0,
        ) => {
          if (!shot) {
            renderer.filmCamera = null;
            filmAnchor = null;
            return advanceReview(ticks);
          }
          if (!reviewManual) {
            reviewManual = true;
            keys.clear();
            triggerDown = fire = aim = reload = mantle = grenade = smoke = melee = false;
          }
          preferredFirstPerson = true;
          Object.assign(game.localPlayer, { protectedUntil: Infinity });
          const live = shot.follow?.tank
            ? game.tanks.list.find((t) => t.team === shot.follow!.tank && t.state !== "wreck")
            : shot.follow?.sidecar
              ? game.sidecars.list.find((b) => b.team === shot.follow!.sidecar && b.state !== "wreck")
              : shot.follow?.soldier !== undefined
                ? game.players[shot.follow.soldier]
                : undefined;
          if (shot.follow && !live && !filmAnchor) throw Error("Nothing to follow");
          const anchor = shot.follow?.fixed ? (filmAnchor ??= { x: live!.x, z: live!.z }) : live;
          const ox = anchor?.x ?? 0,
            oz = anchor?.z ?? 0,
            x = ox + shot.x,
            z = oz + shot.z,
            tx = ox + shot.tx,
            tz = oz + shot.tz;
          renderer.filmCamera = {
            x,
            y: groundHeight(x, z, game.map) + shot.y,
            z,
            tx,
            ty: groundHeight(tx, tz, game.map) + shot.ty,
            tz,
            fov: shot.fov ?? 60,
          };
          const result = advanceReview(Math.round(ticks));
          // Place the camera now: the next frame may render before the loop draws.
          renderer.draw(game, 1, 0, params.has("overview"));
          return { ...result, camera: renderer.filmCamera };
        },
        // Field guns on the map (src/field-guns.ts); manGun seats the local
        // soldier at one, laid at (yaw, pitch), and runs `ticks`. fireGun fires it.
        fieldGuns: () =>
          [...game.emplacements.values()]
            .filter((g) => g.field)
            .map((g) => ({
              owner: g.owner,
              at: g.at,
              baseYaw: g.baseYaw,
              yaw: g.yaw,
              pitch: g.pitch,
              team: g.team,
              weaponId: g.weaponId,
              operator: g.operator,
              field: g.field,
              reloadAt: g.reloadAt,
              ammo: g.ammo,
            })),
        manGun: (owner: number, look?: { yaw?: number; pitch?: number }, ticks = 10) => {
          if (!reviewManual) {
            reviewManual = true;
            keys.clear();
            triggerDown = fire = aim = reload = mantle = grenade = smoke = melee = false;
          }
          const gun = game.emplacements.get(owner);
          if (!gun?.field) throw Error("No field gun " + owner);
          const p = game.localPlayer,
            humans = game.humanPlayerIds as number[];
          if (!humans.includes(p.id)) humans.push(p.id);
          if (gun.operator !== undefined && gun.operator !== p.id) {
            const q = game.players[gun.operator];
            q.mountedGun = undefined;
          }
          Object.assign(p, gun.seat, { protectedUntil: Infinity, hp: 100, mountedGun: owner, team: p.team });
          gun.operator = p.id;
          gun.team = p.team;
          gun.yaw = look?.yaw ?? gun.yaw;
          gun.pitch = look?.pitch ?? gun.pitch;
          yaw = gun.yaw;
          pitch = gun.pitch;
          preferredFirstPerson = true;
          renderer.filmCamera = null;
          renderer.remember(game);
          return advanceReview(Math.round(ticks));
        },
        fireGun: (ticks = 6) => {
          fire = true;
          triggerDown = true;
          const r = advanceReview(1);
          triggerDown = false;
          fire = false;
          advanceReview(Math.max(0, ticks - 1));
          return r;
        },
        // The canvas as the next frame leaves it (no HUD), as a data URL.
        still: (type = "image/png", quality = 0.92) =>
          new Promise<string>((done) =>
            renderer.app.once("postrender", () => done(renderer.app.graphicsDevice.canvas.toDataURL(type, quality))),
          ),
        finish: () => recording?.stop(),
      },
    });
  if (coopReview)
    Object.assign(window, {
      sectorCoopReview: () =>
        !started
          ? null
          : {
              seat: game.localPlayerId,
              round: coopClient?.round,
              tick: game.tick,
              phase: game.phase,
              players: game.players.map(({ id, team, faction, x, z, yaw, hp, ammo, loadout, reloadAt }) => ({
                id,
                team,
                faction,
                x,
                z,
                yaw,
                hp,
                ammo,
                loadout,
                reloadAt,
              })),
              scores: game.scores,
              cover: game.map.destruction!.revision,
              map: game.map.id,
              craters: game.map.destruction!.craters.length,
              cuts: Object.keys(game.map.destruction!.cuts).length,
              tanks: game.tanks.list.length,
              offensive: game.offensive?.phase,
              frames: reviewFrames,
              paused,
              scoring: game.scoring,
              ctfFlags: game.ctf?.flags.length ?? 0,
              gestureHands: renderer.reviewGestureHands(),
              coopVoicesPlayed: audio?.stats.byKind.voice ?? 0,
              rallies: coopRallies,
              salutes: coopSalutes,
            },
    });
  menu(
    coopMode ? `${map.name} · co-op` : !mapTraits(map).testRange ? map.name : "Bellum Magnum",
    (coopMode
      ? `Two to four players fight side by side, each from their own desktop browser; more can join while a round runs. See Controls for “Hold the line!” and “On me.” `
      : "") +
      (training
        ? "Meet the training sergeant and follow the gold markers through ten field exercises. Walk the camp road between stations. Choose Free practice in the Training menu to explore the camp with your own kit."
        : ctfMode && !ctfOnly(map)
          ? `Capture the flag across the trench lines. Raid any of the enemy's three flags, carry it back to your support trench and defend your own. ${teamSize} soldiers per team · first to ${ctfRules.captureLimit} captures or eight minutes.${map.night ? " After dark you see about fifteen meters." : ""}`
          : mapBriefing(map, teamSize)),
    coopMode ? "Join squad" : "Begin operation",
    start,
    coopMode
      ? `${coopRoom && squadCode(coopRoom) ? `<p class="squad-code-line">Squad <b class="squad-code">${squadCode(coopRoom)}</b> · everyone in this squad sees the same name</p>` : ""}<p id="coop-status" role="status">${coopRoom && isSquadRoom(coopRoom) ? "Choose your kit, then press Join squad. Until someone joins, the squad isn't listed and nobody can find it." : "Choose your kit before joining."}</p><details class="training-settings coop-battlefields"><summary>Choose the battlefield · your teammate joins you there</summary>${battlefieldChoices()}</details>${modeChoice(chosenMap, gameMode, params)}`
      : training
        ? `<details class="training-settings"><summary>Choose another battlefield</summary>${battlefieldChoices()}</details>`
        : `${careerCounts ? recordCard(career, factionFor(map, "blue"), preferredFirstPerson) : ""}<h2 class="step-head" id="battlefields"><span class="step" aria-hidden="true"></span> Choose a battlefield</h2>${battlefieldChoices()}${modeChoice(chosenMap, gameMode, params)}<div class="brief"><h2 class="step-head"><span class="step" aria-hidden="true"></span> Read your orders</h2>${operationOrderHead(firstSoldier(), map, recordSeed)}<b>${orderHeadings.intention} / ${ctfMode ? "CAPTURE THE FLAG" : map.offensive ? "ATTACK AND DEFEND" : map.scoring === "domination" ? "DOMINATION" : map.scoring === "eliminations" ? "HOLD THE LINE" : "CAPTURE"}</b><p>${ctfMode ? ctfBrief({ map }) : map.offensive ? offensiveBrief(map) : map.scoring === "domination" ? `Capture flags ${map.sectors[0].id}–${map.sectors.at(-1)!.id}. Each uncontested flag earns one point every three seconds. Neutral flags take 15 seconds to capture alone; each extra soldier on the flag speeds it up, to twice as fast with five. Enemy flags must first be neutralized. Stay near the flag with a clear path to it. First to 300 points wins, or the higher score after eight minutes. Kills do not award team points.` : map.scoring === "eliminations" ? "Eliminate exposed enemies from the firing step. The trench floor hides you from opposing trenches. Near misses can drive bots into cover, opening a chance to advance." : "Hold sectors A, B, and C to earn points."}</p><b>${orderHeadings.method} / ENGAGE</b><p>${trained ? "You know the drill from training." : "New to the front? Training teaches every control in about ten minutes."} Controls lists every key.${map.terrain ? (map.id === "trenches" ? " Shoot and throw over the trench lip from the raised firing steps." : " Use ruined walls and sunken approaches for cover.") : ""}</p><b>${orderHeadings.administration} / SURVIVE</b><p>${map.sky ? "Press Q to open the floor plan. Stair towers at each end and amidships climb to the gallery and the top walk; the engine stations' stairs reach the gallery. Rails keep you aboard, and grenades break only crates." : map.artillery === false ? "Press Q to open the floor plan. Use the service passage or sunken yard to go around a blocked gallery. Grenades can break timber cover." : `Artillery: when the gold ARTILLERY READY banner shows, press ${keyLabel(settings.bindings.tactical)}, click a sector 15–70 m away and the shells land about 4 seconds later. Ready 10 seconds in, then once a minute, shared with your side.${gasMap(map) ? ` Press F on the map to fire ${gasAgent(map).shells.toLowerCase()} instead.` : ""}`}${map.navalGunfire ? ` ${factions[factionFor(map, map.navalGunfire.team)].name}'s guns are the warships offshore. They fire flat and cannot reach dead ground behind the ridges or down the gullies; those sectors are dimmed on the map.` : ""} Badly wounded, you go down and bleed: crawl, fire your pistol and wait for a comrade to bandage you, or hold ${keyLabel(settings.bindings.interact)} to give up. Hold it beside a downed comrade to save them. You redeploy three seconds after death.</p>${supportsTanks(map) ? `<b>${orderHeadings.tanks}</b><p>${tankBrief(keyLabel(settings.bindings.interact))}</p>` : ""}</div>`,
  );

  // The briefing is painted before the battlefield is built: building the
  // renderer takes seconds on big maps, and picking another map reloads the
  // page, so the new briefing would otherwise wait behind the whole scene.
  // Begin stays disabled until the renderer exists.
  // (A hidden tab gets no animation frames, so it goes ahead after a second.)
  await new Promise<void>((done) => {
    requestAnimationFrame(() => setTimeout(done));
    setTimeout(done, 1000);
  });
  // On a phone the briefing works by touch, but the battle needs a computer:
  // building it can exhaust a phone's memory, so wait for "Try anyway".
  if (touchVisit.notice) {
    markBattlefieldReady();
    await phoneBriefing();
  }
  // The battlefield is then built in short slices, so the briefing stays live
  // (scrolling, map cards, settings) while it loads. Begin shows the stage.
  // `renderer` is only set once it is whole: input handlers check for it.
  const building = new Renderer(document.querySelector("#game")!, map, activeQuality(), { deferBuild: true });
  const builtQuality = activeQuality();
  await building.buildGradually({
    onSlice: (stage) => showPreparing(stage),
    ...(params.has("loadTrace") ? { onSlowStep: (stage, ms) => console.info(`Slow battlefield step: ${stage} ${ms.toFixed(0)} ms`) } : {}),
  });
  renderer = building;
  markBattlefieldReady();
  // Render review frames must be whole: draws wait for their shaders in battle.
  if (renderReview || coopSmoke) renderer.patientInBattle = false;
  // Graphics changed while it was building.
  if (activeQuality() !== builtQuality) renderer.setQuality(activeQuality());
  // ?scatter=0 leaves out the near-camera ground scatter, for before/after looks and frame times.
  if (params.get("scatter") === "0") renderer.groundScatterOn = false;
  if (params.get("skyLife") === "0") renderer.skyLifeOn = false;
  if (params.get("botdebug") === "1" && !coopClient) botDebug = new BotDebugView(document.body);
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
        audio: () => (audio ? { ...structuredClone(audio.stats), bank: audio.bankStats ? { ...audio.bankStats } : undefined } : undefined),
        scene: () => ({
          soldiers: game.players.length,
          alive: game.players.filter((p) => p.hp > 0).length,
          tanks: game.tanks.list.length,
          drawables: renderer!.drawables().total,
        }),
      },
    });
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
  armPrimary();
  requestAnimationFrame(frame);
  // Build the bot navigation graph while the briefing is read rather than in
  // the Begin click; every match on this map then copies it.
  // Then compile the match's shaders on a stand-in deployment, so the first
  // frames after Begin don't stall on them.
  // Both run in short slices, so the briefing stays live. Begin, or a click
  // on another map card, stops them between slices; a match deployed first
  // builds what it still needs itself.
  const briefingOver = () => started || leavingForMap;
  const warmUp = function* () {
    if (!coopMode && (bots || training)) yield* prepareNavigationWork(map);
    if (renderReview || coopSmoke) return;
    const standIn = new Game(new WorldCollision(map), true, 30, 12345, undefined, {
      map,
      teamSize: training ? 4 : teamSize,
      humanPlayerIds: [0],
      humanTeam: playerSide(),
      ambientArtillery: false,
    });
    standIn.selectLoadout(standIn.players[0], chosenLoadout);
    standIn.players[0].command.firstPerson = true;
    yield "soldiers";
    yield* renderer.warmShadersWork(standIn);
    warmedUp = true;
    // The warm-up hides its stand-ins at the end of the next frame; the live
    // battle starts after that, taking them over.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (!briefingOver()) startShowcase();
      }),
    );
  };
  const runWarmUp = () => {
    if (briefingOver()) return;
    runSliced(warmUp(), { cancelled: briefingOver }).catch((error) => {
      if (!(error instanceof WorkCancelled)) console.warn("Shader warm-up skipped", error);
    });
  };
  "requestIdleCallback" in window ? requestIdleCallback(runWarmUp, { timeout: 2000 }) : setTimeout(runWarmUp, 500);
} catch (error) {
  menu(
    "Unable to initialize",
    "Bellum Magnum needs a desktop browser with WebGL 2, a keyboard and a mouse. " + String(error),
    "Reload",
    () => location.reload(),
  );
  console.error(error);
}
