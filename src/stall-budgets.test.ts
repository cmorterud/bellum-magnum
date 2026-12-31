import { expect, test } from "vitest";
import { cloudExposure, cloudPatches, gasCost, gasPoolRules, gasShellOffsets, type GasCloud } from "./gas";
import { dist, playArea } from "./map";
import type { Vec } from "./engine/vec";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { continueTankPlan, planTankRoute, routeRules, startTankPlan } from "./tank-routes";
import { verdunMap } from "./verdun-map";

// Server stalls (2026-12-09): each test pins a fix that keeps one tick's work
// bounded without changing what bots decide.

test("gas route cost answers far edges from the reach box and matches the full check everywhere", () => {
  const g = new Game(new WorldCollision(verdunMap), true, 5000, 12345, undefined, { map: verdunMap });
  const clouds: GasCloud[] = [
    { id: 1, team: "red", actor: 0, x: 0, z: 30, heading: Math.PI / 2, landAt: 0, endsAt: 100_000 },
    { id: 2, team: "blue", actor: 1, x: -60, z: -20, heading: 0.4, landAt: 40, endsAt: 100_000 },
  ];
  g.gas.clouds.push(...clouds);
  g.tick = gasShellOffsets(clouds[1])[7] + (gasPoolRules.settleSeconds + 3) * 30;
  const cost = gasCost(g)!;
  const full = (a: Vec, b: Vec) => (cloudExposure(g, { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, 3) ? dist(a, b) * 4 : 0);
  // Edges across the whole field, and many inside and around each patch's pooled reach.
  const area = playArea(verdunMap);
  let random = 7;
  const r = () => (random = (random * 16807) % 2147483647) / 2147483647;
  const points: Vec[] = Array.from({ length: 4000 }, () => ({ x: (r() - 0.5) * area.width, z: (r() - 0.5) * area.depth }));
  for (const c of clouds)
    for (const p of cloudPatches(c, g.tick, area, verdunMap))
      for (let k = 0; k < 200; k++) points.push({ x: p.x + (r() - 0.5) * 40, z: p.z + (r() - 0.5) * 40 });
  let inGas = 0;
  for (const a of points) {
    const b = { x: a.x + (r() - 0.5) * 6, z: a.z + (r() - 0.5) * 6 };
    expect(cost(a, b)).toBe(full(a, b));
    if (full(a, b)) inGas++;
  }
  expect(inGas).toBeGreaterThan(100);
});

test("shells that strike in the same tick burst one a tick, each where it struck", async () => {
  const { advanceArtillery, artilleryRules, launchShell } = await import("./artillery");
  const g = new Game(new WorldCollision(verdunMap), true, 5000, 12345, undefined, { map: verdunMap, ambientArtillery: false });
  const targets = [
    { x: 10, z: 0 },
    { x: 20, z: 5 },
    { x: 30, z: -5 },
    { x: 40, z: 0 },
  ];
  for (const t of targets) launchShell(g, t, 1, -1, "red");
  const bursts: { tick: number; x: number; z: number }[] = [];
  for (let i = 0; i < 200 && bursts.length < targets.length; i++) {
    g.tick++;
    g.events = [];
    advanceArtillery(g);
    for (const e of g.events) if (e.type === "artilleryImpact") bursts.push({ tick: g.tick, x: e.at.x, z: e.at.z });
  }
  expect(bursts).toHaveLength(targets.length);
  const perTick = new Map<number, number>();
  for (const b of bursts) perTick.set(b.tick, (perTick.get(b.tick) ?? 0) + 1);
  expect(Math.max(...perTick.values())).toBeLessThanOrEqual(artilleryRules.burstsPerTick);
  // All of them within a few ticks of the first, near where each was aimed.
  expect(bursts.at(-1)!.tick - bursts[0].tick).toBeLessThanOrEqual(targets.length);
  for (const b of bursts) expect(Math.min(...targets.map((t) => Math.hypot(t.x - b.x, t.z - b.z)))).toBeLessThan(15);
});

test("a tank plan spread over ticks finds the same route and keeps each tick within its hull-check budget", () => {
  // A wall across the field with one gap, and a slope the hull can't take
  // in a band past it: a long search that opens thousands of steps.
  const fits = (x: number, z: number) => !((Math.abs(x) < 1.5 && Math.abs(z - 40) > 6) || (x > 20 && x < 30 && z < 10));
  let calls = 0;
  const counted = (x: number, z: number) => (calls++, fits(x, z));
  const from = { x: -60, z: -30 },
    goal = { x: 60, z: 50 };
  const whole = planTankRoute({}, from, goal, 100, fits);
  // A small budget so this short search spans ticks (the game's is routeRules.checksPerTick).
  const owner = {},
    plan = startTankPlan(from, goal, 100),
    budget = 400;
  expect(routeRules.checksPerTick).toBeGreaterThan(budget);
  let route,
    ticks = 0;
  for (; !(route = continueTankPlan(owner, plan, 100, counted, budget)); ticks++) {
    // One node's eight steps of four checks each may run past the budget.
    expect(calls).toBeLessThanOrEqual(budget + 32 + 4);
    calls = 0;
  }
  expect(ticks).toBeGreaterThan(2);
  expect(route).toEqual(whole);
  expect(whole.complete).toBe(true);
});

test("when a whole side wants new posts in one tick, some wait a few ticks for a new post", async () => {
  const { battlefields } = await import("./battlefields"),
    { battleModes } = await import("./battle-modes");
  const { battlePerformance } = await import("./engine/battle-performance");
  const { villageReplanRules } = await import("./village-tactics");
  const { prepareNavigation } = await import("./navigation");
  const { botCommand } = await import("./bot-brain");
  const { idle } = await import("./command");
  const map = battleModes(battlefields.find((m) => m.id === "spring-offensive")!).find((m) => m.id === "domination")!.map;
  const burst = (budget: number) => {
    const was = villageReplanRules.nodesPerTick;
    villageReplanRules.nodesPerTick = budget;
    battlePerformance.enabled = true;
    battlePerformance.reset();
    try {
      const g = new Game(
        new WorldCollision(map),
        true,
        480 * 30,
        12345,
        { difficulty: "regular" },
        { map, humanPlayerIds: [], teamSize: 32 },
      );
      prepareNavigation(g.map);
      while (g.tick < 900) g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
      // A flag falls: every soldier with a post is sent on to the far flag at once.
      const far = g.sectors.length - 1,
        sent = g.players.filter((p) => p.villagePlan && p.hp > 0);
      for (const p of sent) {
        p.villagePlan!.until = g.tick + 1;
        p.objective = far;
      }
      const start = g.tick;
      while (g.tick < start + 45) g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
      const replanned = sent.filter((p) => p.hp > 0 && p.objective === far && p.villagePlan?.objective === far).length;
      return { replanned, deferred: battlePerformance.summary().counters.villageReplansDeferred ?? 0 };
    } finally {
      villageReplanRules.nodesPerTick = was;
      battlePerformance.enabled = false;
    }
  };
  // A small budget so this burst runs into it; the game's (3,000 nodes)
  // catches the 5,000-30,000-node bursts seen in full rounds.
  // 1,000 since the route trim was bounded: at 400 one candidate's search
  // already fills a tick, so a soldier weighs one post a tick and 45 ticks
  // cover only two soldiers (2 of 11 found a post; at 1,000, 11 of 11 with
  // 19 held over a tick). 1,500 since bots trade fire across open ground
  // (2026-12-19): the burst at tick 900 is 18 soldiers, not 11, and 1,000
  // re-posts 9 of them in the 45 ticks (1,500 and the game's 3,000, all).
  const free = burst(Infinity),
    held = burst(1500);
  expect(free.deferred).toBe(0);
  expect(held.deferred).toBeGreaterThan(0);
  // Bots' own orders send some elsewhere; as many find a post as without the budget, give or take.
  expect(held.replanned).toBeGreaterThanOrEqual(free.replanned - 3);
}, 120_000);

test("a tank's first route is warmed in the respawn wait, so the plan it makes on arrival finds its checks cached", async () => {
  const { springOffensiveMap } = await import("./spring-offensive-map");
  const { activeTank, advanceTanks, damageTank, tankFits, tankRules } = await import("./tanks");
  const { tankObjective } = await import("./tank-objective");
  const map = springOffensiveMap;
  const g = new Game(new WorldCollision(map), true, 30 * 600, 7, undefined, { map, ambientArtillery: false, tanks: true });
  advanceTanks(g);
  const first = activeTank(g, "blue")!;
  damageTank(g, first, tankRules.hp, -1, null);
  // Spawn sooner than the 90 s wait, so the test steps only the warm-up.
  g.tanks.nextSpawn.blue = g.tick + routeRules.warmTicks + 2;
  let spawned;
  for (let i = 0; i < routeRules.warmTicks + 3 && !(spawned = activeTank(g, "blue")); i++) {
    g.tick++;
    advanceTanks(g);
  }
  expect(spawned).toBeDefined();
  const t = spawned!,
    goal = tankObjective(g, "blue", t)!;
  const freshChecks = (owner: object) => {
    let n = 0;
    const route = continueTankPlan(
      owner,
      startTankPlan(t, goal, g.tick, tankRules.standoff - 1),
      g.tick,
      (x, z, yaw) => (n++, tankFits(g, t, x, z, yaw, 0.5)),
    )!;
    return { n, route };
  };
  const cold = freshChecks({}),
    warm = freshChecks(g.tanks);
  expect(cold.n).toBeGreaterThan(800);
  // Only the route's smoothing (never cached) and a few steps near the hull.
  expect(warm.n).toBeLessThan(cold.n / 4);
  expect(warm.route).toEqual(cold.route);
});

test("the opening tanks' first routes are warmed while the map loads", async () => {
  const { springOffensiveMap } = await import("./spring-offensive-map");
  const { activeTank, advanceTanks, tankFits, tankRules, warmTankRoutes } = await import("./tanks");
  const { tankObjective } = await import("./tank-objective");
  const map = springOffensiveMap;
  const g = new Game(new WorldCollision(map), true, 30 * 600, 7, undefined, { map, ambientArtillery: false, tanks: true });
  warmTankRoutes(g);
  advanceTanks(g);
  for (const team of ["blue", "red"] as const) {
    const t = activeTank(g, team)!,
      goal = tankObjective(g, team, t)!;
    const fresh = (owner: object) => {
      let n = 0;
      continueTankPlan(
        owner,
        startTankPlan(t, goal, g.tick, tankRules.standoff - 1),
        g.tick,
        (x, z, yaw) => (n++, tankFits(g, t, x, z, yaw, 0.5)),
      );
      return n;
    };
    const cold = fresh({});
    expect(cold).toBeGreaterThan(800);
    expect(fresh(g.tanks)).toBeLessThan(cold / 4);
  }
});

test("soldiers under a barrage plan their way out within a budget a tick, and all of them still take cover", async () => {
  const { gallipoliMap } = await import("./gallipoli-map");
  const { evadePlanRules } = await import("./artillery");
  const { botCommand } = await import("./bot-brain");
  const { idle } = await import("./command");
  const g = new Game(new WorldCollision(gallipoliMap), true, 9000, 2, undefined, { map: gallipoliMap, humanPlayerIds: [] });
  // Zero hour's bombardment falls on the whole defending line at once.
  const until = (g.offensive?.zeroHour?.at ?? 0) + 20 * 30;
  let worst = 0,
    evading = new Set<number>(),
    dearest = 0;
  while (g.tick < until) {
    g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
    worst = Math.max(worst, g.scheduler.used(g.tick, "evade"));
    for (const e of g.events) if (e.type === "artilleryEvade") evading.add(e.actor);
    for (const p of g.players) if (p.artilleryEvade) dearest = Math.max(dearest, 1);
  }
  // Many soldiers took cover from the shelling...
  expect(evading.size).toBeGreaterThan(15);
  expect(dearest).toBe(1);
  // ...and no tick planned more than the budget and the one search that crossed it.
  expect(worst).toBeGreaterThan(0);
  expect(worst).toBeLessThan(evadePlanRules.unitsPerTick * 2.5);
}, 120_000);
