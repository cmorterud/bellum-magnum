import { hudPresets, type HudPreset } from "./hud-preset";
import { inputNames } from "./input-names";
import { freshPad, loadPad, type PadSettings } from "./pad-controls";
import { printStrength } from "./print-strength";
import { saveKeys } from "./save-store";
export const defaultBindings = {
  forward: "KeyW",
  backward: "KeyS",
  left: "KeyA",
  right: "KeyD",
  sprint: "ShiftLeft",
  crouch: "KeyC",
  reload: "KeyR",
  melee: "KeyV",
  grenade: "KeyG",
  smoke: "KeyF",
  mantle: "Space",
  tactical: "KeyN",
  view: "KeyT",
  scoreboard: "Tab",
  primary: "Digit1",
  sidearm: "Digit2",
  valour: "Digit3",
  order: "Digit4",
  interact: "KeyE",
  emplace: "KeyB",
  whistle: "KeyZ",
  mask: "KeyM",
  salute: "KeyH",
  rally: "KeyJ",
  spot: "KeyY",
  prone: "KeyX",
  glasses: "KeyQ",
};
export type ControlAction = keyof typeof defaultBindings;
export interface ControlSettings {
  bindings: Record<ControlAction, string>;
  toggleSprint: boolean;
  firstPerson: boolean;
  /** How much of the HUD shows; see hud-preset.ts. */
  hud: HudPreset;
  /** Near blasts shake the camera (position and roll only). */
  cameraShake: boolean;
  /** Size of the battle HUD's text and panels (1, 1.25 or 1.5). */
  hudScale: HudScale;
  /**
   * Calmer screen effects: no shake, no shell-shock whiteout, roll or aim
   * wander, a gentler death sequence. null follows the system's
   * reduced-motion setting until the player chooses (see calmMotion).
   */
  reduceMotion: boolean | null;
  /** Mouse look speed, a multiple of the standard (lookSpeedRange). */
  lookSpeed: number;
  /** Mouse forward looks down. */
  invertY: boolean;
  /** Right mouse button toggles aiming instead of holding it. */
  toggleAim: boolean;
  /** Shells, enemy fire and near misses shown as markers round the crosshair (src/sound-cues.ts). */
  soundCues: boolean;
  /** The last two seconds again from the killer's side, after a death (src/killcam.ts). */
  killcam: boolean;
  /** The enemy's flags are marked by shape as well as colour. */
  teamShapes: boolean;
  /** Levels under the battlefield volume, 0..1: the fighting, weather/wind/the distant front, and the score (src/battle-music.ts). */
  battleVolume: number;
  ambienceVolume: number;
  musicVolume: number;
  /** How strongly the battlefield is printed as a lithograph poster, 0..1 (src/print-inks.ts). */
  posterLook: number;
  /** The game controller: its buttons, sticks and shaking (src/pad-controls.ts). */
  pad: PadSettings;
}
export const lookSpeedRange = { min: 0.25, max: 3, step: 0.05 } as const;
export const hudScales = [1, 1.25, 1.5] as const;
export type HudScale = (typeof hudScales)[number];
export const systemReducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Whether the calmer screen effects are on: the player's choice, else the system's. */
export const calmMotion = (settings: Pick<ControlSettings, "reduceMotion">) => settings.reduceMotion ?? systemReducedMotion();
const canonicalKey = (code: string) => (code === "ShiftRight" ? "ShiftLeft" : code);
/** The name on the key itself. */
export const keyName = (code: string) =>
  code
    .replace(/^Key|^Digit/, "")
    .replace("Left", "")
    .replace("Right", "");
/** What to press for whatever this key does: its name, or the controller's button while one is in use. */
export const keyLabel = (code: string) => inputNames.pad?.keys.get(code) ?? keyName(code);
/** The four walking keys together, or the stick. */
export const moveLabel = ({ bindings }: Pick<ControlSettings, "bindings">) =>
  inputNames.pad
    ? keyLabel(bindings.forward).replace(" ▲", "")
    : [bindings.forward, bindings.left, bindings.backward, bindings.right].map(keyName).join("");
const wordKeys: Record<string, ControlAction> = {
  W: "forward",
  S: "backward",
  Shift: "sprint",
  T: "view",
  R: "reload",
  V: "melee",
  G: "grenade",
  C: "crouch",
  X: "prone",
  F: "smoke",
  E: "interact",
  M: "mask",
  Space: "mantle",
  N: "tactical",
  Q: "glasses",
  Z: "whistle",
  1: "primary",
  2: "sidearm",
  4: "order",
};
/** A sentence that names the first keys ("Press W", "2 to go on foot"), with the player's own keys or buttons in it. */
export const ownKeys = (text: string, settings: Pick<ControlSettings, "bindings">) =>
  text
    .replace(/\band click\b/, inputNames.pad ? `and press ${inputNames.pad.fire}` : "and click")
    .replace(
      /\b(WASD|Shift|Space|(?<=(?:[Pp]ress|[Hh]olds?) )[A-Z]|[WS](?= (?:is|goes|slows|for|to) )|(?<=(?:[Pp]ress|or|and) )[124](?= (?:to|for) ))\b/g,
      (word) => (word === "WASD" ? moveLabel(settings) : wordKeys[word] ? keyLabel(settings.bindings[wordKeys[word]]) : word),
    );
export const controlLabels: Record<ControlAction, string> = {
  forward: "Move forward",
  backward: "Move backward",
  left: "Move left",
  right: "Move right",
  sprint: "Sprint",
  crouch: "Toggle crouch (while sprinting: slide)",
  reload: "Reload",
  melee: "Bayonet / rifle butt (while sprinting: bayonet charge)",
  grenade: "Grenade",
  smoke: "Smoke",
  mantle: "Hop / mantle / kick",
  tactical: "Map: call artillery on a square",
  view: "Change view",
  scoreboard: "Scoreboard",
  primary: "Primary weapon",
  sidearm: "Sidearm",
  valour: "Spend valour: the aeroplane's gun",
  order: "Order your section to what you look at (again: form on me)",
  interact: "Interact with equipment",
  emplace: "Set up / pack machine gun or mortar; engineer's building",
  whistle: "Whistle: squad charge",
  mask: "Gas mask on / off",
  salute: "Co-op salute",
  rally: "Co-op regroup (On me)",
  spot: "Spot an enemy or mark a place for your squad",
  prone: "Go prone / get up (while sprinting: dive)",
  glasses: "Field glasses: call artillery on what you see",
};
export function freshControls(): ControlSettings {
  return {
    bindings: { ...defaultBindings },
    toggleSprint: false,
    firstPerson: true,
    hud: "standard",
    cameraShake: true,
    hudScale: 1,
    reduceMotion: null,
    lookSpeed: 1,
    invertY: false,
    toggleAim: false,
    soundCues: false,
    killcam: true,
    teamShapes: false,
    battleVolume: 1,
    ambienceVolume: 1,
    musicVolume: 0.1,
    posterLook: printStrength,
    pad: freshPad(),
  };
}
export function loadControls(storage?: Pick<Storage, "getItem">): ControlSettings {
  const settings = freshControls();
  try {
    const saved = JSON.parse(storage?.getItem(saveKeys.controls) ?? "null");
    if (!saved) return settings;
    if (typeof saved.firstPerson === "boolean") settings.firstPerson = saved.firstPerson;
    if (typeof saved.toggleSprint === "boolean") settings.toggleSprint = saved.toggleSprint;
    if (hudPresets.includes(saved.hud)) settings.hud = saved.hud;
    if (typeof saved.cameraShake === "boolean") settings.cameraShake = saved.cameraShake;
    if (hudScales.includes(saved.hudScale)) settings.hudScale = saved.hudScale;
    if (typeof saved.reduceMotion === "boolean") settings.reduceMotion = saved.reduceMotion;
    if (typeof saved.lookSpeed === "number" && saved.lookSpeed >= lookSpeedRange.min && saved.lookSpeed <= lookSpeedRange.max)
      settings.lookSpeed = saved.lookSpeed;
    if (typeof saved.invertY === "boolean") settings.invertY = saved.invertY;
    if (typeof saved.toggleAim === "boolean") settings.toggleAim = saved.toggleAim;
    if (typeof saved.soundCues === "boolean") settings.soundCues = saved.soundCues;
    if (typeof saved.killcam === "boolean") settings.killcam = saved.killcam;
    if (typeof saved.teamShapes === "boolean") settings.teamShapes = saved.teamShapes;
    for (const key of ["battleVolume", "ambienceVolume", "musicVolume", "posterLook"] as const)
      if (typeof saved[key] === "number" && saved[key] >= 0 && saved[key] <= 1) settings[key] = saved[key];
    // The music started at 70% until 2026-12-24, and any saved setting stored that
    // too. An untouched 70% follows the new default; any other level stays.
    if (saved.musicVolume === 0.7 && !(saved.layout >= 3)) settings.musicVolume = freshControls().musicVolume;
    settings.pad = loadPad(saved.pad);
    const bindings = saved.bindings ? { ...saved.bindings } : undefined;
    // `layout` marks a layout saved since.
    // Q raises the glasses and N opens the map since 2026-12-24; a layout saved
    // with the old pair of keys follows, one the player changed stays his.
    if (saved.layout === undefined && bindings?.tactical === "KeyQ" && (bindings.glasses ?? "KeyN") === "KeyN") {
      const taken = Object.entries(bindings).some(([action, code]) => code === "KeyN" && action !== "glasses");
      if (!taken) Object.assign(bindings, { tactical: "KeyN", glasses: "KeyQ" });
    }
    // Actions added since a layout was saved take their default key, or the
    // first free one, so an older custom layout survives.
    const added: [ControlAction, string[]][] = [
      ["emplace", ["KeyB", "KeyN", "KeyJ"]],
      ["mask", ["KeyM", "KeyX", "KeyZ"]],
      ["whistle", ["KeyZ", "KeyX", "KeyH"]],
      ["salute", ["KeyH", "KeyJ", "KeyK"]],
      ["rally", ["KeyJ", "KeyK", "KeyL"]],
      ["prone", ["KeyX", "KeyK", "KeyL"]],
      ["glasses", ["KeyQ", "KeyN", "KeyK"]],
    ];
    for (const [action, preferred] of added)
      if (bindings && bindings[action] === undefined) {
        const used = new Set(Object.values(bindings));
        bindings[action] = [...preferred, ...Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ", (c) => "Key" + c)].find((code) => !used.has(code));
      }
    if (
      bindings &&
      Object.keys(defaultBindings).every((action) => typeof bindings[action] === "string" && validBinding(bindings[action])) &&
      new Set(Object.keys(defaultBindings).map((action) => canonicalKey(bindings[action]))).size === Object.keys(defaultBindings).length
    )
      settings.bindings = { ...settings.bindings, ...bindings };
  } catch {
    /* Defaults also support browsers with unavailable storage. */
  }
  return settings;
}
export function saveControls(settings: ControlSettings, storage?: Pick<Storage, "setItem">) {
  try {
    storage?.setItem(saveKeys.controls, JSON.stringify({ ...settings, layout: 3 }));
  } catch {
    /* Session settings remain usable. */
  }
}
function validBinding(code: string) {
  return /^(Key[A-Z]|Digit[0-9]|ShiftLeft|ShiftRight|Space|Tab|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Enter|Backspace|BracketLeft|BracketRight|Comma|Period|Slash|Backquote|Minus|Equal)$/.test(
    code,
  );
}
export function rebind(
  settings: ControlSettings,
  action: ControlAction,
  event: Pick<KeyboardEvent, "code" | "ctrlKey" | "metaKey" | "altKey">,
): string | null {
  if (event.ctrlKey || event.metaKey || event.altKey || !validBinding(event.code))
    return "Choose a single letter, number, Shift, arrow or navigation key. Escape is reserved for pause.";
  const conflict = (Object.keys(defaultBindings) as ControlAction[]).find(
    (other) => other !== action && canonicalKey(settings.bindings[other]) === canonicalKey(event.code),
  );
  if (conflict) return `Already assigned to ${controlLabels[conflict].toLowerCase()}.`;
  settings.bindings[action] = event.code;
  return null;
}
export class SprintInput {
  active = false;
  press(repeat: boolean, toggle: boolean) {
    if (toggle && !repeat) this.active = !this.active;
  }
  reset() {
    this.active = false;
  }
}
