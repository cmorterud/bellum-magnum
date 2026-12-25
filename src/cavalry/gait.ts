// How a horse and rider move, as bones: the four gaits, a jump, a fall, a
// drink. The feet lead: each follows its own track over the ground, still
// while it is down, and the leg is bent to reach it, so a horse whose legs run
// on the distance it has covered never slides. Worked out once into a table
// (src/cavalry/riders-view.ts puts it on the graphics chip); nothing here draws.
//
// A horse faces -z, stands on y = 0, and is measured in metres.
import { about, chain, pitched, place, rolled, shift, still, undone, yawed, type P3, type Rigid } from "./rigid";

export type Pace = "stand" | "walk" | "trot" | "canter" | "gallop";
interface Gait {
  /** Metres covered in a whole stride, and the share of it each foot is down. */
  stride: number;
  duty: number;
  /** When each foot comes down, as a share of the stride: left hind, right hind, left fore, right fore. */
  falls: readonly [number, number, number, number];
  lift: number;
  /** How far the back rises and falls, and rocks (radians), and when it is highest and its nose highest. */
  bob: number;
  bobs: 1 | 2;
  high: number;
  rock: number;
  rears: number;
  /** The neck's carriage (radians down from standing) and its nod. */
  neck: number;
  nod: number;
}
export const gaits: Record<Exclude<Pace, "stand">, Gait> = {
  walk: {
    stride: 1.75,
    duty: 0.62,
    falls: [0, 0.5, 0.25, 0.75],
    lift: 0.13,
    bob: 0.018,
    bobs: 2,
    high: 0.2,
    rock: 0.012,
    rears: 0.1,
    neck: 0.06,
    nod: 0.07,
  },
  trot: {
    stride: 2.7,
    duty: 0.4,
    falls: [0, 0.5, 0.5, 0],
    lift: 0.24,
    bob: 0.05,
    bobs: 2,
    high: 0.45,
    rock: 0.01,
    rears: 0,
    neck: 0.02,
    nod: 0.02,
  },
  canter: {
    stride: 3.7,
    duty: 0.32,
    falls: [0, 0.3, 0.32, 0.62],
    lift: 0.32,
    bob: 0.08,
    bobs: 1,
    high: 0.98,
    rock: 0.075,
    rears: 0.1,
    neck: 0.16,
    nod: 0.1,
  },
  gallop: {
    stride: 5.3,
    duty: 0.215,
    falls: [0, 0.12, 0.4, 0.54],
    lift: 0.42,
    bob: 0.095,
    bobs: 1,
    high: 0.88,
    rock: 0.1,
    rears: 0.08,
    neck: 0.4,
    nod: 0.15,
  },
};
const tau = Math.PI * 2;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};
/** Up from 0 at `a` to 1 between `b` and `c` and back to 0 at `d`. */
const swell = (t: number, a: number, b: number, c: number, d: number) => ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c)));
const frac = (v: number) => v - Math.floor(v);

// ---- The horse at rest --------------------------------------------------------

export const horseBones = [
  "body",
  "neck",
  "head",
  "tail",
  "brush",
  "lhThigh",
  "lhGaskin",
  "lhCannon",
  "lhHoof",
  "rhThigh",
  "rhGaskin",
  "rhCannon",
  "rhHoof",
  "lfArm",
  "lfCannon",
  "lfHoof",
  "rfArm",
  "rfCannon",
  "rfHoof",
] as const;
export type HorseBone = (typeof horseBones)[number];
export const horseBone = (name: HorseBone) => horseBones.indexOf(name);

/** Where the joints are when he stands: across, up, back. The left side is -x. */
export const joints = {
  body: [0, 1.15, 0] as P3,
  neck: [0, 1.28, -0.55] as P3,
  poll: [0, 1.93, -1.02] as P3,
  dock: [0, 1.36, 0.77] as P3,
  brush: [0, 1.08, 0.98] as P3,
  // The hind leg hangs from the point of the buttock: hock and cannon stand plumb under it.
  hip: [0.15, 1.17, 0.56] as P3,
  stifle: [0.17, 0.89, 0.4] as P3,
  hock: [0.15, 0.55, 0.79] as P3,
  hindFetlock: [0.14, 0.17, 0.75] as P3,
  elbow: [0.16, 0.95, -0.5] as P3,
  knee: [0.15, 0.53, -0.52] as P3,
  foreFetlock: [0.14, 0.17, -0.5] as P3,
};
const J = joints;
const reach = (a: P3, b: P3) => Math.hypot(b[1] - a[1], b[2] - a[2]);
// Which way a bone points, seen from the side: turning by `pitched(a)` adds a.
const slope = (a: readonly number[], b: readonly number[]) => Math.atan2(b[2] - a[2], b[1] - a[1]);
/** The bone from `from` to `to` at rest, moved to run from `a` toward `b`. */
const swung = (from: P3, to: P3, a: P3, b: P3): Rigid =>
  chain(shift(a[0], a[1], a[2]), pitched(slope(a, b) - slope(from, to)), shift(-from[0], -from[1], -from[2]));

/** The joint between two bones that hang from `a` and end at `b`; `bend` -1 has it stick out forward, 1 back. */
function bent(a: P3, b: P3, l1: number, l2: number, bend: 1 | -1): { mid: P3; end: P3 } {
  const dy = b[1] - a[1],
    dz = b[2] - a[2],
    d = Math.max(Math.abs(l1 - l2) * 1.02, Math.min((l1 + l2) * 0.998, Math.hypot(dy, dz) || 1)),
    u = Math.hypot(dy, dz) || 1,
    uy = dy / u,
    uz = dz / u,
    along = (l1 * l1 - l2 * l2 + d * d) / (2 * d),
    out = Math.sqrt(Math.max(0, l1 * l1 - along * along)) * bend;
  // Across the line from a to b: down the leg, back is +z.
  return {
    mid: [a[0], a[1] + uy * along + uz * out, a[2] + uz * along - uy * out],
    end: [a[0], a[1] + uy * d, a[2] + uz * d],
  };
}

/** Where a fetlock is, and how the foot below it is turned. */
interface Step {
  y: number;
  z: number;
  /** Radians the hoof is flicked back, and the hind cannon tipped (its foot behind the hock). */
  flick: number;
  tip: number;
}
const stand: Record<"hind" | "fore", Step> = {
  hind: { y: J.hindFetlock[1], z: J.hindFetlock[2], flick: 0, tip: 0 },
  fore: { y: J.foreFetlock[1], z: J.foreFetlock[2], flick: 0, tip: 0 },
};
function pose(body: Rigid, neck: number, head: number, side: number, tail: { up: number; sway: number }, steps: readonly Step[]): Rigid[] {
  const out: Rigid[] = [body];
  const neckAt = chain(body, about(J.neck, chain(yawed(side), pitched(-neck))));
  out.push(neckAt, chain(neckAt, about(J.poll, chain(yawed(side * 0.5), pitched(-head)))));
  const dock = chain(body, about(J.dock, chain(yawed(tail.sway), pitched(-tail.up))));
  out.push(dock, chain(dock, about(J.brush, chain(yawed(tail.sway * 0.8), pitched(-tail.up * 0.45)))));
  const inside = undone(body);
  steps.forEach((step, i) => {
    const hind = i < 2,
      s = i % 2 ? 1 : -1,
      at = (p: P3): P3 => [p[0] * s, p[1], p[2]];
    const foot = place(inside, [0, step.y, step.z]);
    if (hind) {
      const hip = at(J.hip),
        stifle = at(J.stifle),
        hock = at(J.hock),
        fetlock = at(J.hindFetlock);
      // The cannon keeps its own tilt; the two bones above it reach for the hock.
      const lay = chain(shift(hock[0], foot[1], foot[2]), pitched(-step.tip), shift(-fetlock[0], -fetlock[1], -fetlock[2]));
      const { mid, end } = bent(hip, place(lay, hock), reach(J.hip, J.stifle), reach(J.stifle, J.hock), -1);
      const low = place(lay, fetlock),
        want = place(lay, hock),
        down: P3 = [hock[0], low[1] + end[1] - want[1], low[2] + end[2] - want[2]];
      out.push(chain(body, swung(hip, stifle, hip, mid)), chain(body, swung(stifle, hock, mid, end)));
      const cannon = chain(body, swung(hock, fetlock, end, down));
      out.push(cannon, chain(cannon, about(fetlock, pitched(-step.flick))));
    } else {
      const elbow = at(J.elbow),
        knee = at(J.knee),
        fetlock = at(J.foreFetlock);
      const { mid, end } = bent(elbow, [elbow[0], foot[1], foot[2]], reach(J.elbow, J.knee), reach(J.knee, J.foreFetlock), -1);
      out.push(chain(body, swung(elbow, knee, elbow, mid)));
      const cannon = chain(body, swung(knee, fetlock, mid, end));
      out.push(cannon, chain(cannon, about(fetlock, pitched(-step.flick))));
    }
  });
  return out;
}

// ---- His gaits ----------------------------------------------------------------

/** A foot's place at a share of the stride: still on the ground while it is down, then up and forward. */
export function footfall(gait: Gait, leg: number, phase: number): Step {
  const hind = leg < 2,
    u = frac(phase - gait.falls[leg]),
    sweep = gait.duty * gait.stride,
    rest = hind ? stand.hind : stand.fore,
    // Hind feet come down well under him, forefeet well out in front, the more so the faster.
    middle = rest.z + (hind ? -0.1 : -0.06) * Math.min(1, gait.stride / 3.7);
  if (u < gait.duty) {
    const t = u / gait.duty;
    return {
      y: rest.y - 0.035 * Math.sin(Math.PI * t),
      z: middle + sweep * (t - 0.5),
      flick: ease((t - 0.7) / 0.3) * 0.5,
      tip: mix(-0.22, 0.5, t),
    };
  }
  const v = (u - gait.duty) / (1 - gait.duty),
    // It trails a little as it leaves the ground and reaches out before it comes back to meet it.
    trail = sweep * 0.22 * Math.sin(Math.PI * Math.min(1, v / 0.3)) * (v < 0.3 ? 1 : 0),
    out = sweep * 0.2 * Math.sin(Math.PI * Math.max(0, (v - 0.62) / 0.38));
  const fold = swell(v, 0, 0.34, 0.5, 0.86);
  return {
    y: rest.y + gait.lift * (hind ? 0.72 : 1) * fold + gait.lift * 0.22 * swell(v, 0.45, 0.72, 0.8, 1),
    z: middle + sweep * (0.5 - ease(v)) + trail - out,
    flick: mix(0.5, 0, ease(v / 0.9)) + 1.25 * fold,
    tip: mix(0.5, -0.22, ease(v)) + (hind ? 0.75 * fold : 0),
  };
}
/** The horse at a share of his stride. */
export function gaitPose(pace: Exclude<Pace, "stand">, phase: number): Rigid[] {
  const g = gaits[pace],
    up = g.bob * Math.cos(tau * g.bobs * (phase - g.high)),
    rock = g.rock * Math.cos(tau * (phase - g.rears)),
    fast = Math.min(1, g.stride / 5.3);
  const body = chain(shift(0, up - 0.05 * fast, 0), about(J.body, pitched(rock)));
  // The head reaches out as the forehand comes down and gathers as it rises.
  const nod = g.neck - g.nod * Math.cos(tau * g.bobs * (phase - g.rears) + 0.5);
  return pose(
    body,
    nod,
    -nod * 0.62 + g.nod * 0.3 * Math.sin(tau * phase),
    0,
    { up: 0.1 + 0.85 * fast ** 2 + 0.1 * Math.sin(tau * phase), sway: 0.1 * Math.sin(tau * phase + 1) },
    [0, 1, 2, 3].map((leg) => footfall(g, leg, phase)),
  );
}
/** Standing about: he shifts, nods and swishes. `t` goes round from 0 to 1. */
export function standPose(t: number): Rigid[] {
  const paw = swell(t, 0.52, 0.58, 0.62, 0.7) + swell(t, 0.7, 0.76, 0.79, 0.86);
  return pose(
    chain(shift(0.008 * Math.sin(tau * t), -0.004 + 0.004 * Math.cos(tau * 2 * t), 0), about(J.body, rolled(0.008 * Math.sin(tau * t)))),
    0.05 * Math.sin(tau * t) + 0.16 * swell(t, 0.2, 0.26, 0.3, 0.4),
    0.05 * Math.sin(tau * 2 * t + 1) - 0.2 * swell(t, 0.24, 0.28, 0.32, 0.4),
    0.12 * Math.sin(tau * t + 0.6),
    { up: 0.05, sway: 0.35 * Math.sin(tau * 3 * t) * swell(t, 0, 0.1, 0.35, 0.5) },
    [stand.hind, stand.hind, stand.fore, { ...stand.fore, y: stand.fore.y + 0.22 * paw, z: stand.fore.z - 0.12 * paw, flick: 0.7 * paw }],
  );
}
/** Over a trench: gathered on his hocks at 0, stretched flat at the middle, reaching for the ground at 1. */
export function jumpPose(t: number): Rigid[] {
  const off = 1 - ease(t / 0.35),
    down = ease((t - 0.55) / 0.45),
    tuck = swell(t, 0, 0.3, 0.55, 0.95);
  const body = chain(shift(0, -0.04, 0), about(J.body, pitched(0.3 * off - 0.24 * down)));
  const fore = (lead: number): Step => ({
    y: J.foreFetlock[1] + 0.52 * tuck + 0.1 * down + 0.12 * off,
    z: J.foreFetlock[2] - 0.12 - 0.2 * tuck - (0.42 + lead) * down,
    flick: 1.9 * tuck,
    tip: 0,
  });
  const hind = (lead: number): Step => ({
    y: J.hindFetlock[1] + 0.34 * ease(t / 0.4) * (1 - 0.35 * down) + 0.12 * down,
    z: J.hindFetlock[2] + mix(0.42, 0.12, ease((t - 0.3) / 0.7)) + lead,
    flick: 0.9 * ease(t / 0.3),
    tip: mix(0.7, 1.15, tuck) * (1 - 0.4 * down),
  });
  return pose(body, 0.3 + 0.22 * tuck - 0.2 * down, -0.26, 0, { up: 0.8, sway: 0 }, [hind(0), hind(0.07), fore(0), fore(-0.12)]);
}
/** Hit at a gallop: the forelegs go, he pitches on to his chest, rolls and lies still from about 0.8 on. */
export function fallPose(t: number): Rigid[] {
  const knees = ease(t / 0.22),
    over = ease((t - 0.12) / 0.4),
    rest = ease((t - 0.45) / 0.4),
    // The quarters come up as the chest digs in, then all of him goes down on his side.
    pitch = -0.62 * swell(t, 0.04, 0.24, 0.34, 0.66),
    bounce = 0.05 * swell(t, 0.5, 0.58, 0.6, 0.72);
  const lie = mix(0, Math.PI / 2 - 0.09, over),
    low = mix(0, 0.88, ease((t - 0.02) / 0.42));
  const body = chain(shift(0.35 * over, bounce - low, 0), about(J.body, chain(pitched(pitch), rolled(lie))));
  const kick = swell(t, 0.3, 0.42, 0.5, 0.9);
  // His legs are his own once he is off them: laid out from the body, not the ground.
  const from = (step: Step): Step => {
    const p = place(body, [0, step.y, step.z]);
    return { ...step, y: p[1], z: p[2] };
  };
  const fore = (k: number): Step =>
    from({
      y: J.foreFetlock[1] + mix(0, 0.5, knees) - 0.3 * rest + 0.1 * kick * k,
      z: J.foreFetlock[2] + mix(0, 0.34, knees) - (0.42 + 0.16 * k) * rest,
      flick: 1.2 * knees - 0.7 * rest,
      tip: 0,
    });
  const hind = (k: number): Step =>
    from({
      y: J.hindFetlock[1] + 0.12 * kick * k,
      z: J.hindFetlock[2] + 0.35 * knees - (0.3 - 0.2 * k) * rest,
      flick: 0.5,
      tip: 0.5 - 0.3 * rest,
    });
  return pose(body, 0.45 * knees - 0.15 * rest, -0.4 * knees + 0.25 * rest, -0.35 * over + 0.2 * rest, { up: 0.4 - 0.3 * rest, sway: 0 }, [
    hind(1),
    hind(-0.6),
    fore(1),
    fore(-0.7),
  ]);
}
/** At the trough: neck down, swallowing. */
export function drinkPose(t: number): Rigid[] {
  const sip = 0.03 * Math.sin(tau * 3 * t);
  return pose(
    chain(shift(0, -0.02, 0), about(J.body, pitched(-0.035))),
    1.42 + sip,
    -0.42 + sip,
    0.05 * Math.sin(tau * t),
    { up: 0.05, sway: 0.4 * Math.sin(tau * 2 * t) * swell(t, 0.1, 0.2, 0.5, 0.7) },
    [stand.hind, stand.hind, stand.fore, { ...stand.fore, z: stand.fore.z - 0.18 }],
  );
}

// ---- The rider ------------------------------------------------------------------

export const riderBones = ["seat", "chest", "face", "cape", "hem", "rArm", "rFore", "blade", "lArm", "lFore", "lLeg", "rLeg"] as const;
export type RiderBone = (typeof riderBones)[number];
export const riderBone = (name: RiderBone) => riderBones.indexOf(name);
/** His joints as he sits upright, in the horse's own measure; arms hang straight down. */
export const riderJoints = {
  seat: [0, 1.6, 0.02] as P3,
  neck: [0, 2.17, 0] as P3,
  cape: [0, 2.02, 0.18] as P3,
  hem: [0, 1.76, 0.2] as P3,
  // The regular soldiers' arms, a little drawn in: their parts are his (src/cavalry/rider-shape.ts).
  shoulder: [0.25, 2.09, 0.005] as P3,
  elbow: [0.27, 1.77, 0.005] as P3,
  hand: [0.27, 1.45, 0.005] as P3,
  hip: [0.13, 1.58, -0.04] as P3,
};
/** How far down from the saddle his boots stand. */
export const riderAfoot = 0.66;
const R = riderJoints;
interface Sit {
  /** Out of the saddle (metres), leaning forward, turned to his right, and his head brought up against it. */
  rise: number;
  lean: number;
  turn: number;
  /** The sword arm: forward and up, out from the side; the elbow's bend; the blade's own turn in his hand. */
  arm: { fore: number; out: number; bend: number; wrist: number; twist: number };
  rein: number;
  /** The cloak, streaming back from the shoulders. */
  cape: number;
  flap: number;
}
function sit(o: Sit): Rigid[] {
  const seat = shift(0, o.rise, -o.lean * 0.05),
    chest = chain(seat, about(R.seat, chain(yawed(-o.turn), pitched(-o.lean)))),
    face = chain(chest, about(R.neck, chain(yawed(o.turn * 0.4), pitched(o.lean * 0.85))));
  const cape = chain(chest, about(R.cape, pitched(-o.cape + o.lean * 0.7))),
    hem = chain(cape, about(R.hem, pitched(-o.flap)));
  const arm = (side: 1 | -1, fore: number, out: number, bend: number, inward = 0) => {
    const at = (p: P3): P3 => [p[0] * side, p[1], p[2]],
      upper = chain(chest, about(at(R.shoulder), chain(pitched(fore + o.lean * 0.6), rolled(out * side))));
    return [upper, chain(upper, about(at(R.elbow), chain(yawed(inward * side), pitched(bend))))] as const;
  };
  const right = arm(1, o.arm.fore, o.arm.out, o.arm.bend),
    left = arm(-1, o.rein, 0.03, 1.15 - o.rein * 0.4, 0.5);
  const leg = (side: 1 | -1) => chain(shift(0, o.rise * 0.45, 0), about([R.hip[0] * side, R.hip[1], R.hip[2]], pitched(-o.lean * 0.12)));
  const blade = chain(right[1], about(R.hand, chain(yawed(o.arm.twist), pitched(o.arm.wrist))));
  return [seat, chest, face, cape, hem, right[0], right[1], blade, left[0], left[1], leg(-1), leg(1)];
}
const afoot = (o: Sit) => sit(o).map((m) => chain(shift(0, -riderAfoot, 0), m));
// The sabre lies along his forearm's way when `wrist` is 0, that is straight down with his arm at his side.
const carry = { fore: 0.12, out: 0.12, bend: 1.35, wrist: 1.65, twist: 0 };
const point = { fore: 1.28, out: 0.16, bend: 0.22, wrist: 0.12, twist: 0 };
type Arm = Sit["arm"];
const between = (a: Arm, b: Arm, t: number): Arm => ({
  fore: mix(a.fore, b.fore, t),
  out: mix(a.out, b.out, t),
  bend: mix(a.bend, b.bend, t),
  wrist: mix(a.wrist, b.wrist, t),
  twist: mix(a.twist, b.twist, t),
});

export type RiderClip = "easy" | "post" | "carry" | "point" | "low" | "draw" | "cutRight" | "cutLeft" | "thrown" | "serve" | "guard";
/** How far he folds and streams at each clip's pace, going round with the horse's stride. */
export function riderPose(clip: RiderClip, t: number): Rigid[] {
  const beat = Math.sin(tau * t),
    ride = (lean: number, rise: number, arm: Arm, cape: number, bump: number): Sit => ({
      rise: rise + bump * Math.cos(tau * (t - 0.38)),
      lean: lean + bump * 0.9 * Math.cos(tau * (t - 0.05)),
      turn: 0,
      arm: { ...arm, fore: arm.fore + bump * 0.8 * beat, bend: arm.bend - bump * beat },
      rein: 0.35 + bump * 1.6 * Math.cos(tau * (t - 0.6)),
      cape: cape + 0.1 * cape * Math.sin(tau * 2 * t),
      flap: 0.16 * cape * Math.sin(tau * 2 * t - 1.3),
    });
  switch (clip) {
    case "easy":
      return sit(ride(0.03, 0, { fore: 0.1, out: 0.1, bend: 1.2, wrist: 2.05, twist: 0 }, 0.06, 0.012));
    case "post":
      // Rising to the trot: up on one pair of feet and down on the other.
      return sit({ ...ride(0.14, 0.05, carry, 0.3, 0.02), rise: 0.045 + 0.045 * Math.cos(tau * t) });
    case "carry":
      return sit(ride(0.3, 0.05, carry, 0.75, 0.035));
    case "point":
      return sit(ride(0.62, 0.08, point, 1.25, 0.05));
    case "low":
      return sit(ride(1.02, 0.03, { fore: 0.5, out: 0.2, bend: 0.6, wrist: 0.4, twist: 0 }, 1.05, 0.04));
    case "draw": {
      // Across to the hilt at his left hip, out, and up over his head before it comes to the shoulder.
      const hilt: Arm = { fore: 0.35, out: -0.5, bend: 1.3, wrist: -1.4, twist: 0.6 },
        high: Arm = { fore: 2.5, out: 0.25, bend: 0.25, wrist: 0.35, twist: 0 };
      const from: Arm = { fore: 0.1, out: 0.1, bend: 1.2, wrist: -1.2, twist: 0 };
      const arm =
        t < 0.3
          ? between(from, hilt, ease(t / 0.3))
          : t < 0.62
            ? between(hilt, high, ease((t - 0.3) / 0.32))
            : between(high, carry, ease((t - 0.72) / 0.28));
      return sit({ ...ride(0.04, 0, arm, 0.1, 0), turn: -0.25 * swell(t, 0, 0.25, 0.35, 0.6) });
    }
    case "cutRight":
    case "cutLeft": {
      // Up over the shoulder, down and through, and back to the carry.
      const left = clip === "cutLeft",
        high: Arm = { fore: 2.35, out: left ? 0.7 : 0.35, bend: 1.1, wrist: 0.7, twist: 0 },
        low: Arm = { fore: left ? 0.75 : -0.35, out: left ? -0.75 : 0.65, bend: 0.12, wrist: 0.1, twist: left ? 0.5 : -0.3 };
      const arm =
        t < 0.28
          ? between(carry, high, ease(t / 0.28))
          : t < 0.55
            ? between(high, low, ((t - 0.28) / 0.27) ** 1.4)
            : between(low, carry, ease((t - 0.6) / 0.4));
      const swing = swell(t, 0.2, 0.42, 0.6, 0.95);
      return sit({ ...ride(0.4, 0.06, arm, 0.85, 0), lean: 0.4 + 0.22 * swing, turn: (left ? -0.75 : 0.55) * swing });
    }
    // On foot, by the guns: his seat let down until his boots are on the ground.
    case "guard":
      return afoot({
        ...ride(0.02, 0, { fore: -0.12, out: 0.1, bend: 0.5, wrist: 0, twist: 0 }, 0.05, 0),
        turn: 0.14 * Math.sin(tau * t),
        rein: -0.1 + 0.05 * beat,
      });
    case "serve": {
      // Bent to the breech: a round up from the trail, home, and clear of the recoil.
      const lift = swell(t, 0, 0.18, 0.26, 0.46),
        ram = swell(t, 0.3, 0.42, 0.5, 0.7);
      return afoot({
        ...ride(0.12, 0, { fore: 0.5 + 0.7 * ram, out: 0.12, bend: 1.15 - 0.7 * ram + 0.3 * lift, wrist: 0, twist: 0 }, 0.08, 0),
        lean: 0.12 + 0.55 * lift + 0.2 * ram,
        turn: 0.7 * lift - 0.15 * ram,
        rein: 0.45 + 0.6 * ram,
      });
    }
    case "thrown": {
      // Over the horse's shoulder and on to the ground, where he stays.
      const go = ease(t / 0.75),
        down = Math.min(1, t / 0.8),
        spin = chain(
          shift(-0.7 * go, -1.42 * down ** 2 + 0.35 * Math.sin(Math.PI * down), -1.9 * go),
          about([0, 1.75, 0], chain(pitched(-Math.PI * 0.54 * go), rolled(0.5 * go))),
        );
      return sit({
        ...ride(
          0.2 + 0.25 * Math.sin(Math.PI * down),
          0,
          { fore: 1.6 * go, out: 0.8 * go, bend: 0.4, wrist: 0.5, twist: 0 },
          0.4 * (1 - go),
          0,
        ),
        rein: 1.4 * go,
      }).map((m) => chain(spin, m));
    }
  }
}

// ---- The table --------------------------------------------------------------------

/** Rows a clip takes; a clip that goes round comes back to its first after its last. */
export const clipRows = { stand: 96, walk: 48, trot: 48, canter: 48, gallop: 48, jump: 24, fall: 40, drink: 48 } as const;
export type HorseClip = keyof typeof clipRows;
export const riderRows = {
  easy: 24,
  post: 24,
  carry: 24,
  point: 24,
  low: 24,
  draw: 48,
  cutRight: 24,
  cutLeft: 24,
  thrown: 40,
  serve: 48,
  guard: 32,
} as const satisfies Record<RiderClip, number>;
const round = new Set<HorseClip | RiderClip>([
  "stand",
  "walk",
  "trot",
  "canter",
  "gallop",
  "drink",
  "easy",
  "post",
  "carry",
  "point",
  "low",
  "serve",
  "guard",
]);

const starts = <K extends string>(rows: Record<K, number>, from: number) => {
  const out = {} as Record<K, number>;
  for (const key of Object.keys(rows) as K[]) {
    out[key] = from;
    from += rows[key];
  }
  return { out, end: from };
};
const horseStarts = starts(clipRows, 0),
  riderStarts = starts(riderRows, horseStarts.end);
export const tableRows = riderStarts.end;
/** The most bones a row holds. */
export const tableBones = horseBones.length;
/** The row of a clip at a share of it from 0 to 1. */
export function clipRow(clip: HorseClip, t: number) {
  const n = clipRows[clip];
  return horseStarts.out[clip] + (round.has(clip) ? Math.floor(frac(t) * n) : Math.round(Math.max(0, Math.min(1, t)) * (n - 1)));
}
export function riderRow(clip: RiderClip, t: number) {
  const n = riderRows[clip];
  return riderStarts.out[clip] + (round.has(clip) ? Math.floor(frac(t) * n) : Math.round(Math.max(0, Math.min(1, t)) * (n - 1)));
}
export function horsePose(clip: HorseClip, t: number): Rigid[] {
  if (clip === "stand") return standPose(t);
  if (clip === "jump") return jumpPose(t);
  if (clip === "fall") return fallPose(t);
  if (clip === "drink") return drinkPose(t);
  return gaitPose(clip, t);
}
/** Every pose, twelve numbers a bone and a row a pose. */
export function poseTable(): Float32Array {
  const width = tableBones * 12,
    out = new Float32Array(width * tableRows);
  const fill = (row: number, bones: Rigid[]) => {
    for (let i = 0; i < tableBones; i++) out.set(bones[i] ?? still, row * width + i * 12);
  };
  const lay = <K extends HorseClip | RiderClip>(
    rows: Record<K, number>,
    from: Record<K, number>,
    make: (clip: K, t: number) => Rigid[],
  ) => {
    for (const clip of Object.keys(rows) as K[])
      for (let i = 0; i < rows[clip]; i++) fill(from[clip] + i, make(clip, i / (round.has(clip) ? rows[clip] : rows[clip] - 1)));
  };
  lay(clipRows, horseStarts.out, horsePose);
  lay(riderRows, riderStarts.out, riderPose);
  return out;
}
