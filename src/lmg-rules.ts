// Light machine guns are heavy. The Lewis weighed 13 kg, the MG 08/15 18 kg
// with its water jacket filled, the Chauchat 9 kg, against about 4 kg for a
// service rifle. Fired from the shoulder standing up they shook and walked
// off the target; set down on a bipod (lying prone, or resting on a parapet,
// a sandbag or a wall at chest height) they were deadly. These rules make the
// game's light machine guns play that way, so a rifleman wins a duel at range
// against a gunner who has not set his gun down, while a gunner who has
// still commands the ground in front of him.
//
// Players and bots fire through the same rules (src/simulation.ts fire(),
// src/hip-fire.ts, src/recoil.ts), and co-op runs the same simulation on the
// room and on each client, so the brace reads the same everywhere.
export const lmgRules = {
  // Half-angle (radians) of the cone an aimed burst wanders in when the gun
  // is not braced: about 0.6 m either way at 30 m standing, so the first
  // round lands and the rest scatter around the man.
  unbracedAimed: 0.02,
  // Crouched, the gunner's knee takes some of the weight.
  crouchedAimed: 0.014,
  // Braced on its bipod: a short, tight group.
  bracedAimed: 0.004,
  // A moving gunner's cone, aimed or not; it never narrows below this.
  moving: 0.035,
  // Recoil climb per round against the service rifle's: the heavy gun bucks
  // off a loose hold and barely moves on its bipod.
  recoilUnbraced: 1.6,
  recoilBraced: 0.4,
  // Ticks to bring a heavy gun to the eye (a rifle takes 6).
  raiseTicks: 12,
  // Carrying the gun: walking, sprinting and walking with the sights up (m/s).
  walk: 4.1,
  sprint: 6.3,
  aimedWalk: 2.8,
  // A rest counts when the ground or the top of solid cover in front of the
  // gunner (0.3 to 0.8 m out) stands this high above his feet: a parapet at
  // chest height standing, a sandbag or low wall crouched.
  restReach: [0.3, 0.55, 0.8],
  standingRest: [0.95, 1.5] as const,
  crouchedRest: [0.45, 1.0] as const,
};

export type Brace = "prone" | "rested" | undefined;

// The aimed cone (radians) for a light machine gun with its sights up.
export function lmgAimedCone(brace: Brace, crouched: boolean | undefined) {
  if (brace) return lmgRules.bracedAimed;
  return crouched ? lmgRules.crouchedAimed : lmgRules.unbracedAimed;
}

// Ground speed for a light machine gunner, from the rifleman's stride.
export function lmgStride(stride: number, sprinting: boolean, aiming: boolean) {
  if (sprinting) return Math.min(stride, lmgRules.sprint);
  return Math.min(stride, aiming ? lmgRules.aimedWalk : lmgRules.walk);
}

/** The patrol car's Lewis: ticks to change its pan. */
export const carGunReloadTicks = 3.5 * 30;
