// Field glasses: raising them, what they mark and the calls made through them.
import { type MapCall, mapCallName, mapCalls } from "../artillery-map";
import { rideOf } from "../sidecar";
import { glassesMark, glassesFov } from "../field-glasses";
import { artilleryReach, artilleryRules, artilleryTargetReason, callRadius, observerPost } from "../artillery";
import { flareRules, flareTargetReason } from "../flares";
import { gasStrikeReason, gasStrikeRules } from "../gas";
import { groundHeight } from "../map";
import { coopState } from "./coop-state";
import { buttons } from "./buttons";
import { keyLabel } from "../controls";
import { inputNames } from "../input-names";
import { root, glassesView } from "./page-shell";
import type { RingPoint } from "./field-glasses-view";
import { autoplay } from "./params";
import { training, trainingPack } from "./page-map";
import { game, started, reviewManual, yaw, pitch, audio, renderer, paused, settings } from "./battle-state";

export let glasses = false,
  glassesRaise = 0;
let kind: MapCall = "shell";
export const setGlasses = (value: typeof glasses) => (glasses = value);
export function canRaiseGlasses() {
  const p = game.localPlayer;
  return (
    started &&
    (!autoplay || reviewManual) &&
    // The guided training stations teach the map; free play has the glasses too,
    // and Basic training hands them over at the guns.
    (!trainingPack || training?.free || !!(training?.basic ?? coopState.drill)?.glasses) &&
    p.hp > 0 &&
    !p.downed &&
    p.tank === undefined &&
    !p.aloft &&
    p.mountedGun === undefined &&
    !rideOf(game, p) &&
    (game.artillery.enabled || !!game.map.night)
  );
}
export function lowerGlasses() {
  glasses = false;
}
/** What the glasses call: the choice at `index`, or the next one along. */
export function pickGlassesCall(index?: number) {
  const calls = mapCalls(game.map);
  kind = calls[index ?? (calls.indexOf(kind) + 1) % calls.length] ?? kind;
}
// The mark under the cross.
function glassesTarget() {
  const p = game.localPlayer;
  return glassesMark(game.map, (a, b) => game.collision.ray(a, b), p, yaw, pitch, artilleryReach(game, p, {}));
}
function glassesReason(mark: ReturnType<typeof glassesTarget>): string | null {
  const p = game.localPlayer;
  if (!mark) return "Aim at the ground";
  const at = { x: mark.x, z: mark.z };
  return kind === "flare"
    ? flareTargetReason(game, p, at)
    : kind === "gas"
      ? gasStrikeReason(game, p, at)
      : artilleryTargetReason(game, p, at);
}
export function glassesCall() {
  const mark = glassesTarget();
  if (!mark || glassesReason(mark)) {
    audio?.fieldTelephone("ready", 0.02);
    return;
  }
  const at = { x: mark.x, z: mark.z };
  if (kind === "flare") buttons.pendingFlare = at;
  else if (kind === "gas") buttons.pendingGas = at;
  else buttons.pendingArtillery = kind === "smoke" ? { ...at, shell: kind } : at;
}
// The circle the call covers, laid on the ground and drawn only here, on the
// caller's own screen. Short posts stand on it, because from a trench a flat
// ring far off is seen almost edge on.
const ringSteps = 40,
  postHeight = 1.4;
const ring: RingPoint[] = Array.from({ length: ringSteps }, () => ({ x: 0, y: 0, top: 0, shown: false }));
function callRing(at: { x: number; z: number }, radius: number) {
  for (let i = 0; i < ringSteps; i++) {
    // Turned with his view, so that no post stands on the cross.
    const a = yaw - Math.PI / 2 + ((i + 1) / ringSteps) * Math.PI * 2,
      x = at.x + Math.cos(a) * radius,
      z = at.z + Math.sin(a) * radius,
      y = groundHeight(x, z, game.map) + 0.1;
    const foot = renderer.project({ x, y, z });
    const point = ring[i];
    point.shown = foot.z > 0;
    point.x = foot.x;
    point.y = foot.y;
    point.top = i % 2 ? foot.y : renderer.project({ x, y: y + postHeight, z }).y;
  }
  return ring;
}
export function drawGlasses(dt: number) {
  if (glasses && !canRaiseGlasses()) lowerGlasses();
  glassesRaise = Math.max(0, Math.min(1, glassesRaise + (glasses ? dt / 0.35 : -dt / 0.2)));
  renderer.glasses = glassesRaise * glassesRaise * (3 - 2 * glassesRaise);
  root.classList.toggle("glasses", glassesRaise > 0.6);
  if (glassesRaise <= 0 || paused) {
    glassesView.hide();
    return;
  }
  const p = game.localPlayer,
    calls = mapCalls(game.map);
  if (!calls.includes(kind)) kind = calls[0];
  const mark = glassesTarget(),
    flare = kind === "flare",
    refusal = glassesReason(mark);
  const readyIn = Math.ceil(((flare ? game.flares.readyAt : game.artillery.readyAt)[p.team] - game.tick) / 30);
  const radius = flare ? flareRules.radius : callRadius(game, p, {}) + (kind === "gas" ? gasStrikeRules.radius : 0);
  const post = observerPost(game, p);
  glassesView.draw(
    {
      raise: renderer.glasses,
      fov: glassesFov,
      calls: calls.map((call, i) => ({
        key: inputNames.pad ? "" : String(i + 1),
        name: mapCallName(game.map, call),
        chosen: call === kind,
      })),
      next: inputNames.pad?.call,
      range: mark ? mark.range : null,
      refusal: refusal ? `${refusal.toUpperCase()}${readyIn > 0 ? ` · ${readyIn}s` : ""}` : undefined,
      verb: flare ? "SEND FLARE" : `FIRE · FIRST SHELL IN ${artilleryRules.warning / 30}s`,
      ring: mark ? callRing(mark, radius) : undefined,
      note: post ? `${post.name} · TIGHTER SHELLS FROM HERE` : undefined,
      map: keyLabel(settings.bindings.tactical),
    },
    window.innerWidth,
    window.innerHeight,
  );
}
