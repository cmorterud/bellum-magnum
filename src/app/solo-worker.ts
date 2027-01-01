// A solo battle run in a worker, with this page's copy fed from it.
import { battleSeconds } from "../battle-length";
import { blenderShown } from "../model-files";
import { resumeFor } from "./mission-resume";
import { isCoopMap } from "../coop/protocol";
import { battlePerformance } from "../engine/battle-performance";
import { coopMode, params, renderReview, autoplay, bots, duration } from "./params";
import { map, training, editorPatches, pageCoopMode, teamSize, allJobs } from "./page-map";
import {
  simWorker,
  setSimWorker,
  setSimWorkerReady,
  simWorkerBroken,
  game,
  setSimWorkerBroken,
  started,
  simWorkerReady,
  renderer,
  setSimWorkerSpan,
} from "./battle-state";
import { playerSide } from "./soldier";
import { difficulty, tanksOn, rainOn, chosenLoadout, chosenMasteries } from "./kit-choice";
import { fieldReports } from "./reports";
import { page } from "./page";
import { spawnRoutes } from "../spawn-front";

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
    ? await import("../sim-worker/client")
    : undefined;
spawnRoutes.checked = !simWorkers && !coopMode;
// Solo battles step by half ticks too, for 60 a second as online (?solohz=30: whole ticks). An
// autoplaying soldier is a bot, and bots act on whole ticks.
const soloStepTicks = params.get("solohz") === "30" || autoplay ? 1 : 0.5;
// What this battle's chances are drawn from. A mission sets its guards afresh each time it is played.
export let battleSeed = 12345;
export const drawBattleSeed = () =>
  (battleSeed = map.mission && !renderReview && !params.has("playtest") ? 1 + Math.floor(Math.random() * 1e6) : 12345);
// The first battle's worker starts with the page, and lays out the battlefield while the page builds its own.
let early: import("../sim-worker/client").SimWorkerClient | undefined;
if (simWorkers && isCoopMap(map.id))
  try {
    early = new simWorkers.SimWorkerClient();
    early.prepare(map.id, pageCoopMode, allJobs);
  } catch {
    // startSimWorker tries again, and says so.
  }
// Ticks sent ahead of the last the page has drawn: past this the battle waits for the worker.
export const simWorkerAhead = 4;
// The battle just built on the page, built again in the worker that will run it.
export function startSimWorker() {
  simWorker?.dispose();
  setSimWorker(undefined);
  setSimWorkerReady(false);
  if (!simWorkers || simWorkerBroken || !isCoopMap(map.id)) return;
  let client: import("../sim-worker/client").SimWorkerClient;
  try {
    client = early ?? new simWorkers.SimWorkerClient();
    early = undefined;
  } catch (error) {
    console.warn("No simulation worker; the battle runs on the page", error);
    spawnRoutes.checked = true;
    return;
  }
  const battle = game;
  setSimWorker(client);
  void client
    .start({
      map: map.id,
      mode: pageCoopMode,
      allJobs,
      bots,
      durationTicks: Math.round((Number.isFinite(duration) && duration > 0 ? duration : battleSeconds(map)) * 30),
      seed: battleSeed,
      botSettings: { difficulty },
      teamSize,
      humanPlayerIds: autoplay && !map.mission ? [] : [0],
      humanTeam: playerSide(),
      greenSide: game.greenSide,
      noBotGasTicks: game.noBotGasTicks,
      tanks: tanksOn,
      rain: rainOn,
      zeroHour: params.get("zerohour") !== "0",
      scenes: params.get("scenes") !== "0",
      lulls: params.get("lulls") !== "0",
      presetWalls: blenderShown("walls"),
      standTo: game.standTo,
      closingTicks: game.closingTicks,
      missionFrom: map.mission && resumeFor(difficulty),
      loadout: chosenLoadout,
      masteries: chosenMasteries,
      tank: params.get("tank") === "1" && !autoplay,
      navigationMs: navigationFrameMs,
      stepTicks: soloStepTicks,
    })
    .then((ready) => {
      if (simWorker !== client || game !== battle) return;
      if (typeof ready === "string") {
        console.warn(`The simulation worker can't run this battle (${ready}); it runs on the page`);
        client.dispose();
        setSimWorker(undefined);
        spawnRoutes.checked = true;
        return;
      }
      simWorkers.applySimResult(game, ready);
      setSimWorkerReady(true);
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
  setSimWorkerBroken(trouble);
  spawnRoutes.checked = true;
  simWorker.dispose();
  setSimWorker(undefined);
  setSimWorkerReady(false);
  // After this frame, which still holds the old battle's soldiers.
  queueMicrotask(() => {
    if (!started || game.phase === "ended") return;
    if (game.phase === "playing") return page.start();
    // Already won or lost: only the results are still to come.
    game.phase = "ended";
    game.events = [{ type: "end", winner: game.winner, id: game.sequence + 1, tick: game.tick }];
    page.settleTick();
  });
}
// The worker's batches the screen has come to, applied to this page's copy as a tick of its own is.
export function applySimWorker(dt: number) {
  checkSimWorker(performance.now());
  if (!simWorker || !simWorkerReady || !simWorkers) return;
  simWorker.playout.advance(dt);
  for (let result = simWorker.next(game.tick); result; result = simWorker.next(game.tick)) {
    renderer.remember(game);
    setSimWorkerSpan(result.tick - game.tick);
    const simStart = battlePerformance.begin();
    simWorkers.applySimResult(game, result);
    battlePerformance.end("simulation", simStart);
    page.settleTick();
  }
}
// At most this many simulation ticks run in one frame, and navigation
// rebuilds after explosions get this many milliseconds of each frame.
export const maxCatchUpTicks = 2,
  navigationFrameMs = 3;
