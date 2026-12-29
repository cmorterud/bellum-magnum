import { lazyMap, mapWork, onceWork } from "./lazy-map";
import type { MapDefinition } from "./map";
import { pillboxNest } from "./pillbox";
import { layYpres, ypresAttack, ypresMine } from "./trench-map";
import { ypresBend } from "./ypres-bend";
import { bendPoint, hinge } from "./ypres-bend-point";

// The bent Ypres (src/ypres-bend.ts) as it is played, for Cody to try before
// it takes the straight one's place. No menu, vote or room offers it: a page
// asks for it by name (`?map=trenches&trial=1`, src/app/page-map.ts), alone.
const bent = onceWork(() => layYpres(ypresBend));

const bentEven: MapDefinition = lazyMap({ id: "trenches", name: "Ypres" }, function* () {
  const { trenchMap } = yield* bent();
  const village = (id: string, as: string, team: "blue" | "red") => {
    const l = trenchMap.landmarks!.find((m) => m.id === id)!;
    return { id: as, team, name: l.name, x: l.x, z: l.z };
  };
  const outpost = (id: string, team: "blue" | "red", name: string, x: number, z: number) => ({ id, team, name, ...bendPoint({ x, z }) });
  return {
    ...trenchMap,
    // Whoever holds the crater comes up behind his own lip of it.
    deployments: [
      { sector: "D", team: "blue", x: -17, z: 0, width: 16 },
      { sector: "D", team: "red", x: 17, z: 0, width: 16 },
    ],
    // As on the straight front (src/ctf.ts).
    ctfLayout: {
      pickups: [
        village("H", "A", "blue"),
        outpost("B", "blue", "North outpost", -32, -33),
        outpost("C", "blue", "South outpost", -32, 33),
        village("G", "D", "red"),
        outpost("E", "red", "North outpost", 32, -33),
        outpost("F", "red", "South outpost", 32, 33),
      ],
      drops: {
        blue: { name: "Front trench", x: -44, z: 11 },
        red: { name: "Front trench", x: 44, z: -11 },
      },
    },
  };
});

export const ypresBendMap: MapDefinition = lazyMap({ id: "trenches", name: "Ypres" }, function* () {
  const { trenchMap, frontFlags, flagAt } = yield* bent();
  yield* mapWork(bentEven);
  return {
    ...trenchMap,
    homesHeld: false,
    // Under the German post at the culvert, which is the first thing the
    // British have to take. Only they can fire it, and they do as the whistles
    // go (it opens before zero hour), a player's side a little later so that he can.
    ...ypresMine(trenchMap, hinge, "attacker", { opens: -20, prompt: { alone: 2, player: 40 } }),
    nests: trenchMap.pillboxes!.map((b) => pillboxNest(b, b.id, b.facing, "red")),
    sectors: [
      flagAt("K", "K", "red"),
      ...frontFlags.filter((s) => s.home === "red"),
      flagAt("E", "E", "red"),
      flagAt("F", "F", "red"),
      flagAt("G", "G", "red"),
    ],
    offensive: {
      ...ypresAttack,
      // The crater first. With it the British come up in its bowl, between the
      // two halves of the German front, and go for each from the side: along
      // the German sap and gallery to Vampir, then the back of the nose at
      // Potsdam. From there on it is the straight Ypres's attack.
      phases: [
        { flags: ["K"], spawn: { blue: { x: -50, z: -1 }, red: { x: 66, z: 0, half: 45 } } },
        { flags: ["D"], spawn: { blue: { x: 0, z: 0, half: 14 }, red: { x: 114, z: -20, half: 45 } } },
        { flags: ["C"], spawn: { blue: { x: 45, z: 2, half: 13 }, red: { x: 114, z: 31, half: 30 } } },
        ...ypresAttack.phases.slice(2),
      ],
      even: () => bentEven,
    },
  };
});
