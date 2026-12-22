// Field glasses: raising them, what they mark and the calls made through them.
import { type MapCall, callName } from "../artillery-map";
import { rideOf } from "../sidecar";
import { glassesMark, glassesFov, fallOfShot, glassesCalls } from "../field-glasses";
import { artilleryReach, artilleryTargetReason, rangingLeft, observerPost, layUncertainty, rangedOn } from "../artillery";
import { firePlanReason } from "../fire-plans";
import { flareTargetReason } from "../flares";
import { gasStrikeReason, gasAgent } from "../gas";
import { type ShellKind, shellKindLabel } from "../shell-kinds";
import { buttons } from "./buttons";
import { artillerySector } from "../artillery-sectors";
import { opRules } from "../observation-posts";
import { keyLabel } from "../controls";
import { root, glassesView } from "./page-shell";
import { autoplay } from "./params";
import { training } from "./page-map";
import { game, started, reviewManual, yaw, pitch, audio, renderer, paused, settings } from "./battle-state";

export let glasses = false,
  glassesRaise = 0,
  glassesKind: MapCall = "shell";
export const setGlasses = (value: typeof glasses) => (glasses = value);
export const setGlassesKind = (value: typeof glassesKind) => (glassesKind = value);
export function canRaiseGlasses() {
  const p = game.localPlayer;
  return (
    started &&
    (!autoplay || reviewManual) &&
    // The guided training stations teach the map; free play has the glasses too,
    // and Basic training hands them over at the guns.
    (!training || training.free || !!training.basic?.glasses) &&
    p.hp > 0 &&
    !p.downed &&
    p.tank === undefined &&
    p.mountedGun === undefined &&
    !rideOf(game, p) &&
    (game.artillery.enabled || !!game.map.night)
  );
}
export function lowerGlasses() {
  glasses = false;
}
// What the glasses would call now: the mark under the cross and why not.
function glassesTarget() {
  const p = game.localPlayer;
  return glassesMark(game.map, (a, b) => game.collision.ray(a, b), p, yaw, pitch, artilleryReach(game, p, {}));
}
function glassesReason(ranging: boolean): string | null {
  const p = game.localPlayer;
  // The SOS light needs no mark: it brings the box down in front of his line.
  if (glassesKind === "sos" || glassesKind === "lift") return firePlanReason(game, p, "sos");
  const mark = glassesTarget();
  if (!mark) return "No ground in sight";
  const at = { x: mark.x, z: mark.z };
  if (glassesKind === "flare") return flareTargetReason(game, p, at);
  if (ranging) return artilleryTargetReason(game, p, { ...at, ranging: true });
  return glassesKind === "gas" ? gasStrikeReason(game, p, at) : artilleryTargetReason(game, p, at);
}
// The shell a fire for effect sends, when it isn't high explosive.
const glassesShell = (): ShellKind | undefined => (glassesKind === "shrapnel" || glassesKind === "smoke" ? glassesKind : undefined);
// LMB: a ranging round (a flare at night when flares are picked); RMB: fire for effect.
export function glassesCall(ranging: boolean) {
  if (glassesKind === "sos" || glassesKind === "lift") {
    const p = game.localPlayer;
    if (firePlanReason(game, p, "sos")) audio?.fieldTelephone("ready", 0.02);
    else buttons.pendingArtillery = { x: p.x, z: p.z, plan: "sos" };
    return;
  }
  const mark = glassesTarget();
  if (!mark || glassesReason(ranging && glassesKind !== "flare")) {
    audio?.fieldTelephone("ready", 0.02);
    return;
  }
  const at = { x: mark.x, z: mark.z };
  if (glassesKind === "flare") buttons.pendingFlare = at;
  else if (ranging) buttons.pendingArtillery = { ...at, ranging: true };
  else if (glassesKind === "gas") buttons.pendingGas = at;
  else buttons.pendingArtillery = glassesShell() ? { ...at, shell: glassesShell() } : at;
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
    mark = glassesTarget(),
    team = p.team,
    spotting = game.artillery.spotting?.[team];
  const flare = glassesKind === "flare",
    sos = glassesKind === "sos";
  const kind = sos
    ? "SOS"
    : flare
      ? "FLARE"
      : glassesKind === "gas"
        ? gasAgent(game.map).shells.replace(" SHELLS", "")
        : shellKindLabel(glassesShell());
  const refusal = (ranging: boolean) => glassesReason(ranging)?.toUpperCase();
  const firstRefusal = refusal(!flare),
    secondRefusal = flare ? undefined : refusal(false);
  const left = rangingLeft(game, team);
  const readyIn = Math.ceil((game.artillery.readyAt[team] - game.tick) / 30);
  const post = observerPost(game, p);
  const lay = mark && !flare && !sos ? Math.round(layUncertainty(game, team, mark, !!post)) : undefined;
  glassesView.draw(
    {
      raise: renderer.glasses,
      fov: glassesFov,
      kind,
      range: mark ? mark.range : null,
      sector: mark ? artillerySector(game.map, mark).name : undefined,
      primary: sos
        ? { label: firstRefusal ?? "FIRE THE SOS LIGHT", ready: !firstRefusal }
        : flare
          ? { label: firstRefusal ?? "FIRE FLARE", ready: !firstRefusal }
          : { label: firstRefusal ?? `RANGING ROUND (${left} LEFT)`, ready: !firstRefusal },
      // One refusal for both buttons is said once.
      secondary:
        flare || sos || (secondRefusal && secondRefusal === firstRefusal)
          ? undefined
          : {
              label: secondRefusal ?? `FIRE ${kind === "HE" ? "FOR EFFECT" : kind}${lay !== undefined ? ` ±${lay} m` : ""}`,
              ready: !secondRefusal,
            },
      note:
        readyIn > 0 && !flare
          ? `BATTERY READY IN ${readyIn}s`
          : spotting && mark && !rangedOn(game, team, mark) && spotting.burst
            ? "NEW TARGET: RANGE AGAIN"
            : post
              ? `${post.name} · SEE ${opRules.spotRange} m · TIGHTER LAY`
              : undefined,
      fall: spotting?.burst ? fallOfShot(p, spotting.aim, spotting.burst) : undefined,
      keys: `${glassesCalls(game.map).length > 1 ? `${callName()} ${flare ? "FLARE" : kind}  ·  ` : ""}${keyLabel(settings.bindings.glasses)} LOWER  ·  ${keyLabel(settings.bindings.tactical)} MAP`,
    },
    window.innerWidth,
    window.innerHeight,
  );
}
