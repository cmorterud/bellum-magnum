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
import { bestSplits, recordTrialTime, medalFor } from "../training-trial";
import { boardName } from "../soldier-name";
import { awardCourseGold, saveRecord } from "../career";
import { viewInsignia } from "../career-insignia";
import { courseGoldHTML } from "../career-ui";
import type { BoardReply } from "../training-leaderboard";
import type { RallyPoint } from "../coop/protocol";
import type { BasicKey } from "../basic-beat";
import { buttons } from "./buttons";
import { coopState } from "./coop-state";
import { scoped } from "../loadouts";
import { sighted } from "../player-view";
import { periscopeRaised } from "../periscope";
import { root, columns, el } from "./page-shell";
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
import { career, setCareer } from "./soldier";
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
// Basic training is over: the report card, and a posting to a first battle.
export function showBasicReport(session: TrainingSession, basic: BasicTraining) {
  const { basicReportHTML, recommendKit } = trainingPack!;
  setTrainingDebriefOpen(setPaused(true));
  setMouseCaptureNeeded(setMouseCapturePending(false));
  page.clear();
  if (document.pointerLockElement) document.exitPointerLock();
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
  again("basic-report-trial", () => session.restartCourse());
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
  const { LeaderboardClient, leaderboardPlayer, onlineBoardHTML, trainingCourseRevision, trialResultHTML } = trainingPack!;
  // The shared Training Grounds board lives on the co-op Worker.
  const leaderboard = new LeaderboardClient(coopEndpoint);
  setTrainingDebriefOpen(setPaused(true));
  setMouseCaptureNeeded(setMouseCapturePending(false));
  audio?.pause();
  page.clear();
  if (document.pointerLockElement) document.exitPointerLock();

  const title = session.completed === trainingStations.length ? "Training complete" : "Final exercise complete";
  if (session.completed === trainingStations.length) {
    markTrainingDone(browserStorage);
    setTrained(true);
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
        setCareer(award.record);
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
    <details class="training-settings"><summary>Pick a map</summary>${battlefieldChoices()}</details>
  </section>`;
  overlay.classList.remove("hidden");
  el("training-debrief-title").focus();
  el("training-debrief-trial").onclick = () => {
    session.restartCourse();
    page.start();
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
export function updateTrainingMarker() {
  if (!trainingPack) return;
  const course = shownCourse();
  basicView?.update(
    course,
    game,
    settings,
    started && !paused && !tacticalMap.open && !held("scoreboard") && !params.has("overview"),
    renderer.glasses > 0.5,
    basicKeyDown,
    (id) => shownName(game, game.players[id]),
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
      ? training
        ? trainingPack.trainingCue(training, game)
        : course && !course.done
          ? course.marker(game)
          : undefined
      : undefined;
  trainingMarker?.update(renderer, game, cue);
}
