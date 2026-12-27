// Gallipoli's great moment (src/moments.ts): the north face of the Nek, thirteen
// metres of it over Malone's Gully, comes down. The tunnellers of both sides had
// driven galleries under these slopes all summer. What is left is a broad bank of
// earth and rock from the floor of the gully to the end of both front trenches,
// where there was one narrow ledge: a third way at a post that had to be rushed
// along its saddle.
import type { Box } from "./map";
import type { MomentPlan } from "./moment-plan";

const top = { x: 12.5, z: -53.6 },
  foot = { x: 9.5, z: -73 };

export function nekSlides(): MomentPlan {
  const rock = (n: number, x: number, z: number, w: number, d: number, h: number): Box => ({
    id: `gp-slide-rock-${n}`,
    x,
    z,
    w,
    d,
    h,
    kind: "rubble",
    landmark: "E",
    maxHp: 700,
  });
  return {
    id: "nek-cliff",
    by: "attacker",
    charge: { x: 1.5, z: -67 },
    opens: 60,
    light: 5,
    cut: 3,
    fuse: 14,
    drop: 3.2,
    fall: { kind: "slide" },
    // Rocks to climb from one to the next behind, clear of the two lines up (slideWay).
    leaves: [
      rock(0, 9.9, -68.6, 1.9, 1.6, 1.4),
      rock(1, 15.8, -66.6, 2.6, 1.8, 1.5),
      rock(2, 5.3, -66, 2.2, 1.7, 1.3),
      rock(3, 10.9, -63.6, 2, 1.5, 1.3),
      rock(4, 17, -61.2, 2, 1.7, 1.2),
      rock(5, 6.2, -60.6, 2.2, 1.6, 1.2),
      rock(6, 11.9, -58.4, 1.8, 1.4, 1.1),
    ],
    ground: { kind: "slide", top, foot, half: 6, high: 27.5, low: 13.8 },
    danger: { a: top, b: foot, r: 6.5, when: "bang" },
    middle: { x: 11, y: 21, z: -63 },
    words: {
      name: "THE CLIFF",
      light: "BRING DOWN THE CLIFF",
      under: "UNDER THE CLIFF",
      done: "THE CLIFF IS DOWN · A NEW WAY UP TO THE NEK",
      weapon: "Landslide",
    },
  };
}

/** Waypoints along the gully to the bank it leaves and up it: a cliff is no way up, so nobody follows them until then. */
export const slideWay = () => [
  { x: -3, z: -71 },
  { x: 0.5, z: -71 },
  ...[-2, 1, 4, 7].map((x) => ({ x, z: -73.8 })),
  ...Array.from({ length: 10 }, (_, k) => {
    const t = -0.05 + (k * 1.15) / 9;
    return [-2.4, 2.4].map((side) => ({ x: foot.x + (top.x - foot.x) * t + side, z: foot.z + (top.z - foot.z) * t }));
  }).flat(),
];
