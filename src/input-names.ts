// What the player's hands are on, for every line on screen that names a key.
// With a controller in use, keyLabel (src/controls.ts) and these give its
// buttons; otherwise keys and mouse. Set by src/app/pad-play.ts.
export interface PadNames {
  /** A key's stand-in on the controller, by key code: every action has a key of its own. */
  keys: ReadonlyMap<string, string>;
  fire: string;
  aim: string;
  pause: string;
  /** Steps through what the guns can send, on the map and in the glasses. */
  call: string;
  /** His own gun, among the works between waves. */
  ownGun: string;
  /** The first weapon's key pressed with that weapon already in hand, which some missions listen for. */
  again: string;
}
export const inputNames = { pad: undefined as PadNames | undefined };

export const fireName = () => inputNames.pad?.fire ?? "LMB";
export const aimName = () => inputNames.pad?.aim ?? "RMB";
export const pauseName = () => inputNames.pad?.pause ?? "ESC";
export const lookName = () => (inputNames.pad ? "R STICK" : "MOUSE");
/** Enter's stand-in: past a training step, or calling the wave. */
export const nextName = () => (inputNames.pad ? "D-PAD ▼" : "ENTER");
export const clickName = () => inputNames.pad?.fire ?? "CLICK";
export const ownGunName = () => inputNames.pad?.ownGun ?? "";
/** A vote to remove a player, answered on the controller. */
export const padVoteKeys = { yes: "HOLD D-PAD ▲", no: "HOLD D-PAD ▼" };
