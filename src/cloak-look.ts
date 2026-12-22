// What each army's trench cloak is made of and how it is cut. Every soldier
// wears one (src/render/cloaks.ts draws them all); change a colour, a length
// or the wear here and it changes everywhere, near and far.
// Render-only: nothing in the simulation knows about cloaks.
import type { KitFaction } from "./soldier-kit";

export type CloakArmy = KitFaction | "training";
export type CloakCloth = "wool" | "canvas";

export interface CloakLook {
  /** The outside of the cloth. */
  tint: string;
  /** The inside, seen when it blows open. */
  lining: string;
  cloth: CloakCloth;
  /** Hem below the shoulder line, metres, down the middle of the back. */
  length: number;
  /** How much farther (or, below 0, less far) the hem hangs at the sides. */
  sides: number;
  /** Extra metres the hem runs down to a point at the middle of the back. */
  point: number;
  /** Half the hem's width over half the shoulders'. */
  flare: number;
  /** Folds across the back, and how deep they run at the hem, metres. */
  folds: number;
  depth: number;
  /** How ragged the hem is, metres. */
  wear: number;
  neck: "collar" | "hood";
  /** Metal along the front edges: eyelets, buttons or none. */
  edge: "eyelets" | "buttons" | "none";
  metal: string;
}

export const cloakLooks: Record<CloakArmy, CloakLook> = {
  // The 1917 groundsheet cape: rubberised cotton, a turned-down collar and
  // brass eyelets down the edges.
  british: {
    tint: "#6b6142",
    lining: "#4d4734",
    cloth: "canvas",
    length: 0.98,
    sides: -0.06,
    point: 0,
    flare: 1.34,
    folds: 4,
    depth: 0.05,
    wear: 0.012,
    neck: "collar",
    edge: "eyelets",
    metal: "#8a7440",
  },
  // The Zeltbahn, a square of tent cloth worn with a corner down the back.
  german: {
    tint: "#67674f",
    lining: "#4c4e3e",
    cloth: "canvas",
    length: 0.9,
    sides: -0.14,
    point: 0.26,
    flare: 1.3,
    folds: 4,
    depth: 0.046,
    wear: 0.014,
    neck: "collar",
    edge: "buttons",
    metal: "#6d6f66",
  },
  // The horizon-blue wool cape with its hood thrown back.
  french: {
    tint: "#5f6d76",
    lining: "#465159",
    cloth: "wool",
    length: 1.04,
    sides: -0.02,
    point: 0,
    flare: 1.42,
    folds: 4,
    depth: 0.062,
    wear: 0.008,
    neck: "hood",
    edge: "none",
    metal: "#7f7a63",
  },
  // A groundsheet cut short for the heat of the Peninsula, bleached and torn.
  anzac: {
    tint: "#8d7c58",
    lining: "#6d6146",
    cloth: "canvas",
    length: 0.8,
    sides: -0.05,
    point: 0,
    flare: 1.26,
    folds: 4,
    depth: 0.044,
    wear: 0.028,
    neck: "collar",
    edge: "eyelets",
    metal: "#8a7440",
  },
  // A heavy brown cloak of undyed wool with a hood.
  ottoman: {
    tint: "#6a5a42",
    lining: "#4c4132",
    cloth: "wool",
    length: 1.02,
    sides: -0.04,
    point: 0,
    flare: 1.36,
    folds: 4,
    depth: 0.06,
    wear: 0.016,
    neck: "hood",
    edge: "none",
    metal: "#6f6550",
  },
  training: {
    tint: "#77705a",
    lining: "#565141",
    cloth: "canvas",
    length: 0.95,
    sides: -0.05,
    point: 0,
    flare: 1.32,
    folds: 4,
    depth: 0.046,
    wear: 0.006,
    neck: "collar",
    edge: "eyelets",
    metal: "#8a7440",
  },
};

export const cloakArmies = Object.keys(cloakLooks) as CloakArmy[];
export const cloakArmyFor = (faction: string | undefined): CloakArmy =>
  faction && faction in cloakLooks ? (faction as CloakArmy) : "training";

/** The unit patch sewn between the shoulder blades, blue on the player's own side and red on the enemy. */
export const cloakPatch = { blue: "#4f879e", red: "#9c5241" } as const;

/** Lets each man's cloak fade a little differently: 0.92 to 1.08 of the dye. */
export const cloakFade = (id: number) => {
  const n = Math.sin((id + 3) * 57.31) * 9176.53;
  return 0.92 + 0.16 * (n - Math.floor(n));
};
