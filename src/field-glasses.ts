// Field glasses: the way of calling the guns onto ground you can see. Raise
// them, put the circle on the enemy, click: every shell lands inside it
// (artilleryRules.scatterRadius). Pure helpers here; the view is
// src/app/field-glasses-view.ts and src/app/input.ts wires the keys.
import { artilleryRules } from "./artillery";
import { groundMark } from "./ground-mark";

export const glassesRules = {
  // Weak enough that the whole circle fits the view at 40 m (Cody 2026-12-24).
  power: 2.5,
  // Mouse turn per pixel while looking through them.
  sensitivity: 0.0008,
};
// The camera's vertical field of view through the glasses, degrees (70° bare eye).
export const glassesFov = (2 * Math.atan(Math.tan((70 * Math.PI) / 360) / glassesRules.power) * 180) / Math.PI;

type Look = Parameters<typeof groundMark>;
/** The ground under the glasses' cross, as far as an observer can call. */
export const glassesMark = (map: Look[0], ray: Look[1], p: Look[2], yaw: number, pitch: number, reach: number = artilleryRules.spotRange) =>
  groundMark(map, ray, p, yaw, pitch, reach);
