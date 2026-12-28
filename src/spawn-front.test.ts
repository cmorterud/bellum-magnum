import { expect, it } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { closestNode, finishedNavigation, graph, pathfind, reachesNode } from "./navigation";
import { beyondPlayArea, blocked, dist, groundElevation, groundHeight, walkSegment, walkWork, type MapDefinition } from "./map";
import { trenchMap, ypresMap } from "./trench-map";
import { gallipoliMap } from "./gallipoli-map";
import { nightRaidMap } from "./night-map";
import { villageMap, villageOffensiveMap } from "./village-map";
import { verdunMap, verdunOffensiveMap } from "./verdun-map";
import { springOffensiveMap } from "./spring-offensive-map";
import { fortVauxMap } from "./fort-vaux-map";
import { zeppelinMap } from "./zeppelin-map";
import { deploymentRules } from "./deployment";
import { ctfMap } from "./ctf";
import { dominationMap, phaseSpawn, teamSpawn } from "./offensive";
import {
  frontSlot,
  joinsSpawn,
  spawnFront,
  spawnFrontRules,
  spawnLineDistance,
  spawnRoutes,
  spreadsAlongFront,
  trenchStandX,
} from "./spawn-front";
import { ambientArtilleryRules } from "./artillery";

const game = (map: MapDefinition, humanPlayerIds: number[] = []) =>
  new Game(new WorldCollision(map), true, 1800, 12345, undefined, { map, humanPlayerIds, ambientArtillery: false });

const outdoor = [trenchMap, nightRaidMap, villageMap, verdunMap, springOffensiveMap];

it("starts every side on the outdoor maps in a line along its whole front, not one clump", () => {
  for (const map of outdoor) {
    expect(spreadsAlongFront(map), map.id).toBe(true);
    const g = game(map);
    for (const team of ["blue", "red"] as const) {
      const front = spawnFront(map, team, teamSpawn(g, team)),
        side = g.players.filter((p) => p.team === team);
      const zs = side.map((p) => p.z).sort((a, b) => a - b);
      // From one end of the line to the other, with no long gap.
      expect(zs[0] - front.z0, `${map.id} ${team}`).toBeLessThan(6);
      expect(front.z1 - zs.at(-1)!, `${map.id} ${team}`).toBeLessThan(6);
      // Undug ground between a side's separate trench stretches (the village
      // front's) leaves its own gap.
      const dug = (z: number) => !front.trenches || front.trenches.some((t) => t.spans.some(([a, b]) => z >= a - 1 && z <= b + 1));
      for (let i = 1; i < zs.length; i++) if (dug((zs[i] + zs[i - 1]) / 2)) expect(zs[i] - zs[i - 1], `${map.id} ${team}`).toBeLessThan(8);
      for (const p of side) {
        const at = `${map.id} soldier ${p.id} at ${p.x},${p.z}`;
        // In a trench where the side has one near its spawn; otherwise on the line.
        if (front.trenches) expect(groundHeight(p.x, p.z, map) - groundElevation(p.x, p.z, map), at).toBeLessThan(1);
        else expect(Math.abs(p.x - front.x), at).toBeLessThan(8);
        expect(blocked(p.x, p.z, 0.5, map), at).toBe(false);
        expect(p.y, at).toBeCloseTo(groundHeight(p.x, p.z, map));
        for (const s of map.sectors) expect(dist(p, s), at).toBeGreaterThanOrEqual(spawnFrontRules.flagClearance);
        for (const q of side) if (q !== p) expect(dist(p, q), at).toBeGreaterThan(1.3);
        const route = pathfind(p, map.spawn[team], map);
        expect(route.length, at).toBeGreaterThan(0);
        expect(walkSegment(p, route[0], map), at).toBe(true);
      }
    }
  }
  // Ypres's 160 m sector: fifty a side across about 140 m of it.
  const ypres = spawnFront(trenchMap, "blue");
  expect(ypres.z1 - ypres.z0).toBeGreaterThan(130);
  expect(spawnFront(nightRaidMap, "red")).toEqual(spawnFront(trenchMap, "red"));
}, 120000);

it("spawns in the side's own reserve trench where one runs near its spawn, not on open ground", () => {
  // Ypres (day and night) has a reserve line behind the front; Gallipoli's
  // lines are far from either spawn, Verdun's sides form up in the woods well
  // behind their trenches (2026-12-09), and the village front keeps its line
  // among the houses.
  expect(spawnFront(villageMap, "blue").trenches).toBeUndefined();
  for (const map of [trenchMap, nightRaidMap]) {
    const g = game(map);
    for (const team of ["blue", "red"] as const) {
      const front = spawnFront(map, team);
      expect(front.trenches?.length, `${map.id} ${team}`).toBeGreaterThan(0);
      const side = g.players.filter((p) => p.team === team);
      const dug = side.filter((p) => groundHeight(p.x, p.z, map) - groundElevation(p.x, p.z, map) < 1);
      expect(dug.length / side.length, `${map.id} ${team}`).toBeGreaterThan(0.9);
    }
  }
  // Ypres's reserve trench is the rearmost line, behind the front trench.
  const ypres = spawnFront(trenchMap, "blue");
  expect(ypres.trenches![0].line.role).toBe("rear");
}, 120000);

it("respawns each soldier at their own place on the line, and the player in the middle", () => {
  const g = game(trenchMap, [0]);
  const p = g.players[0],
    bot = g.players[20];
  expect(Math.abs(p.z - trenchMap.spawn.blue.z)).toBeLessThan(3);
  const first = { x: bot.x, z: bot.z };
  Object.assign(bot, { x: 0, z: 0, hp: 0 });
  g.respawn(bot);
  expect(dist(bot, first)).toBeLessThan(1);
  // Squads are consecutive indices: they deploy side by side.
  const front = spawnFront(trenchMap, "blue");
  expect(Math.abs(frontSlot(front, 6, 50).z - frontSlot(front, 7, 50).z)).toBeLessThan(4);
});

it("keeps indoor, airborne and small arenas on their own spawns", () => {
  for (const map of [fortVauxMap, zeppelinMap]) expect(spreadsAlongFront(map), map.id).toBe(false);
});

it("spreads forward deployment across the flag's sector and never onto a flag", () => {
  // Try points behind the Spring Offensive's quarry and sunken lane, for Germany.
  const g = game({
    ...dominationMap(springOffensiveMap),
    deployments: [
      { sector: "G", x: 62, z: -44 },
      { sector: "I", x: 62, z: 40 },
    ],
  });
  for (const s of g.sectors) if (s.home) s.owner = s.home;
  const centre = g.sectors.findIndex((s) => s.id === "D");
  const bots = g.players.filter((p) => p.team === "red");
  for (const p of bots) Object.assign(p, { hp: 0, objective: centre });
  for (const p of bots) g.respawn(p);
  const forward = bots.filter((p) => g.map.deployments!.some((d) => dist(p, d) < deploymentRules.width / 2 + 3));
  expect(forward.length).toBeGreaterThan(20);
  const zs = forward.map((p) => p.z);
  expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(deploymentRules.width * 0.8);
  for (const p of forward) {
    expect(blocked(p.x, p.z, 0.5, g.map)).toBe(false);
    for (const s of g.sectors) expect(dist(p, s)).toBeGreaterThanOrEqual(spawnFrontRules.flagClearance);
  }
}, 60000);

it.each([
  { name: "Verdun", map: verdunMap, attack: verdunOffensiveMap, lost: ["B", "C"], reach: 75 },
  { name: "Mons", map: villageMap, attack: villageOffensiveMap, lost: ["C"], reach: 92 },
])(
  "lets each side come back behind the forward flags it holds in domination, on $name",
  ({ map, attack, lost, reach }) => {
    const g = game(map);
    for (const p of g.players) expect(Math.abs(p.x), "starts at the rear").toBeGreaterThan(90);
    for (const s of g.sectors) if (s.home) s.owner = s.home;
    const centre = g.sectors.findIndex((s) => s.id === "D");
    const back = (team: "blue" | "red") => {
      const men = g.players.filter((p) => p.team === team);
      for (const p of men) Object.assign(p, { hp: 0, objective: centre });
      for (const p of men) g.respawn(p);
      return men;
    };
    for (const team of ["blue", "red"] as const)
      for (const p of back(team)) {
        expect(Math.abs(p.x)).toBeLessThan(reach);
        expect(blocked(p.x, p.z, 0.5, g.map)).toBe(false);
        for (const s of g.sectors) expect(dist(p, s)).toBeGreaterThanOrEqual(spawnFrontRules.flagClearance);
      }
    // Those flags lost: back to the rear.
    for (const s of g.sectors) if (lost.includes(s.id)) s.owner = "red";
    for (const p of back("blue")) expect(p.x).toBeLessThan(-90);
    // Neither the attack nor capture the flag uses them.
    expect(attack.deployments).toBeUndefined();
    expect(ctfMap(map).deployments).toBeUndefined();
  },
  60000,
);

// A spawn planned past the edge finds no spot there, and its men came up in the
// middle of the field instead: on Scrubby Knoll, at Gallipoli (2026-12-24).
it("plans every spawn of an attack well inside the play area", () => {
  for (const map of [ypresMap, gallipoliMap, verdunOffensiveMap, villageOffensiveMap, springOffensiveMap])
    map.offensive!.phases.forEach((_, i) => {
      for (const team of ["blue", "red"] as const) {
        const at = phaseSpawn(map, i, team);
        expect(beyondPlayArea(at.x, at.z, map), `${map.id} phase ${i + 1} ${team}`).toBeLessThan(-3);
      }
    });
});

it("keeps stray heavy shells and gas off the whole spawn line", () => {
  // Ypres spawns along its reserve trench, so the line follows that trench's bends.
  const front = spawnFront(trenchMap, "blue"),
    line = front.trenches![0].line;
  const at = (z: number) => trenchStandX(line, Math.min(front.z1, Math.max(front.z0, z)));
  expect(spawnLineDistance(trenchMap, "blue", { x: at(front.z1 - 1), z: front.z1 - 1 })).toBe(0);
  expect(spawnLineDistance(trenchMap, "blue", { x: at(front.z0) + 10, z: front.z0 })).toBeCloseTo(10);
  expect(spawnLineDistance(trenchMap, "blue", { x: at(front.z1), z: front.z1 + 5 })).toBeCloseTo(5);
  expect(ambientArtilleryRules.spawnLineClearance).toBeGreaterThan(18);
});

// A side whose trench was shelled to pieces tried some forty such spots for
// each man coming back: 0.26 s in one tick (issue 870).
it("turns down a spot nobody can walk out of without searching all round it", () => {
  const { nodes } = graph(trenchMap);
  const cost = (work: () => unknown) => {
    const before = walkWork.samples;
    work();
    return walkWork.samples - before;
  };
  const at = { x: -61.5, z: -44 };
  expect(reachesNode(at, trenchMap)).toBe(false);
  const full = cost(() => closestNode(nodes, at, trenchMap));
  expect(full).toBeGreaterThan(5000);
  let joined = true;
  const spent = cost(() => (joined = joinsSpawn(trenchMap, at, trenchMap.spawn.blue)));
  expect(joined).toBe(false);
  expect(spent).toBeLessThan(full / 5);
});

it("puts the men of a battle run elsewhere in the same places without finding the routes", () => {
  for (const map of [springOffensiveMap, verdunMap]) {
    const own = game(map);
    spawnRoutes.checked = false;
    try {
      // Another copy of the map, which nobody has found routes on.
      const shown = game({ ...map });
      expect(shown.players.map(({ x, z }) => [x, z])).toEqual(own.players.map(({ x, z }) => [x, z]));
      expect(finishedNavigation(shown.map), map.id).toBeUndefined();
    } finally {
      spawnRoutes.checked = true;
    }
  }
});
