// The Training Grounds' own page parts: lesson panels, sounds, report card and debrief.
import type { TrainingSession } from "../training";
import type { BasicTraining } from "../basic-training";
import type { BasicSound, DrillEvent } from "../basic-rules";
import type { ShownCourse } from "../coop/drill-view";
import { shownName } from "../soldier-names";
import { markTrainingDone } from "../onboarding";
import { countEvent, eventName } from "../analytics";
import { saveStore } from "../save-store";
import { playWhistle } from "../charge-audio";
import { trainingStations } from "../training-map";
import type { RallyPoint } from "../coop/protocol";
import type { BasicKey } from "../basic-beat";
import { buttons } from "./buttons";
import { coopState } from "./coop-state";
import { scoped } from "../loadouts";
import { sighted } from "../player-view";
import { periscopeRaised } from "../periscope";
import { root, columns, el } from "./page-shell";
import { boardName } from "../soldier-name";
import { awardCourseGold, saveRecord } from "../career";
import { viewInsignia } from "../career-insignia";
import { courseGoldHTML } from "../career-ui";
import { career, setCareer } from "./soldier";
import { browserStorage, coopEndpoint, params } from "./params";
import { drill, training, trainingPack } from "./page-map";
import {
  setTrainingDebriefOpen,
  setPaused,
  setMouseCaptureNeeded,
  setMouseCapturePending,
  audio,
  gasAudio,
  game,
  lookedAt,
  crouchInput,
  setPitch,
  setYaw,
  settings,
  started,
  paused,
  renderer,
} from "./battle-state";
import { sound, battlefield } from "./sounds";
import { setTrained, held, steer, padPlay, tacticalMap } from "./controls";
import { battlefieldChoices, loadoutStorageKey } from "./kit-choice";
import { page } from "./page";

/** Basic training as this page shows it: its own, or the one its squad's room runs. */
export const shownCourse = (): ShownCourse | undefined => training?.basic ?? coopState.drill;
root.classList.toggle("training-active", !!trainingPack);
root.classList.toggle("squad-camp", drill);
export const trainingOverlay = document.createElement("aside");
trainingOverlay.id = "training-lesson";
trainingOverlay.hidden = true;
export const trainingAction = document.createElement("aside");
trainingAction.id = "training-action";
trainingAction.hidden = true;
trainingAction.setAttribute("aria-live", "polite");
if (training) {
  root.append(trainingOverlay);
  columns.foot.prepend(trainingAction);
}
const trainingMarker = trainingPack && new trainingPack.TrainingMarker(root);
const basicView = trainingPack && new trainingPack.BasicTrainingView(root);
/** The shoot house's clock, sounds and result card (src/shoot-house-page.ts). */
export const shootHousePage =
  trainingPack &&
  new trainingPack.ShootHousePage({
    root,
    el,
    storage: browserStorage,
    endpoint: coopEndpoint,
    game: () => game,
    showing: onScreen,
    sound,
    whistle: () => audio && playWhistle(audio, null),
    face() {
      crouchInput.reset();
      setYaw(game.localPlayer.yaw);
      setPitch(game.localPlayer.pitch);
    },
    stop: stopForCard,
    start: () => page.start(),
    count: () => countEvent(eventName("training", "shoot-house")),
    gold() {
      const award = awardCourseGold(career);
      if (!award.unlocked) return "";
      setCareer(award.record);
      saveRecord(career, browserStorage);
      viewInsignia.crossedRifles = 1;
      return courseGoldHTML();
    },
    name: () => ({ text: boardName(career.name), seed: career.name }),
    battlefields: battlefieldChoices,
  });
// Any card at the camp stops the game and gives the mouse back.
function stopForCard() {
  setTrainingDebriefOpen(setPaused(true));
  setMouseCaptureNeeded(setMouseCapturePending(false));
  page.clear();
  if (document.pointerLockElement) document.exitPointerLock();
}
// Basic training is over: the report card, and a posting to a first battle.
export function showBasicReport(session: TrainingSession, basic: BasicTraining) {
  const { basicReportHTML, recommendKit } = trainingPack!;
  stopForCard();
  passBasic();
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
      page.start();
    };
  };
  again("basic-report-again", () => session.startBasic());
  again("basic-report-trial", () => session.startShoot());
  again("basic-report-practice", () => {
    session.practice = true;
    session.lesson = 0;
  });
}
/** Basic training is passed, here or with a squad: no more "learn to play" on the menus. */
export function passBasic() {
  markTrainingDone(browserStorage);
  setTrained(true);
  countEvent(eventName("training", drill ? "basic-squad-passed" : "basic-passed"));
}
/** The course put him somewhere else: he looks the way it stood him. */
export function placeRecruit(at: { yaw: number; pitch?: number }) {
  crouchInput.reset();
  setYaw(at.yaw);
  setPitch(at.pitch ?? 0);
}
/** What the squad's room says of the course: a noise, or a recruit stood somewhere else. */
export function hearDrill(e: DrillEvent) {
  if (e.to !== undefined && e.to !== game.localPlayerId) return;
  if (e.cue === "placed") placeRecruit({ yaw: e.yaw ?? game.localPlayer.yaw });
  else playBasicSounds([{ cue: e.cue }]);
}
// The noises Basic training asked for this tick.
export function playBasicSounds(sounds: { cue: BasicSound }[]) {
  for (const { cue } of sounds) {
    if (cue === "step") sound(988, 0.1, 0.045);
    else if (cue === "act") [659, 880].forEach((f, i) => setTimeout(() => sound(f, 0.14, 0.045), i * 130));
    else if (cue === "raise") sound(210, 0.05, 0.05);
    else if (cue === "fell") [340, 170].forEach((f, i) => setTimeout(() => sound(f, 0.05, 0.07), i * 55));
    else if (cue === "tock") sound(620, 0.03, 0.03);
    else if (cue === "whistle") audio && playWhistle(audio, null);
    else if (cue === "alarm") gasAudio.gong(1);
    else battlefield.coopVoice(game, trainingPack!.sergeantId, "on-me");
  }
}
export function showTrainingDebrief(session: TrainingSession) {
  audio?.pause();
  stopForCard();
  const title = session.completed === trainingStations.length ? "Training complete" : "Final exercise complete";
  if (session.completed === trainingStations.length) {
    markTrainingDone(browserStorage);
    setTrained(true);
  }
  const overlay = el("menu");
  overlay.innerHTML = `<section class="panel training-debrief" aria-labelledby="training-debrief-title">
    <h1 id="training-debrief-title" tabindex="-1">${title}</h1>
    <p>Flag C secured. ${session.completed} of ${trainingStations.length} exercises completed. Now see how quick you are: the shoot house is one run against the clock.</p>
    <div class="training-actions">
      <button id="training-debrief-trial">Run the shoot house</button>
      <button id="training-debrief-replay" class="secondary">Replay final exercise</button>
      <button id="training-debrief-practice" class="secondary">Free Practice</button>
    </div>
    <details class="training-settings"><summary>Pick a map</summary>${battlefieldChoices()}</details>
  </section>`;
  overlay.classList.remove("hidden");
  el("training-debrief-title").focus();
  el("training-debrief-trial").onclick = () => {
    session.startShoot();
    page.start();
  };
  el("training-debrief-replay").onclick = () => {
    session.select(session.lesson, true);
    page.start();
  };
  el("training-debrief-practice").onclick = () => {
    session.practice = true;
    session.select(0);
    page.start();
  };
}

// The sergeant's beckon, drawn as a co-op player's regroup call is.
export function sergeantCalls() {
  const course = shownCourse();
  if (!course) return drill ? coopState.rallies : undefined;
  const calls: (RallyPoint | null)[] = drill ? [...coopState.rallies] : [],
    { sergeantId } = trainingPack!,
    at = game.players[sergeantId];
  calls[sergeantId] = { at: { x: at.x, y: at.y, z: at.z }, tick: course.beckonAt, beckon: true };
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
function onScreen() {
  return started && !paused && !tacticalMap.open && !held("scoreboard") && !params.has("overview");
}
export function updateTrainingMarker() {
  if (!trainingPack) return;
  if (training) shootHousePage?.draw(training.shoot);
  const course = shownCourse();
  basicView?.update(course, game, settings, onScreen(), renderer.glasses > 0.5, basicKeyDown, (id) => shownName(game, game.players[id]));
  const p = game.localPlayer;
  const cue =
    !paused &&
    !held("scoreboard") &&
    !tacticalMap.open &&
    p.hp > 0 &&
    !params.has("overview") &&
    !(scoped(p) && sighted(p, game.tick, true)) &&
    !periscopeRaised(p)
      ? training
        ? trainingPack.trainingCue(training, game)
        : course && !course.done
          ? course.marker(game)
          : undefined
      : undefined;
  trainingMarker?.update(renderer, game, cue);
}
