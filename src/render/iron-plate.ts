// The iron trooper's steel on a soldier: a breastplate with overlapping belly
// plates, shoulder guards, a brow plate on the helmet and guards on the
// thighs. Built when a man puts it on and taken away when it is shot off, so
// the hundred others carry nothing for it.
import type * as pc from "playcanvas";
import type { Renderer } from "../rendering";
import type { SoldierRig } from "./shared";

const steel = "#474c51",
  dark = "#33373b",
  rivet = "#8d9296";
type Plate = readonly [
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  colour: string,
  tilt?: readonly [number, number, number],
];

// A band of flat plates bent round the front of him: `r` out from the middle, over `reach` degrees either side.
function band(y: number, h: number, r: number, reach: number, colour: string, z = 0, lean = 0): Plate[] {
  const step = (reach * 2) / 4,
    w = 2 * r * Math.sin(((step / 2) * Math.PI) / 180) + 0.012;
  return [-2, -1, 0, 1, 2].map((k): Plate => {
    const a = (k * step * Math.PI) / 180;
    return [Math.sin(a) * r, y, z - Math.cos(a) * r, w, h, 0.028, colour, [lean, -k * step, 0]];
  });
}
const body: readonly Plate[] = [
  // The breastplate, a collar standing off his neck, and three lames down over the belly.
  ...band(0.3, 0.36, 0.285, 74, steel),
  ...band(0.505, 0.09, 0.2, 70, dark, -0.01),
  ...band(0.085, 0.13, 0.295, 66, dark),
  ...band(-0.02, 0.13, 0.305, 62, steel),
  ...band(-0.125, 0.13, 0.315, 56, dark),
  // The brow plate bolted across his helmet.
  ...band(0.775, 0.13, 0.165, 62, steel, -0.02),
  ...[-1, 1].flatMap((side): Plate[] => [
    [side * 0.27, 0.485, -0.01, 0.2, 0.045, 0.3, steel, [0, 0, -side * 26]],
    [side * 0.355, 0.385, -0.01, 0.035, 0.18, 0.27, dark, [0, 0, side * 6]],
    [side * 0.1, 0.43, -0.3, 0.026, 0.026, 0.014, rivet],
    [side * 0.1, 0.18, -0.3, 0.026, 0.026, 0.014, rivet],
    [side * 0.05, 0.775, -0.2, 0.022, 0.022, 0.014, rivet],
  ]),
];
const thigh: readonly Plate[] = [
  [0, -0.19, -0.13, 0.2, 0.27, 0.03, steel, [-4, 0, 0]],
  [0, -0.36, -0.125, 0.18, 0.12, 0.03, dark, [6, 0, 0]],
];

function fix(self: Renderer, parent: pc.Entity, [x, y, z, w, h, d, colour, tilt]: Plate) {
  const e = self.cube("iron plate", x, y, z, w, h, d, colour, false, parent);
  if (tilt) e.setLocalEulerAngles(...tilt);
  return e;
}

export function poseIronPlate(self: Renderer, rig: SoldierRig, on: boolean) {
  if (on === !!rig.ironPlate) return;
  if (!on) {
    for (const e of rig.ironPlate!) e.destroy();
    rig.ironPlate = undefined;
    return;
  }
  const group = self.batchGroup;
  // Never part of a batch: it comes and goes with one man.
  self.batchGroup = -1;
  rig.ironPlate = [...body.map((p) => fix(self, rig.upper, p)), ...rig.legs.flatMap((leg) => thigh.map((p) => fix(self, leg.hip, p)))];
  self.batchGroup = group;
}
