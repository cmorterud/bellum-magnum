// The guns made in Blender (art/): which file each weapon is, and where it
// differs from the gun the game's designs describe (src/weapon-design.ts).
// The hands take hold where the designs say unless a gun moves them here.
import type { V3 } from "../engine/vec";
import type { HandHold } from "../view-reload";

type At = [number, number, number];
/** Where this gun differs from the one the game's designs describe. */
export interface OwnGun {
  /** How high the bore runs above the gun's own middle line. */
  bore: number;
  /** Where the barrel ends, for the flash, if not where the design's does. */
  muzzle?: number;
  /** The height of its sights, if not the design's. The eye goes there; where rounds start from stays the design's. */
  sight?: number;
  /** The line the bolt turns about, or the hinge a revolver tips open on. */
  axis?: V3;
  /** Its bolt only turns and never slides (the Luger's toggle), and breaks at these two pins: the knee and the breech block's. */
  toggle?: { knee: At; pin: At };
  /** The bolt's knob, from the design's `actionOrigin`. */
  knob?: At;
  trigger?: At;
  /** How far the left hand's hold moves. */
  grip?: V3;
  /** How much further along each part the hands take hold in a reload (src/view-reload.ts). */
  holds?: Partial<Record<HandHold, At>>;
  /** Where a clip stands while the thumb strips it. */
  seat?: V3;
}
export interface BlenderGun extends OwnGun {
  /** `public/models/<file>.glb`. */
  file: string;
  weapons: string[];
  /** What some of them carry besides: a file of its own, in the same frame. */
  fitted?: Record<string, string>;
}
/** A rifle's bolt, turning about its own middle, its knob `out` to the right and `down`. */
const bolt = (bore: number, out: number, down = 0, back = 0) => ({
  bore,
  axis: { x: 0, y: bore, z: 0.13 },
  knob: [out - 0.036, bore - down - 0.045, back] as At,
});

export const blenderGuns: BlenderGun[] = [
  {
    file: "smle",
    weapons: ["SMLE Mk III", "Scoped SMLE", "SMLE Mk III · AP"],
    fitted: { "Scoped SMLE": "scope" },
    ...bolt(0.066, 0.058, 0.066, 0.0105),
    trigger: [0, -0.008, 0.14],
    grip: { x: 0.004, y: 0.058, z: 0 },
    seat: { x: 0, y: 0.125, z: 0.044 },
  },
  {
    file: "gewehr98",
    weapons: ["Gewehr 98", "Scoped Gewehr 98"],
    fitted: { "Scoped Gewehr 98": "scope" },
    ...bolt(0.076, 0.082),
    trigger: [0, -0.002, 0.15],
    grip: { x: 0.006, y: 0.066, z: 0 },
    seat: { x: 0, y: 0.135, z: 0.094 },
  },
  {
    file: "kar98az",
    weapons: ["Karabiner 98AZ"],
    ...bolt(0.076, 0.0525, 0.0585),
    trigger: [0, -0.002, 0.15],
    grip: { x: 0.006, y: 0.066, z: 0 },
    seat: { x: 0, y: 0.135, z: 0.094 },
  },
  {
    file: "mauser1903",
    weapons: ["Mauser 1903", "Scoped Mauser 1903"],
    fitted: { "Scoped Mauser 1903": "scope" },
    ...bolt(0.076, 0.082),
    trigger: [0, -0.002, 0.15],
    grip: { x: 0.006, y: 0.066, z: 0 },
    seat: { x: 0, y: 0.135, z: 0.094 },
  },
  {
    file: "berthier",
    weapons: ["Berthier Mle 1916", "Berthier Mle 1916 · AP"],
    ...bolt(0.074, 0.083),
    trigger: [0, 0.002, 0.15],
    grip: { x: 0.006, y: 0.064, z: 0 },
  },
  {
    file: "berthier_carbine",
    weapons: ["Berthier Mle 1892 M16"],
    ...bolt(0.074, 0.083),
    trigger: [0, 0.002, 0.15],
    grip: { x: 0.006, y: 0.064, z: 0 },
  },
  {
    file: "lebel",
    weapons: ["Scoped Lebel"],
    fitted: { "Scoped Lebel": "scope" },
    ...bolt(0.074, 0.083),
    trigger: [0, 0.002, 0.148],
    grip: { x: 0.006, y: 0.064, z: 0 },
  },
  {
    file: "tankgewehr",
    weapons: ["Tankgewehr M1918"],
    ...bolt(0.076, 0.103, 0, 0.034),
    trigger: [0, -0.002, 0.164],
    grip: { x: 0.006, y: 0.05, z: 0 },
  },
  {
    file: "webley",
    weapons: ["Webley Mk VI"],
    bore: 0.04,
    muzzle: -0.178,
    sight: 0.0655,
    axis: { x: 0, y: -0.0105, z: -0.02 },
    grip: { x: 0.032, y: -0.012, z: -0.006 },
    holds: { bolt: [0, 0, 0.08] },
  },
  {
    file: "luger",
    weapons: ["P08 Luger"],
    bore: 0.036,
    muzzle: -0.146,
    sight: 0.056,
    axis: { x: 0, y: 0.0365, z: 0.104 },
    toggle: { knee: [0, 0.0365, 0.06], pin: [0, 0.0365, 0.016] },
    grip: { x: 0.032, y: -0.012, z: 0 },
  },
  { file: "ruby", weapons: ["Ruby"], bore: 0.036, muzzle: -0.084, sight: 0.0555, grip: { x: 0.032, y: -0.012, z: -0.01 } },
  { file: "c96", weapons: ["Mauser C96"], bore: 0.044, muzzle: -0.214, sight: 0.066, grip: { x: 0.032, y: -0.012, z: -0.01 } },
  { file: "lewis", weapons: ["Lewis Mk I"], bore: 0.036, grip: { x: 0.004, y: 0, z: -0.02 } },
];
export const blenderGun = (weapon: string | undefined) => blenderGuns.find((g) => weapon && g.weapons.includes(weapon));
