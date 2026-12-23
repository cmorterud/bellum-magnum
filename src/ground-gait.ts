import { coastalRules } from "./coastal-scenery";
import { inFortRect } from "./fort-vaux-map";
import { fieldChurn, trenchChurn } from "./ground-surface";
import { groundHeight, trenchGround, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { craterPonds } from "./no-mans-land";
import { floodDepth } from "./standing-water";
import { streamWater } from "./streams";
import { onDuckboard, rainPace, waterDepth, weatherRules } from "./weather";

// What the ground under a soldier does to how the legs move. Presentation
// only: the simulation already sets the speed (rainPace slows the Ypres
// waders); this only changes the stride that carries it. Flood water gets a
// high-knee wade at a lower cadence, churned mud a heavy plant and a little
// slip, and a slope a lean into the climb or short braking steps down it.
export type GroundGait = {
  // Water over the boots, metres.
  depth: number;
  // 0 firm ground to 1 deep mud.
  mud: number;
  // How hard the water drags at the stride, 0..1, from the simulation's own
  // rain pace: the flooded Ypres trench floor is shallow but heavy going.
  drag: number;
  // Rise per metre east (x) and south (z).
  gx: number;
  gz: number;
};
export const groundGaitRules = {
  // Water this deep (m) is a full wade; shallower is a part one.
  wadeDepth: 0.4,
  // Below this much water the boots just splash.
  splash: 0.04,
  // Fewer, longer strides at a full wade; the swing lifts the boot clear.
  wadeCadence: 0.72,
  wadeLift: 0.2,
  wadeDuty: 0.06,
  wadeLean: 7,
  // Mud: the boot comes up less far, sinks at the plant and slips back a little.
  mudLift: 0.3,
  mudSink: 0.03,
  mudSlip: 0.035,
  // Slopes: the steepest grade that changes the gait further (about 31°).
  maxGrade: 0.6,
  uphillLean: 14,
  downhillLean: 5,
  downhillCadence: 0.45,
  uphillCadence: 0.12,
  downhillSink: 0.05,
  // Resample after this much travel (m), and ease changes in at this rate (1/s).
  resample: 0.35,
  ease: 4,
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// `y` is the soldier's root height, `flood` the Ypres flood level when it rains.
export function groundGait(map: MapDefinition, at: Vec & { y: number }, flood?: number): GroundGait {
  const { x, z } = at,
    ground = groundHeight(x, z, map);
  // Up on a fire step, a floor or a duckboard the ground under the root is
  // not the terrain: no water, no mud.
  const raised = at.y > ground + 0.12;
  let depth = 0,
    mud = 0,
    drag = 0;
  if (map.fort && inFortRect(at, map.fort.water)) depth = Math.max(depth, map.fort.waterHeight - at.y);
  if (!raised && map.terrain) {
    if (flood !== undefined) {
      depth = Math.max(depth, waterDepth(at, map, flood));
      // Mud alone is weatherRules.mudPace; anything slower is the water.
      drag = clamp((weatherRules.mudPace - rainPace(at, map, flood)) / (weatherRules.mudPace - weatherRules.deepWade), 0, 1);
    } else
      for (const pond of craterPonds(map))
        if (Math.abs(x - pond.x) < pond.radius + 2 && Math.abs(z - pond.z) < pond.radius + 2) depth = Math.max(depth, pond.y - ground);
    if (map.flood) depth = Math.max(depth, floodDepth(x, z, map, ground));
    if (map.coast) depth = Math.max(depth, coastalRules.seaLevel - ground);
    if (map.streams) {
      const water = streamWater(x, z, map);
      if (water !== undefined) depth = Math.max(depth, water - ground);
    }
    const boards = ground < 0.08 && onDuckboard(at, map);
    if (!boards)
      mud =
        flood !== undefined
          ? 0.6 + 0.4 * flood
          : trenchGround(map)
            ? trenchChurn(map, x, z) * 0.7
            : map.noMansLand
              ? fieldChurn(map, x, z) * 0.7
              : 0;
  }
  // The gentler of the two one-sided differences on each axis, so a trench
  // wall or a bank beside a soldier on a level floor doesn't read as a hill.
  const d = 0.5,
    grade = (ahead: number, behind: number) => {
      const f = (ahead - ground) / d,
        r = (ground - behind) / d;
      return Math.sign(f) !== Math.sign(r) ? 0 : Math.abs(f) < Math.abs(r) ? f : r;
    };
  return {
    depth: Math.max(0, depth),
    mud: clamp(mud, 0, 1),
    drag,
    gx: grade(groundHeight(x + d, z, map), groundHeight(x - d, z, map)),
    gz: grade(groundHeight(x, z + d, map), groundHeight(x, z - d, map)),
  };
}

// The gait changes for a ground sample, travel direction (unit, world) and
// facing (game yaw: forward is (sin yaw, -cos yaw)).
export type GaitShape = { wade: number; mud: number; uphill: number; downhill: number; lean: number; cadence: number };
export function gaitShape(ground: GroundGait, dirX: number, dirZ: number, yaw: number): GaitShape {
  const r = groundGaitRules;
  const wade = Math.max(ground.drag, clamp((ground.depth - r.splash) / (r.wadeDepth - r.splash), 0, 1));
  const travel = clamp(ground.gx * dirX + ground.gz * dirZ, -r.maxGrade, r.maxGrade) / r.maxGrade;
  const ahead = clamp(ground.gx * Math.sin(yaw) - ground.gz * Math.cos(yaw), -r.maxGrade, r.maxGrade) / r.maxGrade;
  const uphill = Math.max(0, travel),
    downhill = Math.max(0, -travel);
  // Lean into the hill in front of the chest, back off one falling away.
  const lean = ahead >= 0 ? -r.uphillLean * ahead : r.downhillLean * -ahead;
  const cadence = (1 - (1 - r.wadeCadence) * wade) * (1 + r.downhillCadence * downhill + r.uphillCadence * uphill);
  return { wade, mud: ground.mud * (1 - wade), uphill, downhill, lean: lean - r.wadeLean * wade, cadence };
}
export const flatShape = (): GaitShape => ({ wade: 0, mud: 0, uphill: 0, downhill: 0, lean: 0, cadence: 1 });
// Eases one shape toward another, so stepping into a shell hole or onto a
// slope doesn't snap the stride.
export function easeShape(shape: GaitShape, target: GaitShape, dt: number) {
  const t = 1 - Math.exp(-groundGaitRules.ease * Math.max(0, dt));
  for (const key of ["wade", "mud", "uphill", "downhill", "lean", "cadence"] as const) shape[key] += (target[key] - shape[key]) * t;
  return shape;
}
