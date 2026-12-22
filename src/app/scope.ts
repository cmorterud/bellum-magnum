// The marksman's telescope: the wander of the sights, held breath and the lens.
import { ScopeSteady } from "../scope-steady";
import { scoped, factionFor } from "../loadouts";
import { sighted, firstPersonView } from "../player-view";
import { lmgBrace } from "../lmg-handling";
import { playScopeBreath } from "../scope-audio";
import { weaponAim, recoilPulse } from "../recoil";
import { aimBlend } from "../weapon-handling";
import { reticleFor } from "./scope-sight";
import { boltMotion } from "../weapons";
import { keyLabel } from "../controls";
import { scopeSight } from "./page-shell";
import { autoplay, renderReview } from "./params";
import { game, setYaw, yaw, setPitch, pitch, audio, paused, renderer, settings } from "./battle-state";
import { tacticalMap, held } from "./controls";

const scopeSteady = new ScopeSteady();
// Shown under the lens until the breath has been held once this visit.
let breathHintShown = true;
export let inScope = false;
let scopedSince = 0;
// The rifle's wander in the sights, added to the look as the mouse's moves are.
export function steadyScope(dt: number, now: number) {
  const p = game.localPlayer;
  const sights = !tacticalMap.open && !autoplay && p.hp > 0 && !p.downed && scoped(p) && sighted(p, game.tick, true);
  if (sights && !inScope) scopedSince = now;
  inScope = sights;
  const brace = sights ? lmgBrace(p, game.map) : undefined;
  const step = scopeSteady.step(dt, {
    scoped: sights,
    stance: brace ?? (p.crouched ? "crouched" : "standing"),
    moving: Math.hypot(p.vx, p.vz) > 0.4,
    hold: held("sprint"),
    sinceShot: (game.tick - p.lastShotAt) / 30,
    wound: 1 - p.hp / 100,
  });
  setYaw(yaw + step.yaw);
  setPitch(Math.max(-1.1, Math.min(1.1, pitch + step.pitch)));
  if (step.cue === "inhale") breathHintShown = false;
  if (step.cue && audio) playScopeBreath(audio, step.cue);
}
export function drawScope(drawTick: number, now: number) {
  const p = game.localPlayer;
  if (paused || tacticalMap.open || p.hp <= 0 || p.downed || !scoped(p) || !firstPersonView(p, true) || renderer.filmCamera) {
    scopeSight.hide();
    return;
  }
  const look = renderReview || autoplay ? weaponAim(p) : { yaw, pitch };
  scopeSight.draw(
    {
      raise: aimBlend(p, drawTick),
      style: reticleFor(p.faction ?? factionFor(game.map, p.team)),
      yaw: look.yaw,
      pitch: look.pitch,
      speed: Math.hypot(p.vx, p.vz),
      kick: recoilPulse(p, drawTick),
      bolt: boltMotion(p, drawTick)?.lift ?? 0,
      breath: scopeSteady.breath,
      holding: scopeSteady.holding,
      steadiness: scopeSteady.steadiness,
      strain: scopeSteady.strain,
      rested: inScope ? lmgBrace(p, game.map) : undefined,
      hint: breathHintShown && inScope && now - scopedSince < 5000 ? keyLabel(settings.bindings.sprint) : undefined,
    },
    now,
    window.innerWidth,
    window.innerHeight,
  );
}
