import type { FlagJobsPlan } from "../../flag-job-state";
import type { MapDefinition } from "../../map";

// The south lane (src/flag-jobs.ts), one road from Germany's line to Britain's
// rear: the tank lane. Two barricades shut it either side of the sunken lane;
// the A7V waits close behind them, where the lane hides it from the British
// field guns, then goes to the windmill; and at the railhead the
// men blow up the railway gun. Everything is placed from the flags, the road
// and the gun of whichever layout is played (layout.ts).
export function springFlagJobs(map: MapDefinition): FlagJobsPlan {
  const lane = map.sectors.find((s) => s.id === "I")!,
    windmill = map.sectors.find((s) => s.id === "F")!,
    gun = map.siegeGuns![0],
    // The tanks come up along the middle of the road.
    road = map.tankDepot!.red.z,
    block = { z: road, width: 10.5, depth: 1.5 };
  return {
    jobs: [
      {
        flag: "I",
        kind: "road",
        blocks: [
          { id: "east", x: lane.x + 12, ...block },
          { id: "west", x: lane.x - 9, ...block },
        ],
      },
      { flag: "F", kind: "tank", waits: { x: lane.x + 10, z: road }, goal: { x: windmill.x, z: road - 1 } },
      { flag: "C", kind: "gun", gun: 0 },
    ],
    flags: { C: { name: "Railway gun", x: gun.x, z: gun.z + 5 } },
    // Straight behind it Britain's men would come back beside the gun.
    spawns: { C: { blue: { x: gun.x - 6, z: gun.z - 34 } } },
  };
}
