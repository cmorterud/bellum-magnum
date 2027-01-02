// The battle on screen and what the page knows about it. Any module may read these; one that
// changes a value calls its setter, so a search for the setter finds every writer.
import { Spectator } from "../spectate";
import { RoundLedger, type RoundHonours } from "../round-honours";
import { GasAudio } from "../gas-ui";
import { EscapePause } from "../escape-pause";
import type { Renderer } from "../rendering";
import type { Game } from "../simulation";
import { CrouchToggle } from "../crouch";
import { SprintInput, loadControls } from "../controls";
import { saveStore } from "../save-store";
import { ArtilleryReadyWatch } from "../artillery-prompt";
import { BattleAudio } from "../battle-audio";
import type { PlaytestRecorder } from "../playtest";
import type { BotDebugView } from "../bot-debug";
import { columns, reinforcementTallyBox } from "./page-shell";
import { params, coopMode } from "./params";
import { page } from "./page";

export let tankHit: { kind: string; text: string; until: number } | undefined;
export const setTankHit = (value: typeof tankHit) => (tankHit = value);
// The comrade on screen while you wait, and a click towards the next or the last.
export const spectator = new Spectator();
export let spectateStep = 0;
export const setSpectateStep = (value: typeof spectateStep) => (spectateStep = value);
// What every soldier did this battle, for the honours at its end. Online the server keeps it.
export const roundLedger = new RoundLedger();
export let onlineHonours: RoundHonours | undefined;
export const setOnlineHonours = (value: typeof onlineHonours) => (onlineHonours = value);
export let periscopeNoticeUntil = 0;
export const setPeriscopeNoticeUntil = (value: typeof periscopeNoticeUntil) => (periscopeNoticeUntil = value);
// A gunner's box filled your pouches (src/ammo-box.ts).
export let resupplyNoticeUntil = 0,
  resupplyNoticeText = "";
export const setResupplyNoticeUntil = (value: typeof resupplyNoticeUntil) => (resupplyNoticeUntil = value);
export const setResupplyNoticeText = (value: typeof resupplyNoticeText) => (resupplyNoticeText = value);
export let identityNoticeUntil = 0,
  displayedIdentity = "";
export const setIdentityNoticeUntil = (value: typeof identityNoticeUntil) => (identityNoticeUntil = value);
export const setDisplayedIdentity = (value: typeof displayedIdentity) => (displayedIdentity = value);
export const gasAudio = new GasAudio(() => audio);
columns.news.before(reinforcementTallyBox);
export let displayedFeed = "";
export const setDisplayedFeed = (value: typeof displayedFeed) => (displayedFeed = value);
export let displayedScoreboard = "";
export const setDisplayedScoreboard = (value: typeof displayedScoreboard) => (displayedScoreboard = value);
export const escapePause = new EscapePause();
export let mouseCaptureNeeded = false,
  mouseCapturePending = false;
export const setMouseCaptureNeeded = (value: typeof mouseCaptureNeeded) => (mouseCaptureNeeded = value);
export const setMouseCapturePending = (value: typeof mouseCapturePending) => (mouseCapturePending = value);
export let renderer: Renderer,
  game: Game,
  paused = true,
  started = false,
  yaw = 0,
  pitch = 0,
  damageUntil = 0,
  last = 0,
  accumulator = 0,
  uiTime = 0;
export const setRenderer = (value: typeof renderer) => (renderer = value);
export const setGame = (value: typeof game) => (game = value);
export const setPaused = (value: typeof paused) => (paused = value);
export const setStarted = (value: typeof started) => (started = value);
/** No frame is worked out or drawn while the battlefield is being built afresh (battle-again.ts). */
export let framesHeld = false;
export const setFramesHeld = (value: boolean) => (framesHeld = value);
export const setYaw = (value: typeof yaw) => (yaw = value);
export const setPitch = (value: typeof pitch) => (pitch = value);
export const setDamageUntil = (value: typeof damageUntil) => (damageUntil = value);
export const setLast = (value: typeof last) => (last = value);
export const setAccumulator = (value: typeof accumulator) => (accumulator = value);
export const setUiTime = (value: typeof uiTime) => (uiTime = value);
export const keys = new Set<string>();
export const crouchInput = new CrouchToggle();
export const sprintInput = new SprintInput();
export let settings = loadControls(saveStore);
// Short text callouts from nearby friendly soldiers and enemy grenade warnings.
// When the ground last trembled under the player, before the mine.
export let mineTrembled = 0;
export const setMineTrembled = (value: typeof mineTrembled) => (mineTrembled = value);
export let callout = "",
  calloutUntil = 0;
export const setCallout = (value: typeof callout) => (callout = value);
export const setCalloutUntil = (value: typeof calloutUntil) => (calloutUntil = value);
export let artilleryNotice = "",
  artilleryNoticeUntil = 0;
export const setArtilleryNotice = (value: typeof artilleryNotice) => (artilleryNotice = value);
export const setArtilleryNoticeUntil = (value: typeof artilleryNoticeUntil) => (artilleryNoticeUntil = value);
// The ready banner and the banner for a strike on its way (src/artillery-prompt.ts).
export const artilleryWatch = new ArtilleryReadyWatch();
export let audio: BattleAudio | undefined;
export const setAudio = (value: typeof audio) => (audio = value);
/** The battle's sound, opened the first time a click allows it. */
export function openAudio(): BattleAudio {
  return (audio ??= new BattleAudio());
}
export let audioVolume = 0.65;
export const setAudioVolume = (value: typeof audioVolume) => (audioVolume = value);
export let cameraReactions = true;
export const setCameraReactions = (value: typeof cameraReactions) => (cameraReactions = value);
export let recording: PlaytestRecorder | undefined;
export const setRecording = (value: typeof recording) => (recording = value);
export let rawFrameMs = 0;
export const setRawFrameMs = (value: typeof rawFrameMs) => (rawFrameMs = value);
// ?botdebug=1 in a solo game: the bot debug map and decision log (src/bot-debug.ts).
export let botDebug: BotDebugView | undefined;
export const setBotDebug = (value: typeof botDebug) => (botDebug = value);
export let reviewFrames = 0;
export const setReviewFrames = (value: typeof reviewFrames) => (reviewFrames = value);
// The briefing's warm-up (route graph, shaders) has finished: `npm run profile` waits for it.
export let warmedUp = false;
export const setWarmedUp = (value: typeof warmedUp) => (warmedUp = value);
export let reviewManual = false;
export const setReviewManual = (value: typeof reviewManual) => (reviewManual = value);
// sectorRenderReview.film's still anchor (follow.fixed).
export let filmAnchor: { x: number; z: number } | null = null;
export const setFilmAnchor = (value: typeof filmAnchor) => (filmAnchor = value);
// The co-op room's mode this page plays (src/coop/protocol.ts CoopMode).
// A man under his parachute is turned to look back at what he has left, unless he looks elsewhere himself.
export let chuteLook = 0,
  chuteView = false,
  seated = -1;
export const setChuteLook = (value: typeof chuteLook) => (chuteLook = value);
export const setChuteView = (value: typeof chuteView) => (chuteView = value);
export const setSeated = (value: typeof seated) => (seated = value);
export let simWorker: import("../sim-worker/client").SimWorkerClient | undefined;
export const setSimWorker = (value: typeof simWorker) => (simWorker = value);
// The worker's battle is built and this page's copy holds its state.
export let simWorkerReady = false;
export const setSimWorkerReady = (value: typeof simWorkerReady) => (simWorkerReady = value);
// Ticks between the state drawn from and the worker's last applied.
export let simWorkerSpan = 1;
export const setSimWorkerSpan = (value: typeof simWorkerSpan) => (simWorkerSpan = value);
// Set once a worker has failed this page: every battle after runs on the page.
/** Why the simulation worker was given up; "" while it is well. */
export let simWorkerBroken = "";
export const setSimWorkerBroken = (value: typeof simWorkerBroken) => (simWorkerBroken = value);
export let trainingReset = false;
export const setTrainingReset = (value: typeof trainingReset) => (trainingReset = value);
export let trainingDebriefOpen = false;
export const setTrainingDebriefOpen = (value: typeof trainingDebriefOpen) => (trainingDebriefOpen = value);
// The mouse turned the view this recently: the prompt's mouse lights up.
export let lookedAt = 0;
export const setLookedAt = (value: typeof lookedAt) => (lookedAt = value);
export let preferredFirstPerson = params.has("view") ? params.get("view") === "first" : settings.firstPerson;
export const setPreferredFirstPerson = (value: typeof preferredFirstPerson) => (preferredFirstPerson = value);
// Picking another map loads a new page. Mark the card at once, so the choice
// shows while the next battlefield loads.
export let leavingForMap = false;
export const setLeavingForMap = (value: typeof leavingForMap) => (leavingForMap = value);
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
    page.leaveFor(query, "Now loading");
    return;
  }
  const choices = card.closest(".map-choice")!;
  choices.classList.add("switching");
  card.classList.add("loading");
  card.setAttribute("aria-busy", "true");
});
export let coopPredictedShots = 0;
export const setCoopPredictedShots = (value: typeof coopPredictedShots) => (coopPredictedShots = value);
