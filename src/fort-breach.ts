// Fort Vaux's gun turret blown open (src/moments.ts, MomentPlan "breach"). The
// French had packed the real one with explosive, and a shell set it off. Here a
// man lights the charge: the steel lid flies, the roof under it falls into the
// east casemate, and the rubble is a tenth way down, from flag B to flag D.
//
// Men stand on boxes, so the roof and the vault over that corner are built in
// two parts from the start: what stays, and the pieces that fall. What is left
// lies on the floor of the casemate as steps. src/render/fort-breach.ts draws it.
//
// Attacking, the Germans have the turret alone. Where nobody attacks, a way down
// into one side's casemate only would be a present to whoever holds it (in bot
// battles that side won twelve of twelve), so there the observation dome over the
// Barracks goes up with it, each side has a charge of its own, and the fort stays
// the same on both halves. All of it is worked out for the east and turned over.
import type { V3 } from "./engine/vec";
import { box, fortLevels, fortStep, type FortRect, type FortStair } from "./fort-plan";
import { roofHeight } from "./fort-roof";
import type { Box } from "./map";
import type { MomentPlan } from "./moment-plan";
import type { Stairway } from "./stairways";

const { gallery, roof: top } = fortLevels;
/** Every piece that falls is named so. */
export const turretPieces = "fort-turret-";
/** The hole, through roof and vault alike. */
export const breachHole: FortRect = { x0: 22.8, x1: 31.4, z0: -6.6, z1: -7 + (5 * 14) / 12 };
// Nothing lower than this is broken: the casemate's walls stand.
const lowest = gallery + 2.8;
const steps = Math.round((top - gallery) / fortStep.rise);
/** The rubble as a stair, from its foot by flag D up to the roof by flag B. */
export const breachRamp: FortStair = {
  id: "turret",
  axis: "x",
  dir: -1,
  foot: breachHole.x0 + steps * fortStep.run,
  base: gallery,
  steps,
  x0: breachHole.x0,
  x1: breachHole.x0 + steps * fortStep.run,
  z0: breachHole.z0,
  z1: -3.9,
  rubble: true,
};
/** Where the turret stands until then, and where its lid comes down. */
export const turretAt = { x: 24.2, z: -2.6 };
export const lidLies = { x: 19.2, z: -6.9 };

/** The same on the other half of the fort. */
const turnedRect = <R extends FortRect>(r: R): R => ({ ...r, x0: -r.x1, x1: -r.x0 });
const turned = <P extends { x: number }>(p: P): P => ({ ...p, x: -p.x });
/** The turret's hole, and the dome's. */
export const breachHoles = { turret: [breachHole], both: [breachHole, turnedRect(breachHole)] };

/** The boxes of the fort with everything over the holes parted from what stays. */
export const breachable = (boxes: Box[], holes: FortRect[]): Box[] => holes.reduce(partedAt, boxes);
function partedAt(boxes: Box[], h: FortRect): Box[] {
  const piece = (b: Box) => b.id!.replace("fort-", h.x0 > 0 ? turretPieces : `${turretPieces}west-`);
  return boxes.flatMap((b) => {
    const r = { x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: b.z - b.d / 2, z1: b.z + b.d / 2 },
      inside = { x0: Math.max(r.x0, h.x0), x1: Math.min(r.x1, h.x1), z0: Math.max(r.z0, h.z0), z1: Math.min(r.z1, h.z1) };
    if ((b.baseY ?? 0) < lowest || inside.x1 - inside.x0 < 1e-6 || inside.z1 - inside.z0 < 1e-6) return [b];
    // The turret itself, which stands over the edge of it.
    if ((b.baseY ?? 0) >= top) return [{ ...b, id: piece(b) }];
    const part = (id: string, p: FortRect): Box => ({ ...b, ...box(id, p, b.baseY!, b.h), kind: b.kind });
    return [
      part(piece(b), inside),
      ...[
        { ...r, x1: inside.x0 },
        { ...r, x0: inside.x1 },
        { ...inside, z0: r.z0, z1: inside.z0 },
        { ...inside, z0: inside.z1, z1: r.z1 },
      ]
        .filter((p) => p.x1 - p.x0 > 1e-6 && p.z1 - p.z0 > 1e-6)
        .map((p, i) => part(`${b.id}-${i}`, p)),
    ];
  });
}

const rampHeight = (x: number) => Math.max(0, Math.min(steps, Math.floor((breachRamp.foot - x) / fortStep.run) + 1)) * fortStep.rise;
// No shell breaks what is left: it is the way down.
const lasting = 1e6;
const leaf = (id: string, r: FortRect, baseY: number, h: number, walkable = false): Box => ({
  ...box(`fort-breach-${id}`, r, baseY, h),
  maxHp: lasting,
  ...(walkable ? { walkable } : {}),
});
// Beside the ramp the heap falls away in two rough shelves: nobody walks up
// them, and whoever jumps in from the roof comes down by them.
const shelves = [
  { z0: breachRamp.z1, z1: -3.1, under: 1.9 },
  { z0: -3.1, z1: -2.4, under: 3.7 },
].flatMap(({ z0, z1, under }, row) =>
  Array.from({ length: 5 }, (_, i) => {
    const x0 = breachRamp.x0 + i * 1.25,
      h = rampHeight(x0 + 0.625) - under;
    return h > 0.4 ? [leaf(`shelf-${row}-${i}`, { x0, x1: x0 + 1.25, z0, z1 }, gallery, h, true)] : [];
  }).flat(),
);
/** The broken edge of the roof, with room between its lumps to shoot and to jump. */
export const breachRim: (FortRect & { h: number })[] = [
  { x0: 21.9, x1: 22.7, z0: -3.3, z1: -1.3, h: 0.9 },
  { x0: 23.2, x1: 25.9, z0: -1.1, z1: -0.35, h: 0.85 },
  { x0: 27.4, x1: 29.5, z0: -1.1, z1: -0.3, h: 0.95 },
  { x0: 31.5, x1: 32.2, z0: -4.2, z1: -2, h: 0.9 },
  { x0: 25.6, x1: 28.8, z0: -7.5, z1: -6.7, h: 0.8 },
];
const leaves: Box[] = [
  ...Array.from({ length: steps }, (_, i) => {
    const x1 = breachRamp.foot - i * fortStep.run;
    return leaf(`step-${i}`, { ...breachRamp, x0: x1 - fortStep.run, x1 }, gallery, fortStep.rise * (i + 1), true);
  }),
  ...shelves,
  ...breachRim.map(({ h, ...r }, i) => {
    const y = Math.min(...[r.x0, r.x1].flatMap((x) => [r.z0, r.z1].map((z) => roofHeight(x, z))));
    return leaf(`rim-${i}`, r, y, h);
  }),
  // The lid, upside down on the grass: three metres of steel to lie behind.
  leaf("lid", { x0: lidLies.x - 1.6, x1: lidLies.x + 1.6, z0: lidLies.z - 1.6, z1: lidLies.z + 1.6 }, top, 1),
];

const middle = (breachRamp.z0 + breachRamp.z1) / 2;
const onRamp = (x: number, y: number): V3 => ({ x, y, z: middle });
/** For bots: up the rubble and a step off each end of it. Each is looked at again when the ground changes, so they wait here for the blast. */
const points: V3[] = [
  ...Array.from({ length: Math.ceil(steps / 3) }, (_, i) => i * 3)
    .concat(steps - 1)
    .map((i) => onRamp(breachRamp.foot - (i + 0.5) * fortStep.run, gallery + fortStep.rise * (i + 1))),
  ...[0.6, 1.5].flatMap((off) => [onRamp(breachRamp.foot + off, gallery), onRamp(breachRamp.x0 - off, top)]),
];

export const breachPoints = { turret: points, both: [...points, ...points.map(turned)] };

const way: Stairway = { foot: onRamp(breachRamp.foot + 0.6, gallery), head: onRamp(breachRamp.x0 - 0.6, top) };
const charge: V3 = { x: 26.9, z: -2.7, y: top };
// On the roof round the turret, and under it in the casemate.
const danger = { a: turretAt, b: { x: 27.6, z: -3.8 } };
/** The attack's: the Germans', who hold the roof and have to come down off it. */
export const turretMoment: MomentPlan = {
  id: "fort-turret",
  by: "attacker",
  charge,
  opens: 60,
  // It opens a way to the flags under the roof, so bots blow it as soon as the roof is theirs; a player gets the first go at it.
  prompt: { alone: 30, player: 60, phase: 1 },
  light: 4,
  cut: 3,
  fuse: 14,
  pieces: turretPieces,
  drop: 0.6,
  fall: { kind: "breach" },
  leaves,
  ways: [way],
  danger: { ...danger, r: 5, when: "bang" },
  middle: { x: 25.5, y: top - 1, z: -3.2 },
  words: {
    name: "THE GUN TURRET",
    light: "BLOW UP THE TURRET",
    under: "TOO NEAR THE TURRET",
    done: "THE TURRET IS BLOWN OPEN · A NEW WAY DOWN",
    weapon: "Turret charge",
  },
};
/** Where nobody attacks: both go up, whoever lights either. */
export const turretsMoment: MomentPlan = {
  ...turretMoment,
  id: "fort-turrets",
  by: "either",
  charge: turned(charge),
  redCharge: charge,
  leaves: [...leaves, ...leaves.map((b) => ({ ...turned(b), id: `${b.id}-west` }))],
  ways: [way, { foot: turned(way.foot), head: turned(way.head) }],
  danger: { ...turretMoment.danger, also: { a: turned(danger.a), b: turned(danger.b) } },
  middle: { ...turretMoment.middle, x: 0 },
  words: {
    name: "THE FORT'S TWO TURRETS",
    light: "BLOW UP THE TURRETS",
    under: "TOO NEAR A TURRET",
    done: "BOTH TURRETS ARE BLOWN OPEN · TWO NEW WAYS DOWN",
    weapon: "Turret charge",
  },
};
