// Keys, settings and the control hints.
import { deathSequenceEnabled } from "../death-sequence";
import { calmMotion, saveControls, keyLabel, type ControlAction, moveLabel } from "../controls";
import { battleFxSettings } from "../battle-fx";
import { compactHud, hudLayoutRules } from "../hud-layout";
import { artStrength, printSettings } from "../print-inks";
import { saveStore } from "../save-store";
import { syncPauseSettings } from "./pause-page";
import type { PadPlay } from "./pad-play";
import { ControlsPanel } from "../controls-panel";
import { forwardMenuWheel } from "../menu-wheel";
import { type HintSituation, controlHints } from "../control-hints";
import { shownHints, trainingDone } from "../onboarding";
import { mapTraits } from "../map-traits";
import { pauseName } from "../input-names";
import { ArtilleryMap } from "../artillery-map";
import { buttons } from "./buttons";
import { showMusic } from "./briefing";
import { firstBattle, root, el, combatFeedback, minimap, tacticalGas } from "./page-shell";
import { browserStorage, coopMode } from "./params";
import { coopState } from "./coop-state";
import { map, training } from "./page-map";
import { settings, audio, setPreferredFirstPerson, sprintInput, keys, started, game } from "./battle-state";
import { soundCues } from "./sounds";

// Accessibility settings (Controls): Reduce motion and flashes, and the HUD's text size.
export let calm = false;
// The address may start the poster look elsewhere; from the slider's first move it rules.
let appliedLook = settings.posterLook;
printSettings.strength = artStrength(appliedLook);
export const deathcamAllowed = deathSequenceEnabled();
function applyAccessibility() {
  calm = calmMotion(settings);
  battleFxSettings.shake = settings.cameraShake && !calm;
  // The browser's own text size (its default font size, 16 px unless changed) scales the HUD too.
  const browserText = Math.min(2, Math.max(1, parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1));
  const scale = settings.hudScale * browserText;
  root.style.setProperty("--hud-scale", scale.toFixed(3));
  root.classList.toggle("hud-compact", compactHud(innerWidth, innerHeight, scale));
  root.classList.toggle("hud-large", settings.hudScale > 1);
  root.classList.toggle("team-shapes", settings.teamShapes);
  soundCues.enabled = settings.soundCues;
  if (settings.posterLook !== appliedLook) printSettings.strength = appliedLook = settings.posterLook;
  audio?.mix({ battle: settings.battleVolume, ambience: settings.ambienceVolume, music: settings.musicVolume });
  if (!soundCues.enabled) soundCues.reset();
}
let savedFirstPerson = settings.firstPerson;
export function persistSettings() {
  // Any other setting leaves the view the player switched to in the battle alone.
  if (settings.firstPerson !== savedFirstPerson) setPreferredFirstPerson((savedFirstPerson = settings.firstPerson));
  applyAccessibility();
  sprintInput.reset();
  saveControls(settings, saveStore);
  updateControlHints();
  updateBriefControls();
  syncPauseSettings();
  tacticalMap.setShortcut(keyLabel(settings.bindings.tactical));
  padPlay?.nameButtons();
}
export let padPlay: PadPlay | undefined;
export const setPadPlay = (value: typeof padPlay) => (padPlay = value);
export const controlsPanel = new ControlsPanel(settings, persistSettings);
forwardMenuWheel(el("menu"));
export const isKey = (action: ControlAction, code: string) =>
  settings.bindings[action] === code || (settings.bindings[action] === "ShiftLeft" && code === "ShiftRight");
export const held = (action: ControlAction) => [...keys].some((code) => isKey(action, code));
// Walking, or steering: the keys and the controller's stick together, -1 to 1.
export const steer = () => {
  const within = (v: number) => Math.max(-1, Math.min(1, v));
  return {
    x: within(Number(held("right")) - Number(held("left")) + (padPlay?.move.x ?? 0)),
    z: within(Number(held("forward")) - Number(held("backward")) + (padPlay?.move.z ?? 0)),
  };
};
let hintSituation: HintSituation = { kind: "foot" },
  shownHintsKey = "";
export function updateControlHints(situation = hintSituation) {
  hintSituation = situation;
  // The first keys are for finding your feet: after that only the keys of the moment.
  // Someone new keeps them until he has taken a flag.
  const settled = !(started && firstBattle.plain(game)) && (trained || (started && game.tick > hudLayoutRules.keyListTicks));
  const hints = shownHints(controlHints(settings, situation), settled, !!mapTraits(map).practice),
    shown = JSON.stringify(hints);
  if (shown === shownHintsKey) return;
  shownHintsKey = shown;
  document.querySelector<HTMLElement>(".controls")!.hidden = !hints.length;
  // One span per hint so a wrapping bar never splits a key from its action.
  // Controls for the current kit or vehicle lead the bar in bold.
  document.querySelector(".controls")!.replaceChildren(
    ...hints.map(({ text, context }) => {
      const span = document.createElement(context ? "b" : "span");
      span.textContent = text;
      return span;
    }),
  );
  document.querySelector(".hint")!.innerHTML = `${keyLabel(settings.bindings.scoreboard)} · SCORES<br>${pauseName()} · PAUSE`;
}
export const tacticalMap = new ArtilleryMap(
  () => game,
  (target, kind) => {
    if (kind === "flare") buttons.pendingFlare = target;
    else if (kind === "gas") buttons.pendingGas = target;
    else buttons.pendingArtillery = kind === "shell" ? target : { ...target, shell: kind };
  },
  () => {
    const at = training?.artilleryTarget();
    return at
      ? {
          at,
          mode: training?.free ? undefined : training?.id === "gas" ? "gas" : "shell",
          gridExercise: !training?.free && training?.id === "artillery",
        }
      : undefined;
  },
  () => combatFeedback.marker(game),
);
// After every binding applyAccessibility reads (audio, soundCues) exists.
applyAccessibility();
matchMedia?.("(prefers-reduced-motion: reduce)").addEventListener?.("change", applyAccessibility);
addEventListener("resize", applyAccessibility);
if (coopMode) {
  tacticalMap.squad = { marks: () => coopState.marks, key: () => keyLabel(settings.bindings.spot) };
  minimap.marks = () => coopState.marks;
}
tacticalMap.decorate = (grid) => tacticalGas.update(game, grid);
export let trained = trainingDone(browserStorage);
export const setTrained = (value: typeof trained) => (trained = value);
updateControlHints();
tacticalMap.setShortcut(keyLabel(settings.bindings.tactical));
export function updateBriefControls() {
  showMusic(settings.musicVolume);
  const menuKeys: Record<string, ControlAction> = {
    WASD: "forward",
    Shift: "sprint",
    T: "view",
    R: "reload",
    V: "melee",
    G: "grenade",
    C: "crouch",
    X: "prone",
    F: "smoke",
    Space: "mantle",
    Q: "tactical",
    Z: "whistle",
  };
  for (const paragraph of Array.from(el("menu").querySelectorAll(".brief p")).slice(1)) {
    const original = (paragraph as HTMLElement).dataset.original ?? paragraph.textContent!;
    (paragraph as HTMLElement).dataset.original = original;
    paragraph.textContent = original.replace(/\b(WASD|Shift|T|R|V|G|C|F|Space|Q|Z)\b/g, (token: string) =>
      token === "WASD" ? moveLabel(settings) : keyLabel(settings.bindings[menuKeys[token]]),
    );
  }
}
export const keyOf = (action: keyof typeof settings.bindings) => keyLabel(settings.bindings[action]);
