import { describe, expect, it } from "vitest";
import { canalCentreX, landingSteps, villageCanal, villageMap, villageOffensiveMap } from "./village-map";
import { blocked, canalDepthInto, groundHeight, moveOnMap, offLand, swimmingAt, swingClosed, walkSegment } from "./map";
import { Game } from "./simulation";
import { botCommand, swimBotCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import { pathfind } from "./navigation";
import { idle } from "./command";
import { artilleryExplosionProfile, runtimeMap } from "./destruction";
import { advanceSwingBridges, swingRules } from "./swing-bridge";
import { inTheWater, mindTheBrink, swimRules, swimming, wayAshore } from "./swimming";
import { villageRoad } from "./ground-surface";
import { footSurface } from "./foot-surface";

const scene = (bots = false) =>
  new Game(new WorldCollision(villageMap), bots, 3600, 12345, undefined, {
    map: villageMap,
    humanPlayerIds: [],
    ambientArtillery: false,
  });
it("opens as the Mons attack, with every mode fought over the whole depth", () => {
  expect(villageOffensiveMap.offensive?.attacker).toBe("red");
  expect(villageOffensiveMap.offensive!.phases.map((p) => p.flags)).toEqual([
    ["A", "B", "C"],
    ["D", "E", "F"],
    ["G", "H"],
  ]);
  // Domination: seven flags from the town hall to the swing bridge.
  expect(villageMap.sectors).toHaveLength(7);
  const xs = villageMap.sectors.map((s) => s.x);
  expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(165);
  const attack = villageOffensiveMap.sectors.map((s) => s.x);
  expect(Math.max(...attack) - Math.min(...attack)).toBeGreaterThan(165);
  // 1914: no gas and no flame-throwers on the canal.
  expect(villageMap.gas).toBe(false);
  expect(villageMap.flamethrower).toBe(false);
  expect(villageMap.terrain!.trenchLines).toHaveLength(0);
});
it("offers 50v50 domination with WW1 weapons and clear spawning/flag footing", () => {
  const g = scene(true);
  expect(g.players).toHaveLength(100);
  expect(g.scoring).toBe("domination");
  // August 1914: no light machine guns yet; the Maxims are emplacement kit.
  expect(g.players.filter((p) => p.weapon === "machineGun")).toHaveLength(0);
  expect(g.players.filter((p) => p.loadout === "emplacement").length).toBeGreaterThan(0);
  for (const p of g.players) expect(blocked(p.x, p.z, 0.6, g.map)).toBe(false);
  for (const flag of [...g.sectors, ...villageOffensiveMap.sectors]) expect(blocked(flag.x, flag.z, 0.5, g.map), flag.name).toBe(false);
});
it("keeps the canal to its crossings and landing steps, swum in between", () => {
  const attack = runtimeMap(villageOffensiveMap);
  for (const c of villageCanal.crossings) {
    expect(blocked(c.x - 4, c.z, 0.5, villageMap), c.id).toBe(false);
    expect(walkSegment({ x: c.x + c.w / 2 + 1, z: c.z }, { x: c.x - c.w / 2 - 1, z: c.z }, villageMap), c.id).toBe(true);
    // Attack and defend opens with the swing span open along the bank.
    expect(walkSegment({ x: c.x + c.w / 2 + 1, z: c.z }, { x: c.x - c.w / 2 - 1, z: c.z }, attack), c.id).toBe(!c.swing);
  }
  for (const z of [-80, -21, 20, 80]) {
    const x = canalCentreX(z);
    expect(canalDepthInto(x, z, villageMap)).toBeGreaterThan(6);
    // Swimmable, but no walking straight over: the quays stand 2 m above it.
    expect(blocked(x, z, 0.5, villageMap)).toBe(false);
    expect(swimmingAt(x, z, groundHeight(x, z, villageMap), villageMap)).toBe(true);
    expect(walkSegment({ x: x + 12, z }, { x: x - 12, z }, villageMap)).toBe(false);
    expect(groundHeight(x, z, villageMap)).toBeLessThan(villageCanal.water);
  }
  // Each pair of landing steps carries a swimmer from bank to bank.
  for (const z of new Set(landingSteps.map((r) => r.z))) {
    const x = canalCentreX(z);
    expect(walkSegment({ x: x + 12, z }, { x: x - 12, z }, villageMap), `steps at ${z}`).toBe(true);
  }
  // Nowhere to deploy in the water.
  expect(offLand(canalCentreX(0), 30, 1, villageMap)).toBe(true);
});
it("swings the bridge shut once Germany works the winch, and routes over it", () => {
  const g = new Game(new WorldCollision(villageOffensiveMap), true, 3600, 12345, undefined, {
    map: villageOffensiveMap,
    humanPlayerIds: [],
    ambientArtillery: false,
  });
  const c = g.map.canal!.crossings.find((q) => q.swing)!,
    winch = c.swing!.winch;
  expect(swingClosed(c, g.map)).toBe(false);
  const bank = g.map.terrain!.bankHeight;
  const german = g.players.find((p) => p.team === "red")!,
    briton = g.players.find((p) => p.team === "blue")!;
  for (const p of g.players)
    if (p !== german && p !== briton) {
      p.x = p.team === "red" ? 150 : -150;
      p.z = p.id - 50;
    }
  Object.assign(german, { x: winch.x + 1, z: winch.z, y: bank });
  Object.assign(briton, { x: winch.x - 1, z: winch.z, y: bank });
  for (let i = 0; i < swingRules.seconds * 30 + 5; i++) advanceSwingBridges(g);
  expect(swingClosed(c, g.map), "a defender at the gear holds it").toBe(false);
  briton.x = -150;
  let changes: ReturnType<typeof advanceSwingBridges> = [];
  for (let i = 0; i < swingRules.seconds * 30 + 1 && !changes.length; i++) changes = advanceSwingBridges(g);
  expect(changes.map((ch) => ch.swings)).toEqual([[c.id]]);
  expect(swingClosed(c, g.map)).toBe(true);
  expect(groundHeight(c.x, c.z, g.map)).toBeCloseTo(bank, 3);
  expect(walkSegment({ x: c.x + c.w / 2 + 1, z: c.z }, { x: c.x - c.w / 2 - 1, z: c.z }, g.map)).toBe(true);
});
it("lets a swimmer out of every length of the canal, with the swing bridge shut or open", () => {
  for (const map of [runtimeMap(villageMap), runtimeMap(villageOffensiveMap)])
    for (let z = -78; z <= 78; z += 2) {
      const from = { x: canalCentreX(z), z };
      if (!inTheWater(map, from)) continue;
      const [foot, top] = wayAshore(map, from);
      // Hard up against a bridge's side there is no room to stand, but the steps are still on his side of it.
      const clear = [-1, 0, 1].some((dz) => walkSegment({ x: from.x, z: z + dz }, foot, map));
      expect(clear, `to the steps from ${z}`).toBe(true);
      expect(walkSegment(foot, top, map), `up the steps from ${z}`).toBe(true);
    }
});
it("has a bot sent into the water swim ashore instead of treading water there", () => {
  const g = new Game(new WorldCollision(villageMap), true, 3600, 12345, undefined, {
    map: villageMap,
    humanPlayerIds: [],
    ambientArtillery: false,
  });
  const p = g.players.find((q) => q.team === "red")!;
  for (const q of g.players) if (q !== p) Object.assign(q, { x: -120, z: (q.id % 40) * 3 - 60, hp: 0 });
  // Two of the places where they were found: by the swing bridge, and in the length that had no steps.
  for (const at of [
    { x: 90, z: 6 },
    { x: 88, z: -8 },
  ]) {
    Object.assign(p, at, { y: groundHeight(at.x, at.z, g.map), hp: 100, path: [{ ...at }], nextThink: 0, villagePlan: null });
    expect(swimming(g.map, p)).toBe(true);
    let ticks = 0;
    for (; ticks < 40 * 30 && swimming(g.map, p); ticks++) {
      const c = swimBotCommand(g, p)!;
      Object.assign(p, moveOnMap(p, { x: (c.x * swimRules.speed) / 30, z: (c.z * swimRules.speed) / 30 }, g.map));
    }
    expect(swimming(g.map, p), `still swimming from ${at.x}, ${at.z}`).toBe(false);
  }
});
it("keeps a bot on the bank from walking over the edge of the canal", () => {
  const g = scene();
  const edge = villageCanal.points[0].x - villageCanal.width / 2;
  const p = Object.assign(g.players[0], { x: edge - 0.6, z: 20, y: g.map.terrain!.bankHeight, hop: null, fall: null });
  const over = { ...idle(), x: 1, z: 0 },
    along = { ...idle(), x: 0.7, z: 0.7 };
  mindTheBrink(g, p, over);
  mindTheBrink(g, p, along);
  expect([over.x, over.z]).toEqual([0, 0]);
  expect([along.x, along.z]).toEqual([0, 0.7]);
  // Slipped on to what is left of a broken kerb, he climbs or jumps off it, one way or the other.
  const slipped = Object.assign(p, { y: g.map.terrain!.bankHeight - 0.4, target: -1 }),
    ways = new Set<number>();
  for (; g.tick < 200; g.tick++) {
    const c = idle();
    mindTheBrink(g, slipped, c);
    expect(c.mantle).toBe(true);
    ways.add(Math.sign(c.x));
  }
  expect([...ways].sort()).toEqual([-1, 1]);
  p.y = g.map.terrain!.bankHeight;
  // Down the landing steps he may go.
  const steps = { ...idle(), x: 1, z: 0 };
  mindTheBrink(g, Object.assign(p, { z: 14 }), steps);
  expect(steps.x).toBe(1);
});
it("slows swimmers and keeps their rifles out of the water", () => {
  const g = new Game(new WorldCollision(villageMap), false, 3600, 12345, undefined, {
    map: villageMap,
    humanPlayerIds: [0],
    ambientArtillery: false,
  });
  const p = g.players[0],
    z = -42,
    x = canalCentreX(z);
  Object.assign(p, { x, z, y: groundHeight(x, z, g.map), vx: 0, vz: 0, hp: 100 });
  expect(swimming(g.map, p)).toBe(true);
  let fired = false;
  for (let i = 0; i < 60; i++) {
    g.step({ ...idle(), yaw: p.yaw, z: -1, sprint: true, fire: i % 2 === 0, aim: true });
    fired ||= g.events.some((e) => e.type === "fire" && e.actor === p.id);
  }
  const moved = Math.hypot(p.x - x, p.z - z);
  expect(moved / 2).toBeLessThan(swimRules.speed + 0.1);
  expect(moved).toBeGreaterThan(1.5);
  expect(fired).toBe(false);
});
it("connects both spawns to every flag in every mode", () => {
  const g = scene();
  const spawns = [
    villageMap.spawn.blue,
    villageMap.spawn.red,
    ...villageOffensiveMap.offensive!.phases.flatMap((p) => Object.values(p.spawn ?? {})),
  ];
  for (const from of spawns)
    for (const flag of [...villageMap.sectors, ...villageOffensiveMap.sectors]) {
      let p = from;
      const route = pathfind(p, flag, g.map);
      expect(route.length, `${JSON.stringify(from)} to ${flag.name}`).toBeGreaterThan(0);
      for (const next of route) {
        expect(walkSegment(p, next, g.map), `${flag.name}: ${JSON.stringify([p, next])}`).toBe(true);
        p = next;
      }
    }
  // With the swing span still open, over the other crossings and the steps.
  const attack = runtimeMap(villageOffensiveMap);
  for (const phase of villageOffensiveMap.offensive!.phases)
    for (const flag of villageOffensiveMap.sectors.filter((s) => phase.flags.includes(s.id)))
      expect(pathfind(phase.spawn!.red!, flag, attack).length, flag.name).toBeGreaterThan(0);
});
it("turns ruined walls into low rubble cover and persists excavation without editing the source map", () => {
  const g = scene(),
    wall = g.map.boxes.find((b) => b.id === "row-quay-2-n-1-front-0-pier-0")!;
  expect(wall).toBeDefined();
  const point = { x: wall.x, y: (wall.baseY ?? 0) + 0.7, z: wall.z - 0.5 };
  const before = groundHeight(point.x, point.z, g.map);
  for (let i = 0; i < 2; i++) g.explode(point, -1, null, { ...artilleryExplosionProfile, damage: 0 });
  expect(g.map.destruction!.objects[wall.id!].stage).toBe(2);
  // The fallen wall leaves a rubble pile (which the second blast may scatter).
  expect(
    Object.values(g.map.destruction!.objects).some(
      (o) => o.original.kind === "rubble" && Math.hypot(o.original.x - point.x, o.original.z - point.z) < 6,
    ),
  ).toBe(true);
  expect(groundHeight(point.x, point.z, g.map)).toBeLessThan(before);
  expect(villageMap.boxes.some((b) => b.id === wall.id)).toBe(true);
  expect(villageMap.destruction).toBeUndefined();
});
it("keeps a distinct paved road and makes excavated paving sound like earth", () => {
  const g = scene();
  expect(villageRoad(g.map, -10, 0)).toBe(1);
  // A gravel yard behind the houses.
  expect(villageRoad(g.map, -12, -22)).toBe(0);
  expect(footSurface({ x: -10, z: 0 }, g.map)).toBe("concrete");
  g.explode({ x: -10, z: 0, y: groundHeight(-10, 0, g.map) + 0.02 }, -1, null, {
    ...artilleryExplosionProfile,
    damage: 0,
  });
  expect(footSurface({ x: -10, z: 0 }, g.map)).toBe("mud");
});
it("lets both teams advance and contest the village in a live 100-soldier battle", () => {
  const g = scene(true);
  let shots = 0,
    captures = 0;
  const flags = new Set<string>();
  for (let tick = 0; tick < 1800; tick++) {
    g.step(botCommand(g, g.players[0]));
    for (const e of g.events) {
      if (e.type === "fire") shots++;
      if (e.type === "capture") captures++;
    }
    for (const p of g.players) if (p.x > -20 && p.x < 100) flags.add(p.team);
  }
  expect([...flags].sort()).toEqual(["blue", "red"]);
  // Squads fire from cover and fight fewer melee scrums than individual bots did.
  expect(shots).toBeGreaterThan(60);
  expect(captures).toBeGreaterThanOrEqual(2);
  // A minute of 100 men in a city of 6,500 pieces: about 20 s on a quiet machine.
}, 90_000);

describe("bot smoke screens", () => {
  function crossing() {
    const g = scene(true),
      p = g.players[8];
    Object.assign(p, {
      x: -11,
      z: 0,
      y: groundHeight(-11, 0, g.map),
      objective: 3,
      path: [{ x: -6, z: 0 }],
      nextThink: Infinity,
      protectedUntil: 0,
    });
    p.awareness.nextLook = Infinity;
    g.tick = 320;
    return { g, p };
  }

  it("holds smoke after spawning or when there is no pressure at the crossing", () => {
    const { g, p } = crossing();
    expect(botCommand(g, p).smoke).not.toBe(true);
    p.suppression = 0.25;
    g.tick = 248; // Old periodic throw for this soldier, even without contact.
    expect(botCommand(g, p).smoke).not.toBe(true);
    g.tick = 320;
    expect(botCommand(g, p).smoke).toBe(true);
    expect(p.smokes).toBe(1);
    p.reloadAt = g.tick + 30;
    expect(botCommand(g, p).smoke).not.toBe(true);
  });

  it("uses a recent sighting ahead and avoids duplicating a canister or cloud", () => {
    const { g, p } = crossing();
    p.awareness.observed = { x: 6, y: p.y + 1.5, z: 4 };
    p.awareness.seenAt = g.tick - 60;
    expect(botCommand(g, p).smoke).not.toBe(true);
    p.awareness.seenAt = g.tick;
    expect(botCommand(g, p).smoke).toBe(true);
    const at = { x: 2, y: p.y + 2, z: 3 };
    g.grenades.push({
      ...at,
      id: 1,
      actor: 9,
      team: p.team,
      kind: "smoke",
      vx: 0,
      vy: 0,
      vz: 0,
      bornAt: g.tick,
      explodeAt: g.tick + 75,
    });
    expect(botCommand(g, p).smoke).not.toBe(true);
    g.grenades = [];
    g.smokeClouds.push({ ...at, id: 1, actor: 9, team: p.team, bornAt: g.tick, expiresAt: g.tick + 600 });
    expect(botCommand(g, p).smoke).not.toBe(true);
    g.smokeClouds = [];
    p.smokes = 0;
    expect(botCommand(g, p).smoke).not.toBe(true);
  });
});
