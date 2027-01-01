// How the body moves over a parapet, sill or wall during a mantle or vault
// (polish A3 PR 1). Presentation only: the simulation's mantlePosition still
// carries the root and its collision checks; this decides the limbs. Both
// hands plant on the edge (the rifle laid across it under the left), the
// chest goes over, a knee comes up onto the top and the body rolls over
// instead of floating along the path. He gathers himself for it, springs off
// his feet and takes the landing in his knees. A vault swings both legs over
// to one side. Climbing down, the hands hold the lip while the legs reach down.
//
// Angles are degrees in the rig's convention: body pitch negative leans
// forward, hip positive swings the thigh forward, knee negative bends it.

export type MantleKind = "up" | "down" | "vault";
export type MantlePose = {
  // Pelvis: lowered by `drop` metres, moved `ahead` metres forward (rig -z),
  // pitched, rolled and turned.
  drop: number;
  ahead: number;
  pitch: number;
  roll: number;
  yaw: number;
  // The legs swung out to one side of the pelvis.
  swing: number;
  // The chest lifts the head back up while the body is bent over.
  upper: number;
  legs: [{ hip: number; knee: number; ankle: number }, { hip: number; knee: number; ankle: number }];
  // How firmly each hand is planted on the edge (0..1): the free right hand,
  // and the left with the rifle laid across the edge under it.
  right: number;
  left: number;
  // Blend from the running pose into this one, and back out at the end.
  weight: number;
};

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => {
  v = clamp(v);
  return v * v * (3 - 2 * v);
};
const window = (t: number, a: number, b: number, c: number, d: number) => smooth((t - a) / (b - a)) * (1 - smooth((t - c) / (d - c)));

// `side` (+1/-1) is which way a vaulting soldier swings his legs.
export function mantlePose(kind: MantleKind, t: number, side = 1): MantlePose {
  const weight = window(t, 0, 0.1, 0.94, 1);
  if (kind === "vault") {
    // A long low last step, up off the rear foot, over on his hands with both
    // legs swung out, then legs down and forward to meet the ground.
    const gather = window(t, 0, 0.1, 0.16, 0.28),
      spring = window(t, 0.17, 0.28, 0.32, 0.44),
      plant = window(t, 0.06, 0.18, 0.6, 0.7),
      cross = window(t, 0.3, 0.46, 0.68, 0.88),
      reach = smooth((t - 0.66) / 0.2);
    return {
      drop: 0.2 * gather + 0.26 * cross + 0.1 * reach,
      ahead: -0.1 * gather - 0.1 * spring,
      pitch: -22 * gather - 30 * spring - 30 * cross - 20 * reach,
      roll: side * 40 * cross,
      yaw: side * 24 * cross,
      swing: side * 34 * cross,
      upper: 8 * spring + 6 * cross + 4 * reach,
      legs: [
        {
          hip: 52 * gather + 58 * spring + 88 * cross + 52 * reach,
          knee: -62 * gather - 84 * spring - 64 * cross - 46 * reach,
          ankle: 12 * gather + 14 * cross + 4 * reach,
        },
        {
          hip: -14 * gather - 26 * spring + 74 * cross + 12 * reach,
          knee: -34 * gather - 12 * spring - 76 * cross - 52 * reach,
          ankle: 20 * gather - 30 * spring + 10 * cross - 6 * reach,
        },
      ],
      right: plant,
      left: plant,
      weight,
    };
  }
  if (kind === "down") {
    // Crouch at the lip with both hands on it, lower away, then land on bent knees.
    const crouch = window(t, 0, 0.18, 0.3, 0.46);
    const hold = window(t, 0.06, 0.16, 0.36, 0.46);
    const land = window(t, 0.44, 0.54, 0.7, 0.95);
    return {
      drop: 0.22 * crouch + 0.3 * land,
      ahead: 0,
      pitch: -24 * crouch - 18 * land,
      roll: 0,
      yaw: 0,
      swing: 0,
      upper: 6 * crouch,
      legs: [
        { hip: 70 * crouch + 60 * land, knee: -110 * crouch - 95 * land, ankle: 40 * crouch + 35 * land },
        { hip: 55 * crouch + 50 * land, knee: -95 * crouch - 85 * land, ankle: 40 * crouch + 35 * land },
      ],
      right: hold,
      left: hold,
      weight,
    };
  }
  // Up: down on his haunches, hands on the edge, a jump with the legs
  // stretched out below him, the chest pulled over, the right knee up onto
  // the top, and a roll forward over it to stand.
  const gather = window(t, 0, 0.1, 0.13, 0.24),
    spring = window(t, 0.15, 0.27, 0.34, 0.5);
  const plant = window(t, 0.08, 0.2, 0.56, 0.7);
  const pull = window(t, 0.2, 0.4, 0.56, 0.76);
  // The legs stay tucked exactly as long as the sim lifts the feet (mantleFootLift).
  const knee = window(t, 0.44, 0.6, 0.82, 1);
  const trail = window(t, 0.36, 0.58, 0.82, 1);
  return {
    drop: 0.26 * gather + 0.06 * pull + 0.06 * knee,
    ahead: -0.04 * gather - 0.12 * pull - 0.06 * knee,
    pitch: -20 * gather - 12 * spring - 8 * plant - 34 * pull - 12 * knee,
    roll: -4 * knee,
    yaw: 0,
    swing: 0,
    upper: 10 * gather + 14 * pull,
    legs: [
      // The left trails, toes pushing off the face of it, then tucked to clear the edge as it comes over behind.
      {
        hip: 62 * gather - 12 * spring + 88 * trail,
        knee: -96 * gather - 6 * spring - 124 * trail,
        ankle: 32 * gather - 28 * spring + 25 * trail,
      },
      {
        hip: 48 * gather + 34 * spring + 108 * knee,
        knee: -92 * gather - 58 * spring - 132 * knee,
        ankle: 36 * gather - 8 * spring + 30 * knee,
      },
    ],
    right: plant,
    left: plant,
    weight: window(t, 0, 0.1, 0.9, 1),
  };
}

/** How far through a vault his feet meet the ground again; his knees give from here on. */
export const vaultLands = 0.9;

export function mantleKind(m: { vault?: boolean; from: { y: number }; to: { y: number } }): MantleKind {
  return m.vault ? "vault" : m.to.y > m.from.y ? "up" : "down";
}
