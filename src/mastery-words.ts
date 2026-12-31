// What the menus and the results say about each class choice (src/class-mastery.ts).
import type { MasteryId } from "./class-mastery";

export const masteryWords: Record<MasteryId, { name: string; gain: string; cost: string; deed: string; only?: string }> = {
  trenchGun: {
    name: "Trench gun",
    gain: "A shotgun: one shot kills up close",
    cost: "No rifle, 2 grenades instead of 4, and little use past 25 m",
    deed: "Shoot 5 enemies within 15 m",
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
  bandageBag: {
    name: "Bandage bag",
    gain: "Put down a bag that heals friends who stay by it",
    cost: "One bag a life, and you can heal yourself only once",
    deed: "Heal 5 hurt friends",
  },
  bigCharge: {
    name: "Big charge",
    gain: "One charge that breaks far more wall and wire",
    cost: "1 charge instead of 2",
    deed: "Break walls 5 times with charges",
  },
};
