import type { MapTraits } from "../../map-traits";

const row = (x: number, along: number[]) => along.map((z) => ({ x, z }));

export const lastTrenchTraits: MapTraits = {
  armies: { blue: "british", red: "german" },
  ground: "mud",
  brick: true,
  front: true,
  trenchSpawns: true,
  dressing: ["ypres-ground", "ypres-field"],
  quietStart: true,
  // The front trench, then walls of sandbags: behind the support trench, across the fields, and on the ridge at Wieltje.
  horde: [
    { name: "Front trench", x: -44, z: 1 },
    { name: "Support line", x: -81, z: 0, walls: row(-79, [-14.4, -9.6, -4.8, 0, 4.8, 9.6, 14.4]) },
    { name: "Farm road", x: -114, z: -1, walls: row(-112, [-15.4, -10.6, -5.8, -1, 3.8, 8.6, 13.4]) },
    { name: "Wieltje", x: -147, z: 2, walls: [...row(-141, [-7.4, -2.8, 1.8, 6.4]), ...row(-138, [16.6, 21.2]), { x: -137, z: -12 }] },
  ],
};
