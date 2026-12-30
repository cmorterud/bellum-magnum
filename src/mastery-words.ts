// What the menus and the results say about each class choice (src/class-mastery.ts).
import type { MasteryId } from "./class-mastery";

export const masteryWords: Record<MasteryId, { name: string; gain: string; cost: string; deed: string; only?: string }> = {
  bomber: {
    name: "Bomber",
    gain: "7 grenades instead of 4",
    cost: "No rifle grenades",
    deed: "Kill 3 enemies with grenades",
  },
  smokeMan: {
    name: "Smoke man",
    gain: "3 smoke grenades instead of 1",
    cost: "1 grenade instead of 3",
    deed: "Take 2 flags",
  },
  lightScope: {
    name: "Light scope",
    gain: "Aims twice as fast, and its glass never glints",
    cost: "Half the zoom, and stomach hits don't kill",
    deed: "Kill 5 enemies with the scoped rifle",
    only: "Only with the scoped rifle",
  },
  supplyMan: {
    name: "Supply man",
    gain: "Your ammo box reaches 16 m instead of 8",
    cost: "A third less ammo for your own gun",
    deed: "Give friends ammo 10 times",
    only: "Only with the light machine gun",
  },
  smokeBearer: {
    name: "Smoke bearer",
    gain: "3 smoke grenades instead of 1",
    cost: "No grenade, and half the rifle ammo",
    deed: "Save 3 downed friends",
  },
  bigCharge: {
    name: "Big charge",
    gain: "One charge that breaks far more wall and wire",
    cost: "1 charge instead of 2",
    deed: "Break walls 5 times with charges",
  },
};
