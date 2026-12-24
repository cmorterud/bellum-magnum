import { hudLayoutRules } from "./hud-layout";

// How much of the HUD shows. Presentation only: no preset changes the rules.
// "standard", the default, is quiet: after the first moments of a battle each
// part shows only while it has something to say (quietHud). "full" keeps every
// part up, and "frontLine" is for players who want hardly any.
export const hudPresets = ["standard", "full", "frontLine"] as const;
export type HudPreset = (typeof hudPresets)[number];

export interface QuietState {
  preset: HudPreset;
  /** Lessons point at the HUD's parts, so all of them stay up. */
  practice: boolean;
  tick: number;
  now: number;
  /** Pressing reload brings everything back for a moment (ammoPeekMs). */
  peekUntil: number;
}

/** Whether the parts with nothing to say leave the screen. */
export const quietHud = (s: QuietState) =>
  s.preset === "standard" && !s.practice && s.tick > hudLayoutRules.keyListTicks && s.now >= s.peekUntil;

export const frontLineRules = {
  /** How long pressing reload shows the ammo card, so a full magazine can be checked. */
  ammoPeekMs: 2500,
  /** Floating flag markers show only within this distance of the player, in meters. */
  flagLabelRange: 30,
};

export interface AmmoCardState {
  /** Crewing a tank, a mounted gun or a mortar: the weapon's own panel stays. */
  crewing: boolean;
  reloading: boolean;
  /** A barrel cooling off; the gunner needs to know why the gun stopped. */
  overheated: boolean;
  now: number;
  peekUntil: number;
}

/** Whether the bottom-right weapon card shows under the Front line preset. */
export function frontLineAmmoShown(s: AmmoCardState): boolean {
  return s.crewing || s.reloading || s.overheated || s.now < s.peekUntil;
}

/** Whether a flag's floating marker shows under the Front line preset. */
export function frontLineFlagShown(distance: number): boolean {
  return distance <= frontLineRules.flagLabelRange;
}
