// A scene between phases on the page (src/phase-scenes.ts): the film camera,
// what has fallen and who took it. ?scenes=0 goes without.
import { groundHeight } from "../map";
import { introText } from "../match-intro";
import { flagNames } from "../offensive-hud";
import { sceneShots } from "../phase-scene-shots";
import { sceneNow, scenePlan, sceneRules, skipScene, type PhaseScene } from "../phase-scenes";
import { shownName } from "../soldier-names";
import { game, paused, renderer, simWorker, simWorkerReady } from "./battle-state";
import { el } from "./page-shell";
import { coopMode } from "./params";

let shown: { scene: number; shots: ReturnType<typeof sceneShots> } | undefined;
export const sceneShown = () => !!shown;

function list(names: string[]) {
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? "");
}

function open(s: PhaseScene) {
  const plan = scenePlan(game.map, s),
    cast = s.cast.flatMap((id) => game.players[id] ?? []),
    next = s.next === undefined ? undefined : game.sectors[s.next];
  shown = {
    scene: s.at,
    shots: sceneShots(
      {
        cast: cast.map((p) => ({ x: p.x, y: p.y, z: p.z })),
        yaw: cast[0]?.yaw ?? 0,
        next,
        fall: s.lands === undefined ? undefined : plan.fall,
      },
      { ground: (x, z) => groundHeight(x, z, game.map), ray: (a, b) => renderer.ray(a, b) },
      !matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
  };
  const ours = s.team === game.localPlayer.team,
    names = cast.map((p) => {
      const name = shownName(game, p);
      return `<b>${introText(name === "YOU" ? "you" : name)}</b>`;
    });
  let root = document.getElementById("phase-scene");
  if (!root) {
    root = document.createElement("div");
    root.id = "phase-scene";
    el("intro").after(root);
  }
  root.className = `phase-scene ${ours ? "ours" : "theirs"}`;
  root.innerHTML =
    `<div class="phase-scene-bars" aria-hidden="true"></div>` +
    `<div class="phase-scene-card" role="status"><strong>${introText(plan.title)}</strong>` +
    (names.length ? `<span>Taken by ${list(names)}</span>` : "") +
    `</div>` +
    (next ? `<div class="phase-scene-next">${ours ? "Next" : "Now hold"}: ${introText(flagNames(game.map, [next.id]))}</div>` : "") +
    (coopMode ? "" : `<div class="phase-scene-skip">ANY KEY · SKIP</div>`);
  document.body.classList.add("scene-on");
}
function close() {
  if (!shown) return;
  shown = undefined;
  renderer.filmCamera = null;
  document.getElementById("phase-scene")?.replaceChildren();
  document.body.classList.remove("scene-on");
}

export function sceneCamera(drawTick: number) {
  const s = sceneNow(game, drawTick);
  if (shown && shown.scene !== s?.at) close();
  if (!s) return;
  if (!shown) open(s);
  const shot = shown!.shots((drawTick - s.at) / 30);
  if (shot) renderer.filmCamera = shot;
}
export function sceneOverlay(drawTick: number) {
  const s = shown && sceneNow(game, drawTick);
  if (s) document.getElementById("phase-scene")!.dataset.stage = drawTick - s.at < sceneRules.men ? "men" : "onward";
}
/** Any key ends it for a player on his own; online everyone sees it out together. */
export function skipSceneShown() {
  if (!shown || paused || coopMode) return false;
  if (simWorker && simWorkerReady) simWorker.send({ type: "skipScene" });
  else skipScene(game);
  return true;
}
