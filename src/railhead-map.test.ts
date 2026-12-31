import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { readGlb } from "./glb-read";
import { railheadMap, railheadRules } from "./railhead-map";
import { railheadDrawsBox, railheadYard } from "./railhead-yard";
import { railheadBackdrop, railheadSmokeColumns } from "./railhead-backdrop";
import { blocked, groundHeight } from "./map";
import { ctfMap, supportsCtf } from "./ctf";
import { battleModes } from "./battle-modes";
import { coopMapIds } from "./coop/protocol";
import { loadCoopBattle } from "./coop/maps";
import { Game } from "./simulation";
import { botCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import { pathfind } from "./navigation";
import { idle } from "./command";
import { createReinforcements } from "./reinforcements";

const scene = (bots = false, teamSize?: number, map = railheadMap, duration = 3600, seed = 12345) =>
  new Game(new WorldCollision(map), bots, duration, seed, undefined, { map, humanPlayerIds: [], ambientArtillery: false, teamSize });

const modelOnDisk = (file: string) => {
  const bytes = readFileSync(new URL(`../public/models/${file}.glb`, import.meta.url));
  return readGlb(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
};

it("is a tiny 6v6 Britain v Germany domination yard, 16 a side at most", () => {
  const g = scene(true);
  expect(g.players).toHaveLength(12);
  expect(g.scoring).toBe("domination");
  expect(g.sectors.map((s) => s.id)).toEqual(["A", "B", "C", "D", "E"]);
  expect(new Set(g.players.map((p) => p.faction))).toEqual(new Set(["british", "german"]));
  expect(railheadMap.maxTeamSize).toBe(16);
  expect(railheadMap.playArea).toEqual({ width: 44, depth: 44 });
  expect(railheadMap.artillery).toBe(false);
  expect(scene(true, 16).players).toHaveLength(32);
});

it("spawns every soldier clear, inside the walls, up to 16 a side", () => {
  for (const size of [6, 16]) {
    const g = scene(true, size);
    for (const p of g.players) {
      expect(blocked(p.x, p.z, 0.4, g.map), JSON.stringify([p.team, p.x, p.z])).toBe(false);
      expect(Math.abs(p.x)).toBeLessThan(railheadRules.yard / 2 - 0.4);
      expect(Math.abs(p.z)).toBeLessThan(railheadRules.yard / 2 - 0.4);
    }
  }
  for (const flag of railheadMap.sectors) expect(blocked(flag.x, flag.z, 0.6, railheadMap)).toBe(false);
});

it("is point-symmetric: every piece has its twin turned half round", () => {
  const pieces = railheadMap.boxes.filter((b) => b.id!.endsWith("-west"));
  expect(pieces.length).toBeGreaterThan(20);
  for (const b of pieces) {
    const twin = railheadMap.boxes.find((q) => q.id === b.id!.replace(/-west$/, "-east"))!;
    expect(twin, b.id).toBeDefined();
    expect([twin.x + 0, twin.z + 0, twin.w, twin.d, twin.h, twin.kind]).toEqual(
      [0 - b.x, 0 - b.z, b.w, b.d, b.h, b.kind].map((v) => (v === 0 ? 0 : v)),
    );
  }
  const [blue, red] = [railheadMap.spawn.blue, railheadMap.spawn.red];
  expect([red.x, red.z]).toEqual([-blue.x, -blue.z]);
  const flags = railheadMap.sectors;
  flags.forEach((f, i) => {
    const twin = flags[flags.length - 1 - i];
    expect([twin.x + 0, twin.z + 0]).toEqual([0 - f.x, 0 - f.z]);
  });
  const spots = railheadMap.respawnSpots!;
  expect(spots.red).toEqual(spots.blue.map(({ x, z }) => ({ x: -x, z: -z })));
});

it("walks from both spawns to every flag", () => {
  for (const team of ["blue", "red"] as const)
    for (const flag of railheadMap.sectors) {
      const g = scene(),
        p = g.players[0],
        start = railheadMap.spawn[team];
      Object.assign(p, { ...start, y: groundHeight(start.x, start.z, g.map), protectedUntil: Infinity });
      const path = pathfind(p, { ...flag, y: groundHeight(flag.x, flag.z, g.map) }, g.map);
      expect(path.length, `${team} to ${flag.id}`).toBeGreaterThan(0);
      let i = 0;
      for (let tick = 0; tick < 900 && i < path.length; tick++) {
        const next = path[i],
          dx = next.x - p.x,
          dz = next.z - p.z,
          d = Math.hypot(dx, dz);
        if (d < 0.45) {
          i++;
          continue;
        }
        g.step({ ...idle(), x: dx / Math.max(1, d), z: dz / Math.max(1, d), sprint: true });
      }
      expect(i, `${team} to ${flag.id}`).toBe(path.length);
      // A sprint across the whole yard takes seconds, not tens of seconds.
      expect(g.tick / 30).toBeLessThan(12);
    }
});

it("leaves the straight way from a player's start to his home flag open", () => {
  for (const team of ["blue", "red"] as const) {
    const options = { map: railheadMap, humanPlayerIds: [0], humanTeam: team };
    const p = new Game(new WorldCollision(railheadMap), true, 3600, 12345, undefined, options).localPlayer,
      flag = railheadMap.sectors.find((s) => s.home === team)!,
      far = Math.hypot(flag.x - p.x, flag.z - p.z);
    for (let at = 0; at < far; at += 0.2) {
      const share = at / far;
      expect(blocked(p.x + (flag.x - p.x) * share, p.z + (flag.z - p.z) * share, 0.4, railheadMap), `${team} at ${at} m`).toBe(false);
    }
  }
});

it("keeps the yard closed: the walls stop a soldier at the edge", () => {
  const g = scene(),
    p = g.players[0];
  Object.assign(p, { x: -10, z: 18, y: groundHeight(-10, 18, g.map), protectedUntil: Infinity });
  for (let i = 0; i < 300; i++) g.step({ ...idle(), z: 1, sprint: true });
  expect(p.z).toBeLessThan(railheadRules.yard / 2);
});

it("plays capture the flag and co-op, and gives the final phase four lives a man", () => {
  expect(supportsCtf(railheadMap)).toBe(true);
  expect(battleModes(railheadMap).map((m) => m.id)).toEqual(["default", "ctf"]);
  const ctf = scene(true, undefined, ctfMap(railheadMap));
  expect(ctf.ctf?.flags).toHaveLength(6);
  expect(coopMapIds).toContain("railhead");
  expect(createReinforcements(scene(true)).pool).toEqual({ blue: 24, red: 24 });
});

it("loads in the co-op room in both modes", async () => {
  expect((await loadCoopBattle("railhead", "map")).map).toBe(railheadMap);
  expect((await loadCoopBattle("railhead", "ctf")).mode).toBe("ctf");
});

it("fights at once: a minute of bots brings shots and deaths on both sides", () => {
  // Three battles added up: a side can lose as few as one man in one of them by the luck of its seed.
  const dead = { blue: 0, red: 0 },
    seeds = [1, 2, 3];
  for (const seed of seeds) {
    const g = scene(true, undefined, railheadMap, 60 * 30, seed);
    while (g.phase === "playing") {
      g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
      for (const e of g.events) if (e.type === "death") dead[g.players[e.actor].team]++;
    }
  }
  expect(dead.blue).toBeGreaterThan(2 * seeds.length);
  expect(dead.red).toBeGreaterThan(2 * seeds.length);
  // Three battles take longer than the usual five seconds on a busy machine.
}, 60_000);

it("draws every wagon, store and wall it hides from the plain box renderer", () => {
  const hidden = railheadMap.boxes.filter((b) => railheadDrawsBox(b));
  expect(hidden.map((b) => b.id).sort()).toEqual(
    railheadMap.boxes
      .filter((b) => b.kind === "container" || b.kind === "building")
      .map((b) => b.id)
      .sort(),
  );
  const mesh = railheadYard(railheadMap);
  expect(mesh.indices.length % 3).toBe(0);
  expect(mesh.positions.length / 3).toBeGreaterThan(1000);
  // One draw's worth: well under the 32-bit index ceiling, and modest.
  expect(mesh.positions.length / 3).toBeLessThan(200_000);
});

it.each(["code", "Blender"])(
  "dresses the world outside the walls in one small mesh, made in %s, that never reaches the yard",
  async (made) => {
    const models = new Map(
        made === "Blender"
          ? await Promise.all((["far_railway", "far_ruins", "far_balloons"] as const).map(async (f) => [f, await modelOnDisk(f)] as const))
          : [],
      ),
      mesh = railheadBackdrop((file) => models.get(file as "far_ruins")),
      half = railheadRules.yard / 2 + 1;
    // One draw: with 16-bit indices from code, with 32-bit ones for what the models add.
    expect(mesh.positions.length / 3).toBeLessThan(made === "Blender" ? 100_000 : 65_536);
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const x = mesh.positions[i],
        z = mesh.positions[i + 2];
      expect(Math.abs(x) >= half - 1e-6 || Math.abs(z) >= half - 1e-6).toBe(true);
    }
    for (const c of railheadSmokeColumns()) expect(Math.abs(c.x) > half || Math.abs(c.z) > half).toBe(true);
  },
);
