import { trenchClub } from "./close-quarters";
import type { Soldier } from "./sim-types";
import type { HitZone } from "./weapon-stats";

// How a soldier goes down, picked from what killed him (polish A2 PR 2).
// Presentation only: the simulation has already decided he is dead, and the
// ragdoll still takes over once the fall has played. No gore: the styles
// differ only in how the body moves.
//
//   fall     the default: knees give and the body drops away from the round
//   crumple  a head hit: everything lets go at once and he drops in place
//   spin     a machine-gun burst or several rounds at once: turned by the hits
//   thrown   a shell or grenade: lifted off his feet and thrown back
//   sag      gas, fire, or a wounded man finished slowly: to his knees, then over
//   doubled  a bayonet thrust: doubled over the blade, to his knees, then over
//   driven   a bayonet charge: driven back off his feet by the man behind it
//   pitched  killed at a run: his legs stop and the rest of him doesn't
// A rifle butt spins him away from the blow.
export type DeathStyle = "fall" | "crumple" | "spin" | "thrown" | "sag" | "doubled" | "driven" | "pitched";

// What the renderer saw of the last hits on this soldier before he died.
export type DeathCause = {
  kind?: string;
  // The weapon named by the killing damage (melee: Bayonet, Bayonet charge, Rifle butt).
  weapon?: string;
  zone?: HitZone;
  // The killing weapon is an automatic (a machine gun or flamethrower burst).
  automatic?: boolean;
  // Rounds that struck him in the last half second, the killing one included.
  recentHits?: number;
  // Health he had before the killing hit, and its damage.
  hpBefore?: number;
  amount?: number;
};

export const deathStyleRules = {
  // A finishing hit this small on a man already this hurt is a slow death.
  slowHp: 35,
  slowAmount: 20,
  // Rounds inside the burst window that make a spin.
  burstHits: 2,
  burstTicks: 15,
  // Going faster than this (m/s), he goes on the way he was running.
  running: 3,
};

/** `speed`: how fast he was going, metres a second. */
export function deathStyle(cause: DeathCause | undefined, speed = 0): DeathStyle {
  const style = styleOf(cause);
  return speed > deathStyleRules.running && !["thrown", "doubled", "driven"].includes(style) ? "pitched" : style;
}
function styleOf(cause: DeathCause | undefined): DeathStyle {
  if (!cause) return "fall";
  switch (cause.kind) {
    case "grenade":
    case "artillery":
      return "thrown";
    case "gas":
    case "burn":
    case "flame":
    case "bleed":
      return "sag";
    case "claw":
    case "collapse":
    case "fall":
      return "crumple";
    case "melee":
      return cause.weapon === "Rifle butt" || cause.weapon === trenchClub
        ? "spin"
        : cause.weapon === "Bayonet charge"
          ? "driven"
          : "doubled";
  }
  if (cause.zone === "head") return "crumple";
  if (cause.automatic || (cause.recentHits ?? 1) >= deathStyleRules.burstHits) return "spin";
  if ((cause.hpBefore ?? 100) <= deathStyleRules.slowHp && (cause.amount ?? 100) <= deathStyleRules.slowAmount) return "sag";
  return "fall";
}

/** How fast a man goes on his own legs, metres a second. */
export const onFoot = (p: Pick<Soldier, "vx" | "vz" | "tank" | "sidecar" | "mountedGun" | "downed">) =>
  p.tank !== undefined || p.sidecar !== undefined || p.mountedGun !== undefined || p.downed ? 0 : Math.hypot(p.vx, p.vz);

// Ticks until the ragdoll may take over (fall) and, for a body beyond
// ragdoll range, the further ticks until it lies flat (lie).
export const deathStyleTicks: Record<DeathStyle, { fall: number; lie: number }> = {
  fall: { fall: 16, lie: 14 },
  crumple: { fall: 12, lie: 12 },
  spin: { fall: 20, lie: 14 },
  thrown: { fall: 9, lie: 10 },
  sag: { fall: 34, lie: 18 },
  doubled: { fall: 28, lie: 16 },
  driven: { fall: 14, lie: 12 },
  pitched: { fall: 8, lie: 14 },
};

export type DeathPose = {
  fallen: boolean;
  lying: boolean;
  // Body (pelvis) offsets: metres down, metres along the soldier's own +z
  // (backwards), and degrees: pitch (+ is back), roll, yaw (turn about up).
  drop: number;
  back: number;
  pitch: number;
  roll: number;
  yaw: number;
  // Upper body twist and slump (degrees), leg joints (degrees), and how far
  // the arms have let go of the aim (0..1).
  twist: number;
  slump: number;
  hip: number;
  knee: number;
  ankle: number;
  arm: number;
};

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => {
  v = clamp(v);
  return v * v * (3 - 2 * v);
};

// A body falls as anything heavy does: hardly at first, then faster and faster
// until something stops it. Easing out would set him down like a feather.
export const drop = (v: number) => clamp(v) ** 1.8;
// The last of the way to the ground, for a body beyond ragdoll range: it hits,
// gives a little and lies still.
const land = (v: number) => {
  v = clamp(v);
  return v < 0.75 ? (v / 0.75) ** 1.3 : 1 - 0.05 * Math.sin((Math.PI * (v - 0.75)) / 0.25);
};
/** The shock of the knees striking, 0 to 1 and back, over `length` from `at`. */
export const jar = (t: number, at: number, length: number) => Math.sin(Math.PI * clamp((t - at) / length));

// `hit` is the killing round's direction in the soldier's own space (+z is
// backwards, away from a shooter in front). Without one the body slumps forward.
// For a man pitched over at a run it is the way he was going.
export function deathPose(style: DeathStyle, age: number, hit: { x: number; z: number }): DeathPose {
  const ticks = deathStyleTicks[style];
  const t = clamp(age / ticks.fall),
    b = drop(t);
  const lie = land((age - ticks.fall) / ticks.lie);
  const length = Math.hypot(hit.x, hit.z);
  const back = length > 0.1 ? hit.z / length : -0.6,
    side = length > 0.1 ? hit.x / length : 0;
  const pitchSign = back >= 0 ? 1 : -1;
  const sideSign = side >= 0 ? 1 : -1;
  const base = { fallen: age >= ticks.fall, lying: age >= ticks.fall + ticks.lie };
  switch (style) {
    case "crumple":
      // Everything lets go: straight down through the knees and over to one side, so that he comes to rest
      // stretched out. Square on his knees he would stay there, folded up with his brow on the ground.
      return {
        ...base,
        drop: 0.52 * b + 0.26 * lie,
        back: 0,
        pitch: -16 * b - 62 * lie,
        roll: -sideSign * (26 * b - 20 * lie),
        yaw: sideSign * 20 * b,
        twist: sideSign * 12 * b * (1 - lie),
        slump: -16 * b * (1 - lie),
        hip: 42 * b * (1 - lie) + 10 * lie,
        knee: -100 * b * (1 - lie) - 10 * lie,
        ankle: 50 * b * (1 - lie),
        arm: ease(t * 2.5),
      };
    case "spin": {
      // The burst turns him toward the struck side as the knees give.
      const turn = ease(t / 0.7);
      return {
        ...base,
        drop: 0.36 * b + 0.36 * lie,
        back: 0.12 * back * b,
        pitch: pitchSign * (6 + 14 * Math.abs(back)) * b + pitchSign * 56 * lie,
        roll: -sideSign * 14 * b,
        yaw: sideSign * 115 * turn,
        twist: sideSign * 30 * turn * (1 - lie),
        slump: -10 * b * (1 - lie),
        hip: 45 * b * (1 - lie) + 12 * lie,
        knee: -80 * b * (1 - lie) - 15 * lie,
        ankle: 35 * b * (1 - lie),
        arm: ease(t * 1.6),
      };
    }
    case "thrown": {
      // Off the feet: a short rise and a fast backward throw away from the burst.
      const rise = Math.sin(Math.PI * t);
      return {
        ...base,
        drop: -0.16 * rise + 0.62 * b + 0.1 * lie,
        // Nothing slows him in the air.
        back: (0.75 * t + 0.2 * lie) * pitchSign,
        pitch: pitchSign * (62 * t + 26 * lie),
        roll: -side * 10 * b,
        yaw: 0,
        twist: side * 14 * b,
        slump: 10 * b * (1 - lie),
        hip: -10 * b + 20 * b * (1 - lie),
        knee: -25 * b * (1 - lie),
        ankle: 10 * b,
        arm: ease(t * 3),
      };
    }
    case "sag": {
      // To the knees first, upright and doubled over, then forward onto the face.
      const kneel = drop(t / 0.55),
        over = drop((t - 0.6) / 0.4);
      return {
        ...base,
        drop: 0.44 * kneel + 0.22 * over + 0.14 * lie,
        back: 0,
        pitch: -8 * kneel - 42 * over - 34 * lie,
        roll: 0,
        yaw: 0,
        twist: side * 6 * kneel,
        slump: (-26 * kneel - 14 * jar(t, 0.55, 0.22)) * (1 - lie),
        hip: (12 * kneel + 50 * over) * (1 - lie) + 8 * lie,
        knee: (-105 * kneel - 20 * over) * (1 - lie) - 10 * lie,
        ankle: 40 * kneel * (1 - lie),
        arm: ease(t * 1.2),
      };
    }
    case "doubled": {
      // Folded over the blade where he stands, then down to the knees and over.
      const fold = ease(t / 0.35),
        kneel = drop((t - 0.35) / 0.4),
        over = drop((t - 0.78) / 0.22);
      return {
        ...base,
        // Folding, he also sags back off the blade, so his helmet doesn't
        // come into the striker's face.
        drop: 0.1 * fold + 0.4 * kneel + 0.14 * over + 0.12 * lie,
        back: 0.28 * fold,
        pitch: -22 * fold - 10 * kneel - 30 * over - 26 * lie,
        roll: side * 8 * over,
        yaw: 0,
        twist: side * 10 * fold,
        slump: (-38 * fold - 8 * jar(t, 0.75, 0.18)) * (1 - lie),
        hip: (35 * fold + 30 * kneel) * (1 - lie) + 10 * lie,
        knee: (-20 * fold - 95 * kneel) * (1 - lie) - 10 * lie,
        ankle: 40 * kneel * (1 - lie),
        arm: ease(t * 3),
      };
    }
    case "driven": {
      // Carried back a long step by the charge, then over on his back.
      return {
        ...base,
        drop: 0.3 * b + 0.38 * lie,
        back: 0.55 * t + 0.15 * lie,
        pitch: 24 * b + 52 * lie,
        roll: -side * 8 * b,
        yaw: 0,
        twist: side * 12 * b,
        slump: 14 * b * (1 - lie),
        hip: 30 * b * (1 - lie) + 10 * lie,
        knee: -55 * b * (1 - lie) - 10 * lie,
        ankle: 20 * b * (1 - lie),
        arm: ease(t * 2),
      };
    }
    case "pitched":
      // Tripped by his own legs, one left behind him, and down along his way.
      return {
        ...base,
        drop: 0.34 * b + 0.4 * lie,
        back: 0,
        pitch: back * (50 * b + 34 * lie),
        roll: -side * 46 * b * (1 - lie),
        yaw: sideSign * 14 * b,
        twist: sideSign * 16 * b * (1 - lie),
        slump: -10 * b * (1 - lie),
        hip: -12 * b * (1 - lie),
        knee: -48 * b * (1 - lie) - 8 * lie,
        ankle: 12 * b * (1 - lie),
        arm: ease(t * 2),
      };
    default:
      return {
        ...base,
        drop: 0.42 * b + 0.3 * lie,
        back: 0,
        pitch: pitchSign * (10 + 25 * Math.abs(back)) * b + pitchSign * 50 * lie,
        roll: -side * 18 * b,
        yaw: 0,
        twist: side * 22 * b,
        slump: -14 * b * (1 - lie),
        hip: 55 * b * (1 - lie) + 15 * lie,
        knee: -100 * b * (1 - lie) - 20 * lie,
        ankle: 45 * b * (1 - lie),
        arm: b,
      };
  }
}

// One knee gives before the other: how many ticks ahead of the body the weak
// leg is, and how many behind it the one that still holds.
export const buckle = { weak: 2, strong: -1.5 };

// How hard the ragdoll is shoved when it takes over: a thrown body keeps
// flying, a spun one keeps turning (a sideways push), a crumpled or sagging
// one has little left to give.
export function deathImpulse(style: DeathStyle, impulse: { x: number; y: number; z: number }, yaw: number) {
  const right = { x: Math.cos(yaw), z: Math.sin(yaw) };
  switch (style) {
    case "thrown":
      return { x: impulse.x * 1.6, y: Math.max(impulse.y, 0) + 3, z: impulse.z * 1.6 };
    case "spin": {
      const across = impulse.x * right.x + impulse.z * right.z >= 0 ? 1 : -1;
      return { x: impulse.x * 0.8 + right.x * across * 3, y: impulse.y, z: impulse.z * 0.8 + right.z * across * 3 };
    }
    case "crumple":
      return { x: impulse.x * 0.25, y: impulse.y, z: impulse.z * 0.25 };
    case "sag":
      return { x: impulse.x * 0.2, y: impulse.y, z: impulse.z * 0.2 };
    case "doubled":
      return { x: impulse.x * 0.3, y: impulse.y, z: impulse.z * 0.3 };
    case "driven":
      return { x: impulse.x * 1.4, y: Math.max(impulse.y, 0) + 1, z: impulse.z * 1.4 };
    default:
      return impulse;
  }
}
