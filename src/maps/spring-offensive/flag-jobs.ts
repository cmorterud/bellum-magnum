import type { FlagJobsPlan } from "../../flag-job-state";
import type { Box, MapDefinition } from "../../map";

// The south lane (src/flag-jobs.ts), one road from Germany's line to Britain's
// rear: the tank lane. Two barricades shut it either side of the sunken lane;
// the A7V waits close behind them, where the lane hides it from the British
// field guns, then goes to the windmill; and at the railhead the
// men blow up the railway gun. Everything is placed from the flags, the road
// and the gun of whichever layout is played (layout.ts).
//
// The other two lanes' are on trial behind a link (`everyLane`): in the centre
// they cut the redoubt's phone cable, clear three houses of the village and
// steal the maps from the manor; in the north the quarry stays a plain flag,
// then explosives go to the brickworks' kiln and the keep's pillbox is broken open.
const boxesOf = (map: MapDefinition, starts: string) => map.boxes.filter((b) => b.id?.startsWith(starts));
function outline(boxes: Box[]) {
  const x0 = Math.min(...boxes.map((b) => b.x - b.w / 2)),
    x1 = Math.max(...boxes.map((b) => b.x + b.w / 2)),
    z0 = Math.min(...boxes.map((b) => b.z - b.d / 2)),
    z1 = Math.max(...boxes.map((b) => b.z + b.d / 2));
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, wide: x1 - x0, deep: z1 - z0 };
}
function otherLanes(map: MapDefinition): FlagJobsPlan["jobs"] {
  const at = (id: string) => map.sectors.find((s) => s.id === id)!,
    house = (id: string, name: string, rooms: [number, number][]) => {
      const { x, z, wide, deep } = outline(boxesOf(map, `kit-${id}-`));
      return { name, x, z, width: wide, depth: deep, rooms: rooms.map(([dx, dz]) => ({ x: x + dx, z: z + dz })) };
    };
  const hill = at("H"),
    kiln = outline(boxesOf(map, "so-kiln-")),
    manor = outline(boxesOf(map, "kit-so-hq-manor-")),
    pillbox = boxesOf(map, "so-keep-pillbox"),
    keep = outline(pillbox);
  // Beside the kiln's near wall.
  const oven = { x: kiln.x, z: kiln.z + kiln.deep / 2 + 1.4 },
    papers = { x: manor.x + 3, z: manor.z };
  return [
    { flag: "H", kind: "cable", blocks: [{ id: "cable", x: hill.x + 1, z: hill.z + 1, width: 2.7, depth: 1.1 }] },
    {
      flag: "E",
      kind: "houses",
      houses: [
        house("so-mairie", "town hall", [
          [3, -2.7],
          [0.3, -2.7],
          [-3.7, -4.7],
          [3, 0],
        ]),
        house("so-bakery", "bakery", [
          [-2.7, 1.2],
          [2.3, 1.2],
          [-2.7, -2.8],
          [2.3, -1.8],
        ]),
        house("so-grande-rue-1", "house on the main street", [
          [0.6, -0.5],
          [1.6, -0.5],
          [-1.5, -3.5],
          [1.6, 3.5],
        ]),
      ],
    },
    { flag: "B", kind: "maps", from: papers, to: { x: papers.x + 55, z: at("B").z } },
    {
      flag: "D",
      kind: "kiln",
      from: { x: oven.x + 50, z: at("D").z },
      to: oven,
      falls: [...boxesOf(map, "so-kiln-"), ...boxesOf(map, "so-brick-chimney")].map((b) => b.id!),
    },
    {
      flag: "A",
      kind: "pillbox",
      at: { x: keep.x, z: keep.z },
      width: keep.deep,
      depth: keep.wide,
      // The roof goes last.
      falls: pillbox.map((b) => b.id!).sort((a, b) => Number(a.endsWith("roof")) - Number(b.endsWith("roof"))),
    },
  ];
}

export function springFlagJobs(map: MapDefinition, everyLane = false): FlagJobsPlan {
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
      ...(everyLane ? otherLanes(map) : []),
    ],
    flags: { C: { name: "Railway gun", x: gun.x, z: gun.z + 5 } },
    // With a job at every flag Germany won 8 of 8 bot battles on the usual clock, minutes early, and 5 of 8 on this one.
    ...(everyLane ? { clock: { start: 240, perPhase: 220 } } : {}),
    // Straight behind it Britain's men would come back beside the gun.
    spawns: { C: { blue: { x: gun.x - 6, z: gun.z - 34 } } },
  };
}
