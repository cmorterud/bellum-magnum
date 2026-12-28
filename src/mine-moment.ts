// The great moments that are a mine going up (src/moments.ts, src/mine.ts): the
// one dug under Ypres, fired from a post in the trenches, and Verdun's powder
// magazine. The mine's own rules do the rest: the warning, the crater, who dies.
import type { Vec } from "./engine/vec";
import type { MapDefinition } from "./map";
import { mineRim, mineShape } from "./mine-shape";
import type { MomentPlan } from "./moment-plan";

export function mineMoment(
  map: MapDefinition,
  at: Vec,
  plan: Pick<MomentPlan, "id" | "by" | "charge" | "opens" | "words"> & Partial<MomentPlan> & { fells?: number },
): Pick<MapDefinition, "mine" | "moment"> {
  const { fells, ...rest } = plan;
  return {
    mine: { x: at.x, z: at.z },
    moment: {
      light: 4,
      cut: 3,
      // The mine's own warning (mineRules.warning), and a moment for it to be heard.
      fuse: 20.1,
      drop: 0,
      fall: { kind: "mine", ...(fells ? { fells } : {}) },
      leaves: [],
      danger: { a: { ...at }, b: { ...at }, r: mineRim(map) + mineShape.crest, when: "bang" },
      middle: { x: at.x, y: map.terrain!.bankHeight, z: at.z },
      ...rest,
    },
  };
}
