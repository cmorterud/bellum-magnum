// Starting, pausing and resuming a battle, and capturing the mouse for it.
import { blenderShown } from "../model-files";
import { fetchPresetShapes } from "./preset-shapes";
import { closeRules } from "../battle-close";
import { battleSeconds } from "../battle-length";
import { hitFeel } from "./hit-feel";
import type { ArtilleryBanner } from "../artillery-prompt";
import { buttons } from "./buttons";
import { closePause, pausePage } from "./pause-page";
import { pads } from "../pads";
import { phoneVisit } from "../phone-visit";
import type { TrainingArrival } from "../training";
import { saveStore, saveKeys } from "../save-store";
import { settleOpenBattle, saveRecord } from "../career";
import { battlePerformance } from "../engine/battle-performance";
import { Game } from "../simulation";
import { ListenedCollision } from "../collision-world";
import type { Work } from "../engine/sliced-work";
import { standToSeconds } from "../match-intro";
import { firstVisit } from "../first-visit";
import { gasHeldFor, greenEnemy } from "../green-enemy";
import { stillNew } from "../newcomer";
import { enemyOf } from "../team-colors";
import { TallyReporter } from "../war-tally";
import { soldierIdentity } from "../soldier-record";
import { prepareNavigation } from "../navigation";
import { warmTankRoutes } from "../tanks";
import { rainIntensity } from "../weather";
import { mapSpace } from "../gun-voices";
import { shotVoice } from "../weapon-sound";
import { factionFor } from "../loadouts";
import { PlaytestRecorder } from "../playtest";
import { liftCover } from "../loading-cover";
import { coopState } from "./coop-state";
import { netProfile } from "./coop-page";
import { idle } from "../command";
import {
  flagNotice,
  reinforcementNotice,
  firstBattle,
  el,
  combatFeedback,
  tankHits,
  ctfAnnouncer,
  jobNotices,
  reinforcementNotices,
  offensiveNotices,
  valourView,
} from "./page-shell";
import { takeLook } from "./gunner-seat";
import { clipKeeper } from "./clip-keeper";
import { demo, coopMode, browserStorage, bots, duration, autoplay, params, renderReview } from "./params";
import { training, map, teamSize, headquarters } from "./page-map";
import {
  keys,
  sprintInput,
  renderer,
  setPaused,
  setLast,
  setAccumulator,
  setMouseCapturePending,
  trainingDebriefOpen,
  mouseCaptureNeeded,
  paused,
  mouseCapturePending,
  trainingReset,
  started,
  setTrainingReset,
  openAudio,
  audioVolume,
  settings,
  setMouseCaptureNeeded,
  setTrainingDebriefOpen,
  recording,
  setRecording,
  setGame,
  game,
  setSeated,
  chuteView,
  setPreferredFirstPerson,
  setChuteView,
  setIdentityNoticeUntil,
  simWorker,
  roundLedger,
  setOnlineHonours,
  setTankHit,
  setDisplayedScoreboard,
  setYaw,
  setPitch,
  setStarted,
  setDamageUntil,
  setArtilleryNotice,
  setArtilleryNoticeUntil,
  artilleryWatch,
  setCallout,
  setCalloutUntil,
  crouchInput,
  escapePause,
  audio,
  yaw,
  pitch,
  preferredFirstPerson,
} from "./battle-state";
import { battlefield, scored, sound } from "./sounds";
import { tacticalMap, controlsPanel } from "./controls";
import {
  careerCounts,
  serviceCounts,
  career,
  setCareer,
  playerSide,
  finishEntry,
  setLives,
  recordSeed,
  setMatchSerial,
  matchSerial,
  careerRank,
  ownName,
  setWoundedThisMatch,
  setTeamworkThisMatch,
  wearEarnedKit,
  setBattleStartTick,
  setOpenBattleNoted,
} from "./soldier";
import { difficulty, tanksOn, rainOn, chosenLoadout, chosenMasteries } from "./kit-choice";
import {
  tallyReporter,
  setTallyReporter,
  tallyReports,
  warOffice,
  setTallyAdded,
  countStart,
  fieldReports,
  playingBeacon,
  beginMinutes,
  battleNotes,
} from "./reports";
import { resumeFor } from "./mission-resume";
import { introWanted, introShort, beginIntro } from "./intro";
import { drawBattleSeed, startSimWorker } from "./solo-worker";
import { page } from "./page";

export let nextChargeBreath = 0;
export const setNextChargeBreath = (value: typeof nextChargeBreath) => (nextChargeBreath = value);
let shownBannerKey = "";
export function showArtilleryBanner(banner: ArtilleryBanner | null) {
  const key = banner ? `${banner.tone}|${banner.title}|${banner.detail}|${banner.key ?? ""}` : "";
  const box = el("artillery-banner");
  if (banner?.bearing !== undefined) box.style.setProperty("--bearing", `${banner.bearing.toFixed(2)}rad`);
  if (key === shownBannerKey) return;
  // Restart the entrance only when a new kind of banner goes up.
  const fresh = !shownBannerKey || shownBannerKey.split("|")[0] !== banner?.tone;
  shownBannerKey = key;
  box.hidden = !banner;
  if (!banner) return;
  // The column shows its first two: men on their way back, or a job, must not hide what he has earned.
  if (banner.first) reinforcementNotice.before(box);
  else flagNotice.after(box);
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
  if (banner.key) {
    box.classList.add("with-key");
    const key = document.createElement("kbd");
    key.textContent = banner.key;
    box.prepend(key);
  }
}
export function clear() {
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
  buttons.placingGun = buttons.pendingValour = buttons.pendingInteract = false;
  buttons.building = undefined;
  buttons.pendingRedeploy = false;
  buttons.pendingSalute = false;
  buttons.pendingRally = false;
  if (renderer) renderer.artilleryPreview = null;
}
export function unpause() {
  controlsPanel.close();
  closePause();
  if (paused) netProfile?.mark("resumed");
  setPaused(false);
  setLast(performance.now());
  setAccumulator(0);
  el("menu").classList.add("hidden");
}
// Phones and some embedded browsers have no Pointer Lock API at all.
const pointerLockSupported = "requestPointerLock" in Element.prototype;
export function mouseCaptureFailed() {
  netProfile?.mark("mouse refused");
  setMouseCapturePending(false);
  if (trainingDebriefOpen) return;
  // Escape resumes immediately. A denied recapture must not pause it again;
  // wait for another fresh gameplay key/click instead of retrying on a timer.
  if (mouseCaptureNeeded && !paused) return;
  pause();
  const note = el("menu").querySelector("p")!;
  note.classList.add("trouble");
  note.textContent = pointerLockSupported
    ? "Mouse capture was denied. Click Resume to retry."
    : "This browser can't capture the mouse, so Bellum Magnum can't be played here. Open it in a desktop browser with a keyboard and mouse.";
}
export function captureMouse() {
  if (mouseCapturePending) return;
  setMouseCapturePending(true);
  netProfile?.mark("mouse asked for");
  try {
    const request = renderer.canvas.requestPointerLock();
    if (request) void request.catch(mouseCaptureFailed);
  } catch {
    mouseCaptureFailed();
  }
}
export function resume(fromEscape = false) {
  if (trainingReset && started) {
    setTrainingReset(false);
    start();
    return;
  }
  const mixer = openAudio();
  mixer.volume(audioVolume);
  mixer.mix({ battle: settings.battleVolume, ambience: settings.ambienceVolume, music: settings.musicVolume });
  mixer.resume();
  // A controller plays without the mouse; a click on the battlefield still takes it. A phone has none to take.
  if (demo || fromEscape || pads.active || phoneVisit.on) {
    setMouseCaptureNeeded(!demo && !phoneVisit.on && !(pads.active && document.pointerLockElement === renderer.canvas));
    unpause();
    return;
  }
  setMouseCaptureNeeded(false);
  if (document.pointerLockElement === renderer.canvas) unpause();
  else captureMouse();
}
const battleLevel = () => (training?.basic ? { difficulty: "recruit" as const } : training ? undefined : { difficulty });
/** All that a battle is made with, as it stands now. */
const battleChoices = () => {
  const missionFrom = map.mission && resumeFor(difficulty);
  return {
    teamSize: training ? training.teamSize : teamSize,
    humanPlayerIds: autoplay && !training && !map.mission ? [] : [0],
    humanTeam: playerSide(),
    greenSide: careerCounts && !autoplay && greenEnemy(map, career, difficulty) ? enemyOf(playerSide()) : undefined,
    noBotGasTicks: careerCounts && !autoplay ? gasHeldFor(map, career, difficulty) : 0,
    ambientArtillery: training ? false : undefined,
    tanks: training ? training.tanks : tanksOn,
    rain: !training && rainOn,
    zeroHour: params.get("zerohour") !== "0",
    scenes: params.get("scenes") !== "0",
    lulls: params.get("lulls") !== "0",
    presetWalls: blenderShown("walls"),
    missionFrom,
    // They have seen the ground: straight back into it.
    standTo: introWanted() && !missionFrom ? standToSeconds(map, introShort()) * 30 : 0,
    // Scripted reviews assert deaths; the wounded/stretcher hooks set downs by hand.
    wounds: renderReview ? false : undefined,
  };
};
function newBattle() {
  if (blenderShown("walls")) void fetchPresetShapes(renderer);
  const battle = new Game(
    new ListenedCollision(map, [renderer]),
    training ? true : bots,
    Math.round((Number.isFinite(duration) && duration > 0 ? duration : battleSeconds(map)) * 30),
    drawBattleSeed(),
    battleLevel(),
    { map, ...battleChoices() },
  );
  battle.selectMasteries(battle.localPlayer, chosenMasteries);
  battle.selectLoadout(battle.localPlayer, chosenLoadout);
  // Reviews and exercises end as soon as they are decided.
  if (!training && !renderReview) battle.closingTicks = closeRules.ticks;
  return battle;
}
// The battle made while the loading cover is still up, and what it was made with.
let ahead: { game: Game; made: string } | undefined;
const madeWith = () => JSON.stringify([battleChoices(), battleLevel(), chosenLoadout, chosenMasteries]);
/**
 * Behind the loading cover: makes the battle the start button will open, on
 * the page and in its worker, so the click has little left to do but lift the
 * cover. start() makes another if anything was chosen differently meanwhile.
 */
export function* makeBattleAhead(): Work {
  if (coopMode || training || started) return;
  const made = madeWith(),
    battle = newBattle();
  setGame(battle);
  startSimWorker();
  yield "soldiers";
  wearEarnedKit(battle.localPlayerId);
  openAudio();
  yield "soldiers";
  yield* renderer.resetSteps(battle);
  yield "soldiers";
  // Drawn once from his eyes: what a first frame has to make is made now.
  renderer.draw(battle, 1, 0);
  ahead = { game: battle, made };
}
function takeAhead() {
  const waiting = ahead;
  ahead = undefined;
  return !!waiting && waiting.game === game && waiting.made === madeWith();
}
/** Redeploying mid-battle leaves that battle: it goes on the record first. */
export function settleBattle() {
  finishEntry();
  if (!serviceCounts) return;
  const settled = settleOpenBattle(career, browserStorage);
  if (settled === career) return;
  setCareer(settled);
  saveRecord(career, browserStorage);
}
export function start(arrival?: TrainingArrival) {
  if (coopMode) {
    page.joinCoop();
    return;
  }
  if (!training && !coopMode && !demo)
    try {
      saveStore.setItem(saveKeys.lastMap, map.id);
    } catch {
      /* the next visit opens the default */
    }
  settleBattle();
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
  setTrainingReset(false);
  setTrainingDebriefOpen(false);
  recording?.dispose();
  setRecording(undefined);
  const waiting = takeAhead();
  if (!waiting) {
    setGame(newBattle());
    startSimWorker();
  }
  training?.begin(game, arrival);
  tallyReporter?.flush(performance.now());
  setTallyReporter(tallyReports ? new TallyReporter((batch) => warOffice.send(batch), performance.now()) : undefined);
  setTallyAdded(undefined);
  countStart();
  presentMatch(operationStart, walkingKeys, waiting);
}
export function presentMatch(operationStart: number | undefined, walkingKeys: readonly string[], drawn = false) {
  setLives(
    training
      ? []
      : [soldierIdentity(map, game.localPlayer.team, recordSeed + (setMatchSerial(matchSerial + 1) - 1), 0, careerRank(), ownName())],
  );
  setSeated(-1);
  // Nothing of a turn at the gun that the last battle's end cut short.
  takeLook();
  if (chuteView) setPreferredFirstPerson(settings.firstPerson);
  setChuteView(false);
  beginIntro();
  setWoundedThisMatch(false);
  setTeamworkThisMatch({ revives: 0, dressings: 0 });
  wearEarnedKit(game.localPlayerId);
  setBattleStartTick(game.tick);
  setOpenBattleNoted(-Infinity);
  setIdentityNoticeUntil(game.tick + 150);
  if (!coopMode && !simWorker && (bots || training)) {
    prepareNavigation(game.map);
    warmTankRoutes(game);
  }
  // Made behind the loading cover: its soldiers stand there already.
  if (!drawn) renderer.reset(game);
  battlefield.reset(game);
  combatFeedback.reset();
  firstBattle.begin(serviceCounts && !map.mission && stillNew(career), phoneVisit.on);
  firstVisit.begin(serviceCounts, career);
  roundLedger.reset();
  setOnlineHonours(undefined);
  tankHits.reset();
  setTankHit(undefined);
  ctfAnnouncer.reset();
  reinforcementNotices.reset();
  jobNotices.reset();
  offensiveNotices.reset();
  setDisplayedScoreboard("");
  el("scoreboard").replaceChildren();
  const mixer = openAudio();
  mixer.reset();
  mixer.volume(audioVolume);
  mixer.mix({ battle: settings.battleVolume, ambience: settings.ambienceVolume, music: settings.musicVolume });
  mixer.rain(game.rain, rainIntensity(0));
  // The weapon sound bank renders in a worker: the battle's own guns first.
  {
    const own = game.localPlayer.weaponId,
      ids = [own, ...game.players.map((q) => q.weaponId)];
    void mixer.prepare(
      mapSpace(game.map),
      [...new Set(ids)],
      [...new Set(ids.map((id) => Number(shotVoice(id).toFixed(2))))],
      scored() ? factionFor(game.map, game.localPlayer.team) : undefined,
    );
  }
  if (!coopMode && params.has("playtest"))
    setRecording(
      new PlaytestRecorder(
        renderer.canvas,
        // The render review ends its own recording with finish(). A wall-clock limit
        // there would publish the log early whenever a slow renderer took its time.
        renderReview ? Infinity : Math.max(5, Math.min(120, Number(params.get("clip") ?? 60) || 60)),
        params.get("video") !== "0",
        mixer.capture.stream,
      ),
    );
  setYaw(game.localPlayer.yaw);
  setPitch(game.localPlayer.pitch);
  battlePerformance.reset(operationStart);
  setStarted(true);
  if (!training) clipKeeper.begin(renderer.app, renderer.canvas, mixer, () => started && !paused);
  fieldReports.beginBattle();
  playingBeacon.begin();
  beginMinutes(performance.now());
  battleNotes?.begin(game);
  setDamageUntil(0);
  hitFeel.reset();
  setArtilleryNotice("");
  setArtilleryNoticeUntil(0);
  artilleryWatch.reset();
  valourView.reset();
  showArtilleryBanner(null);
  setCallout("");
  setCalloutUntil(0);
  crouchInput.reset();
  clear();
  for (const key of walkingKeys) keys.add(key);
  resume(coopMode);
  sound(500, 0.3);
  liftCover();
}
export function pause() {
  if (trainingDebriefOpen) return;
  if (!paused) netProfile?.mark("menu opened");
  escapePause.paused(performance.now());
  setMouseCaptureNeeded(setMouseCapturePending(false));
  setPaused(true);
  audio?.pause();
  clear();
  setAccumulator(0);
  if (!started || game.phase === "ended") return;
  if (coopMode) {
    coopState.client?.input({
      ...idle(),
      yaw,
      pitch,
      crouch: game.localPlayer.crouched,
      prone: game.localPlayer.prone,
      firstPerson: preferredFirstPerson,
    });
  }
  pausePage(page.pauseHost());
}
export const headquartersLink = () =>
  `<a class="secondary headquarters-link" id="headquarters" href="${headquarters()}">Back to home page</a>`;

Object.assign(page, { clear, start });
