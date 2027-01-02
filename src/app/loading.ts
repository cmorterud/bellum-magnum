// While the battlefield is built: the stages shown, the phone notice and the way in.
import type * as pc from "playcanvas";
import { ahead } from "../ahead";
import { coverProgress, coverReady } from "../loading-cover";
import { paintHudSample } from "../hud-sample";
import { comicLook } from "../art-look";
import { weaponPictures } from "../kit-render";
import { phoneNoticeHTML, bindPhoneNotice } from "../device-gate";
import { phoneVisit } from "../phone-visit";
import { pads } from "../pads";
import { beginOwnPrograms, madeForOneOnly, makeProgramsAhead } from "../programs-ahead";
import { coopState } from "./coop-state";
import { battleSidebar, el, minimap } from "./page-shell";
import { coopMode, autoJoin, drawingOff, renderReview } from "./params";
import { game, renderer, started, setLeavingForMap } from "./battle-state";
import { activeQuality } from "./graphics-choice";
import { runSliced, WorkCancelled } from "../engine/sliced-work";
import { timeInSight } from "../time-in-sight";
import { onUnlessOff } from "../visual-switches";
import { training } from "./page-map";
import { start } from "./battle-flow";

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
  batches: "putting the map together",
  soldiers: "adding the soldiers",
};
const stagesSeen = new Set<string>();
/** What is being built, said on the loading cover; the building is `share` of the whole wait, after `before` of it. */
export function showBuilding(stage: string | undefined, seen: Set<string>, before: number, share: number) {
  if (stage) seen.add(stage);
  const doing = preparingStages[stage ?? ""];
  coverProgress(before + (share * Math.min(seen.size, 18)) / 18, doing && `${doing[0].toUpperCase()}${doing.slice(1)}`);
}
export function showPreparing(stage: string | undefined) {
  showBuilding(stage, stagesSeen, 0.15, 0.3);
  const primary = document.getElementById("primary") as HTMLButtonElement | null;
  if (!primary?.dataset.label) return;
  const text = `Loading the map · ${preparingStages[stage ?? ""] ?? "loading"}…`;
  if (primary.textContent !== text) primary.textContent = text;
}
// A phone's briefing: the notice under the hero, and the deploy button shares
// the link instead. Resolves when the player taps "Try anyway".
export async function phoneBriefing() {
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
    primary.textContent = "Loading the map…";
  }
  primary.onclick = action;
}
export const escapeText = (text: string) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
// Behind the loading cover: work done per slice, and the longest the battle
// waits for its shaders.
export const coveredSliceMs = 34,
  coveredWarmUpMs = 12_000;
/**
 * The same in Firefox, which makes one shader after another, and shows no new picture meanwhile: what is left over
 * would stop the battle as it begins (5 to 14 s of it, 2026-12-31). A battlefield's take 11 to 20 s there.
 *
 * And on a phone: most iPhones need 4 to 15 s, and the three phones that had not done after twelve began their battle
 * with a picture that stood still for 3, 5 and 19 s (week to 2027-01-01). None that had done froze as it began.
 */
const slowlyMs = 40_000;
const warmUpMs = () => (renderer.quiet?.tells === false || phoneVisit.on ? slowlyMs : coveredWarmUpMs);
/** Longest the training briefing's button waits for the same. */
const trainingWarmUpMs = 6000;
/** How the battlefield is built behind the cover. The driver begins on its shaders beside it, now that the page has its own graphics: the page would wait behind them for that. */
export function coveredBuild(map: string, device: pc.GraphicsDevice) {
  const quality = activeQuality();
  // (The list holds what the poster look is drawn with.)
  if (!drawingOff && !renderReview && !comicLook()) {
    // ?earlyprograms=0 leaves them to the engine: `npm run programs` records what it asks for.
    if (madeForOneOnly(device)) {
      if (onUnlessOff("earlyprograms")) void beginOwnPrograms(device, map, quality);
    }
    // Not at Low: a computer that needs it has no processor to spare beside the build, and its button came 0.4 to
    // 1.0 s later for it. Behind the website they are being made already (src/site/draw-ahead.ts).
    else if (quality !== "low" && !ahead.waiting) makeProgramsAhead(map, quality);
  }
  return { budgetMs: coveredSliceMs };
}
// The player waits from here on: the rest of the machine joins in.
if (ahead.waiting) void ahead.played.then(() => renderer?.surfaceBaker?.hasten());
let undrawn = false;
/** Nothing shows through the cover: until the battle, only the frames `coveredFrame` asks for are drawn. */
export function drawNothingCovered() {
  renderer.app.autoRender = false;
  renderer.gathersShaders = !!renderer.quiet;
  if (renderer.quiet) renderer.quiet.holding = true;
  undrawn = true;
}
/** One frame drawn behind the cover, and every shader it asked for made ready, if the driver has them within `patienceMs`. */
export async function coveredFrame(patienceMs = 5000) {
  // A hidden tab gets no frames.
  if (document.hidden) return;
  renderer.app.renderNextFrame = true;
  await new Promise<void>((done) => {
    renderer.app.once("frameend", () => requestAnimationFrame(() => done()));
    // None comes while the tab is hidden, or the browser has taken the graphics card away.
    setTimeout(done, 5000);
  });
  // One the driver never finishes compiles in the battle.
  const until = performance.now() + patienceMs;
  if (renderer.quiet)
    await runSliced(renderer.quiet.settle(), { budgetMs: coveredSliceMs, cancelled: () => performance.now() > until }).catch((error) => {
      if (!(error instanceof WorkCancelled)) throw error;
    });
}
/**
 * What his eyes meet first, `spent` ms into the warm-up: it asks for a few shaders more, and those for one more frame. A
 * slow driver has them for the battle: a Chromebook's kept its button 7 s for them (2026-12-30).
 */
export async function coveredView(spent: number) {
  const until = ahead.waiting ? Infinity : performance.now() + warmUpMs() - spent;
  for (let i = 0; i < 2 && (!i || renderer.quiet?.waiting) && performance.now() < until; i++) await coveredFrame(600);
}
/**
 * A slow graphics card is not kept waiting for ever: the rest compiles in the battle. Nobody waits before Play, nor in a
 * tab at the back, which gets no frames to make shaders in: one battle began there unready, and its first click stopped
 * the page for 1.8 s (2027-01-01).
 */
export async function patience() {
  await renderer.pictures;
  await ahead.played;
  await timeInSight(warmUpMs());
}
/** Waits for a warm-up given up on to stop, which it does at its next step. Whether it did. */
export const stopped = (warming: Promise<void>, withinMs = 2000) =>
  Promise.race([warming.then(() => true), new Promise<boolean>((done) => setTimeout(() => done(false), withinMs))]);
/** The HUD's paint made ready behind the cover, with the minimap of the battle made ahead. */
export const coveredHud = () =>
  paintHudSample(
    document.body,
    coopMode || training || !game
      ? undefined
      : {
          place: battleSidebar,
          draw(now) {
            minimap.update(game, !game.mission && game.scoring !== "eliminations");
            minimap.draw(now, game.localPlayer.yaw);
          },
        },
  ).catch((error) => console.warn("HUD paint skipped", error));
// Off the cover and into the battle. Deploy took the mouse at the click; a
// refreshed or shared link has had no click yet, so it asks for one.
export async function goOver() {
  armPrimary();
  weaponPictures.wanted = true;
  if (coopMode) return;
  const begin = () => {
    coverProgress(1, "Ready");
    if (undrawn) renderer.app.autoRender = true;
    renderer.gathersShaders = false;
    if (renderer.quiet) renderer.quiet.holding = false;
    undrawn = false;
    start();
  };
  if (!ahead.waiting && (document.pointerLockElement === renderer.canvas || pads.active)) begin();
  else {
    coverReady(training ? "Start training" : "Start battle", begin);
    // While they reach for the button. What is left then is done a little a frame (src/app/frame.ts).
    void renderer.afterwards?.runWhile(() => !started);
  }
}
/** A briefing that is read, not passed by behind the cover: its button, and the warm-up beside it. */
export async function beginOnBriefing(warmUp: () => Promise<void>) {
  if (training && !coopMode) {
    // The one briefing people press straight through. Pressed before the soldiers were ready,
    // it made them all at once, and the first lesson began with 2 s of nothing (Safari, 2026-12-28).
    showPreparing("soldiers");
    await Promise.race([warmUp(), new Promise((done) => setTimeout(done, trainingWarmUpMs))]);
    return armPrimary();
  }
  armPrimary();
  if ("requestIdleCallback" in window) requestIdleCallback(() => void warmUp(), { timeout: 2000 });
  else setTimeout(() => void warmUp(), 500);
}
// Enable the briefing's Begin button once the renderer is built.
export function armPrimary() {
  const primary = document.getElementById("primary") as HTMLButtonElement | null;
  if (!primary?.dataset.label) return;
  primary.innerHTML = `${primary.dataset.label} <span>→</span>`;
  primary.disabled = false;
  primary.removeAttribute("aria-busy");
  delete primary.dataset.label;
  // Moved here by the squad leader: back into the seat without a click.
  if (autoJoin && !started && !coopState.client) primary.click();
}
// Coming back to this page from history shows it as it was left.
window.addEventListener("pageshow", (e) => {
  if (!e.persisted) return;
  setLeavingForMap(false);
  for (const card of Array.from(document.querySelectorAll(".map-choice a.loading"))) {
    card.classList.remove("loading");
    card.removeAttribute("aria-busy");
  }
  for (const choices of Array.from(document.querySelectorAll(".map-choice.switching"))) choices.classList.remove("switching");
});
