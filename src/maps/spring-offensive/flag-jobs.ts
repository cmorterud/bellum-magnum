import type { FlagJobsPlan } from "../../flag-job-state";

// The south lane (src/flag-jobs.ts), one road from Germany's line to Britain's
// rear: the tank lane, z 57 to 67. Two barricades shut it either side of the
// sunken lane; the A7V waits behind them, then goes to the windmill; and at the
// railhead the men blow up the railway gun beside it.
export const springFlagJobs: FlagJobsPlan = {
  jobs: [
    {
      flag: "I",
      kind: "road",
      blocks: [
        { id: "east", x: 58, z: 62, width: 10.5, depth: 1.5 },
        { id: "west", x: 37, z: 62, width: 10.5, depth: 1.5 },
      ],
    },
    { flag: "F", kind: "tank", waits: { x: 66, z: 62 }, goal: { x: 4, z: 61 } },
    { flag: "C", kind: "gun", gun: 0 },
  ],
  flags: { C: { name: "Railway gun", x: -124, z: 53 } },
  // Straight behind it Britain's men would come back beside the gun.
  spawns: { C: { blue: { x: -130, z: 14 } } },
};
