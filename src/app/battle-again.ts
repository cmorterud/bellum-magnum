// Another battle on the same battlefield: "Play again", "Try again" and Restart.
//
// The last battle dug up the ground and knocked down the walls, so the whole
// battlefield is built afresh. At the press in one go, that stopped the page
// for 0.8 to 1.5 s on players' computers (2027-01-01), longest on the big maps.
// So the loading cover goes up, and the building is done behind it in the same
// short slices as the first time.
import { runtimeMap } from "../destruction";
import { runSliced } from "../engine/sliced-work";
import { coverProgress, coverReady, raiseCover } from "../loading-cover";
import { pads } from "../pads";
import { phoneVisit } from "../phone-visit";
import { rebuildMapSteps } from "../render/battlefield";
import { coverCard } from "../site/card";
import { fieldById, modeOf } from "../site/catalogue";
import { makeBattleAhead, settleBattle, start } from "./battle-flow";
import { renderer, setFramesHeld, setStarted, started } from "./battle-state";
import { coveredFrame, coveredSliceMs, showBuilding } from "./loading";
import { map, pageCoopMode, training } from "./page-map";
import { coopMode, demo } from "./params";
import { fieldReports } from "./reports";

/** Nobody has to click for the mouse: he plays by touch or with a controller, or nobody plays. */
const handsFree = () => demo || phoneVisit.on || pads.active;
const mouseHeld = () => document.pointerLockElement === renderer.canvas;

let building = false;
/** Starts the battle again. Its page may call this twice: the second press changes nothing. */
export function startAgain() {
  if (building) return;
  const field = fieldById(map.id);
  // An exercise's ground is small, and a battle online is the room's to start.
  if (coopMode || training || !started || !field) return start();
  building = true;
  raiseCover(coverCard("Now loading", field, modeOf(field, pageCoopMode).id));
  performance.mark("load:again");
  // The press also takes the mouse, or the browser would want another one for it once the battle is ready.
  if (!handsFree() && !mouseHeld())
    try {
      const lock = renderer.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      lock?.catch?.(() => {});
    } catch {
      // The button on the cover asks for it instead.
    }
  settleBattle();
  setStarted(false);
  void buildAgain();
}

async function buildAgain() {
  const { app } = renderer,
    draws = app.autoRender;
  const go = () => {
    coverProgress(1, "Ready");
    setFramesHeld(false);
    app.autoRender = draws;
    building = false;
    start();
  };
  // Half a battlefield is never drawn.
  setFramesHeld(true);
  app.autoRender = false;
  try {
    await painted();
    const seen = new Set<string>(),
      slices = { budgetMs: coveredSliceMs, onSlice: (stage?: string) => showBuilding(stage, seen, 0, 0.9) };
    if (renderer.map.destruction?.revision) await runSliced(rebuildMapSteps(renderer, runtimeMap(map)), slices);
    performance.mark("load:built");
    await runSliced(makeBattleAhead(), slices);
    performance.mark("load:battle");
    setFramesHeld(false);
    await coveredFrame(600);
  } catch (error) {
    // start() builds what is missing in one go.
    console.error("The battlefield could not be built behind the cover", error);
    fieldReports.error(error, "again");
    return go();
  }
  // Esc gave the mouse back meanwhile, or he went to another tab.
  if (!document.hidden && (handsFree() || mouseHeld())) go();
  else coverReady("Start battle", go);
}

/** The cover is on screen before anything heavier starts. (A hidden tab gets no frames.) */
const painted = () =>
  new Promise<void>((done) => {
    requestAnimationFrame(() => requestAnimationFrame(() => done()));
    setTimeout(done, 1000);
  });
