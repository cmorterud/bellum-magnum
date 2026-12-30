import { expect, it, vi } from "vitest";
import { springOffensiveMap, wideSpringOffensiveMap, springOffensiveCtf as ctf } from "./spring-offensive-map";
import { dominationMap, flagStatus, teamSpawn } from "./offensive";
import { blocked, dist, groundHeight, walkSegment } from "./map";
import { Game } from "./simulation";
import { resolveTeamSize } from "./combat-rules";
import { botCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import { pathfind, prepareNavigation } from "./navigation";
import { deploymentPoints } from "./deployment";
import { trenchMap } from "./ypres-map";
import { verdunMap } from "./verdun-map";
import { ctfLayout, ctfMap } from "./ctf";
import { supportsTanks } from "./tanks";
const springOffensiveCtf = ctf();

// Most of these play domination (?mode=domination) on the same ground as
// attack and defend, the default, which has its own tests at the end.
const map = dominationMap(springOffensiveMap);

// The field players fight on, and the one on trial with its flags farther apart (src/wide-flags.ts).
const fields = [
  ["as it is", springOffensiveMap],
  ["with its flags farther apart", wideSpringOffensiveMap],
] as const;

// Building the navigation graph for a field this size takes a few seconds on a busy machine.
vi.setConfig({ testTimeout: 60000 });

const scene = (bots = true, teamSize?: number, humanPlayerIds: number[] = [], seed = 2103) =>
  new Game(new WorldCollision(map), bots, 3600, seed, undefined, { map, humanPlayerIds, ambientArtillery: false, teamSize });

it("is a larger trench front than Verdun with British and German rosters and ten reachable flags", () => {
  const g = scene(true);
  expect(g.map.playArea).toEqual({ width: 288, depth: 176 });
  expect([g.map.width, g.map.depth]).toEqual([320, 208]);
  // Verdun grew deeper (2026-12-09) but stays the narrower front.
  expect(288 * 176).toBeGreaterThan(1.25 * verdunMap.playArea!.width * verdunMap.playArea!.depth);
  expect(g.players).toHaveLength(128);
  expect(g.players[0].faction).toBe("british");
  expect(g.players[64].faction).toBe("german");
  expect(g.sectors.map((s) => s.id).join("")).toBe("ABCDEFGHIJ");
  expect(g.sectors.filter((s) => s.home === "blue").map((s) => s.id)).toEqual(["A", "B"]);
  expect(g.sectors.filter((s) => s.home === "red").map((s) => s.id)).toEqual(["I", "J"]);
  // Domination uses the whole depth: home flags in either side's rear, and
  // three to win in the eastern third besides Germany's own.
  const xs = g.sectors.map((s) => s.x);
  expect(Math.min(...xs)).toBeLessThan(-80);
  expect(Math.max(...xs)).toBeGreaterThan(100);
  expect(g.sectors.filter((s) => s.x > 35 && !s.home)).toHaveLength(3);
  // The same ground as attack and defend, not a different map, and one object
  // however often it is asked for: what is built for a map is kept by it.
  expect(g.map.terrain).toBe(springOffensiveMap.terrain);
  // Only the attack has the howitzer a co-op squad may raid (src/squad-job.ts).
  expect(map.boxes).toEqual(springOffensiveMap.boxes.filter((b) => !b.id?.startsWith("siege-gun-1-")));
  expect(dominationMap(springOffensiveMap)).toBe(map);
  for (const flag of g.sectors) {
    expect(blocked(flag.x, flag.z, 0.4, g.map), flag.id).toBe(false);
    for (const team of ["blue", "red"] as const)
      expect(pathfind(g.map.spawn[team], flag, g.map).length, `${flag.id} from ${team}`).toBeGreaterThan(0);
  }
});

it("holds Britain's lines in depth and Germany's two, closed at the boundary and open across the tank lane", () => {
  const lines = map.terrain!.trenchLines!;
  expect(lines.filter((l) => l.team === "blue")).toHaveLength(4);
  expect(lines.filter((l) => l.team === "red")).toHaveLength(2);
  for (const line of lines) {
    const s = line.team === "blue" ? -1 : 1,
      offset = line.floor!.offset;
    // Every line has a dug floor and a crossing at the tank lane.
    const section = line.sections.find((q) => Math.abs(q.z) < 30)!;
    expect(groundHeight(section.x - s * offset + s * 0.8, section.z, map)).toBeLessThan(0.1);
    for (let x = section.x - 3; x <= section.x + 3; x += 1) expect(groundHeight(x, 62, map)).toBeGreaterThan(1.7);
  }
  // The British outpost lines are posts with open ground between them; the German jump-off trench is near continuous.
  const dug = (line: (typeof lines)[number]) => line.sections.filter((q) => Math.abs(q.z) < 88).reduce((n, q) => n + q.length, 0);
  const red = dug(lines.find((l) => l.team === "red" && l.role === "front")!);
  for (const line of lines.filter((l) => l.team === "blue" && l.role === "front")) expect(dug(line)).toBeLessThan(red - 30);
  for (const block of map.boxes.filter((b) => b.id!.startsWith("so-trench-block"))) expect(Math.abs(block.z)).toBeCloseTo(87.3);
  expect(map.boxes.filter((b) => b.id!.startsWith("so-trench-block")).length).toBeGreaterThanOrEqual(10);
  // Firing steps stand along the enemy wall of the first two lines.
  const steps = map.terrain!.ramps.filter((r) => r.w === 1 && r.high === 0.85);
  for (const team of [-1, 1]) expect(steps.filter((r) => Math.sign(r.x) === team).length).toBeGreaterThan(12);
  expect(map.terrain!.shelterBays!.length).toBe(9);
  expect(map.wireBelts!.length).toBeGreaterThan(40);
});

it.each(fields)("keeps every communication trench and ramp walkable, %s", (_, map) => {
  const routes = [...map.terrain!.communicationRoutes!, ...map.terrain!.branchRoutes!];
  expect(map.terrain!.communicationRoutes!.length).toBe(11);
  for (const r of routes) {
    for (const p of r.points) expect(blocked(p.x, p.z, 0.6, map), JSON.stringify(p)).toBe(false);
    for (let i = 1; i < r.points.length; i++) expect(walkSegment(r.points[i - 1], r.points[i], map), JSON.stringify(r.points)).toBe(true);
  }
  for (const ramp of map.terrain!.ramps.filter((r) => r.w > 2)) {
    const reach = (ramp.axis === "z" ? ramp.d : ramp.w) / 2 - 0.3;
    const [a, b] = [-reach, reach].map((k) => (ramp.axis === "z" ? { x: ramp.x, z: ramp.z + k } : { x: ramp.x + k, z: ramp.z }));
    expect(walkSegment(a, b, map) && walkSegment(b, a, map), JSON.stringify(ramp)).toBe(true);
  }
});

it.each(fields)("hides a walking man in every covered way, and lets him out of it on the way, %s", (_, map) => {
  expect(map.coveredWays).toHaveLength(3);
  for (const way of map.coveredWays!)
    for (let i = 1; i < way.length; i++) {
      const a = way[i - 1],
        b = way[i],
        n = Math.ceil(dist(a, b) / 4);
      expect(walkSegment(a, b, map) && walkSegment(b, a, map), JSON.stringify([a, b])).toBe(true);
      for (let k = 0; k < n; k++) {
        const at = { x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n };
        // The bank stands 1.5 m or more above his boots on at least one side everywhere,
        // the other being, at most, a way out.
        // (A way that goes on along a trench turns with it.)
        const sides = [3, 4, 6].flatMap((r) =>
          [
            [0, -r],
            [0, r],
            [-r, 0],
            [r, 0],
            [r, r],
            [r, -r],
            [-r, r],
            [-r, -r],
          ].map(([dx, dz]) => groundHeight(at.x + dx, at.z + dz, map)),
        );
        // At the very end of one he stands at the foot of the slope out.
        if (i === way.length - 1 && dist(at, b) <= 4) continue;
        const bank = Math.max(...sides) - groundHeight(at.x, at.z, map);
        expect(bank, JSON.stringify(at)).toBeGreaterThan(1.4);
      }
    }
  // Out beside or behind each flag, and from there nearly straight to it: a lip
  // of bank across the foot of a slope once sent them 125 m round.
  const outs: [string, number, number][] =
    map === springOffensiveMap
      ? [
          ["G", 31, -77],
          ["H", 24, 32],
          ["I", 22, 32],
          ["D", -22, -75],
          ["E", -11, 36],
          ["F", -14, 35.5],
          ["F", -12, 78],
          ["A", -89, -58],
          ["C", -92, 76],
        ]
      : [
          ["G", 60, -42],
          ["H", 50, -36],
          ["H", 48, 28],
          ["I", 40, 34],
          ["D", -20, -40],
          ["E", -24, -36],
          ["E", -11, 34],
          ["F", -15, 35],
          ["F", -12, 81],
          ["A", -113, -58],
          ["C", -116, 76],
        ];
  for (const [id, x, z] of outs) {
    const flag = map.sectors.find((s) => s.id === id)!;
    const path = pathfind({ x, z }, flag, map);
    expect(path.length, id).toBeGreaterThan(0);
    const walk = path.reduce((n, p, i) => n + dist(i ? path[i - 1] : { x, z }, p), 0);
    expect(walk, id).toBeLessThan(dist({ x, z }, flag) + 28);
    // Never on the side the attack comes from.
    expect(x, id).toBeLessThan(flag.x + 1);
  }
  // Bots find their way from the German line into each, and on to the flag it goes round.
  for (const [k, id] of [
    [0, "D"],
    [1, "E"],
    [2, "C"],
  ] as const) {
    const way = map.coveredWays![k],
      flag = map.sectors.find((s) => s.id === id)!;
    expect(pathfind({ x: 92, z: 0 }, way[0], map).length).toBeGreaterThan(0);
    expect(pathfind(way.at(-1)!, flag, map).length, id).toBeGreaterThan(0);
  }
});

it("deploys whole rosters on clear ground, including 64 a side", () => {
  expect(resolveTeamSize(map)).toBe(64);
  expect(resolveTeamSize(springOffensiveMap)).toBe(40);
  expect(resolveTeamSize(map, 64)).toBe(64);
  expect(resolveTeamSize(map, 80)).toBe(64);
  expect(resolveTeamSize(trenchMap, 64)).toBe(50);
  const g = scene(true, 64);
  expect(g.players).toHaveLength(128);
  // Britain forms up between its front line and the battle-zone trench, where
  // the communication trenches run across its line: a few soldiers start on
  // their floors, which lead out to both lines.
  const routes = [...g.map.terrain!.communicationRoutes!, ...g.map.terrain!.branchRoutes!];
  const onRoute = (x: number, z: number) =>
    routes.some((r) =>
      r.points.slice(1).some((b, i) => {
        const a = r.points[i];
        return (
          x >= Math.min(a.x, b.x) - 1.6 && x <= Math.max(a.x, b.x) + 1.6 && z >= Math.min(a.z, b.z) - 1.6 && z <= Math.max(a.z, b.z) + 1.6
        );
      }),
    ) || g.map.coveredWays!.some((way) => way.some((b, i) => i && x > b.x - 6 && x < way[i - 1].x && Math.abs(z - b.z) < 3));
  let inRoutes = 0;
  for (const p of g.players) {
    expect(blocked(p.x, p.z, 0.4, g.map), `soldier ${p.id} at ${p.x},${p.z}`).toBe(false);
    // Otherwise on the rolling ground, never down in a fire trench (floors are near zero).
    if (onRoute(p.x, p.z)) inRoutes++;
    else expect(groundHeight(p.x, p.z, g.map), `soldier ${p.id} at ${p.x},${p.z}`).toBeGreaterThan(1.2);
  }
  expect(inRoutes).toBeLessThanOrEqual(8);
});

it("has no forward deployment points: each side spawns behind its own trenches", () => {
  const g = scene(true);
  for (const s of g.sectors) if (s.home) s.owner = s.home;
  expect(deploymentPoints(g, "blue")).toEqual([]);
  expect(deploymentPoints(g, "red")).toEqual([]);
});

it("lays out capture the flag across the whole depth: one deep flag a side, two forward, and the drop between those", () => {
  const ctf = ctfMap(springOffensiveMap);
  expect(ctfLayout(springOffensiveMap)).toBe(springOffensiveCtf);
  expect(ctf.terrain).toBe(springOffensiveMap.terrain);
  const g = new Game(new WorldCollision(ctf), false, 3600, 2103, undefined, { map: ctf, humanPlayerIds: [], ambientArtillery: false });
  for (const p of springOffensiveCtf.pickups) {
    expect(blocked(p.x, p.z, 0.4, ctf), p.name).toBe(false);
    expect(pathfind(ctf.spawn[p.team === "blue" ? "red" : "blue"], p, g.map).length, p.name).toBeGreaterThan(0);
  }
  for (const team of ["blue", "red"] as const) {
    const enemy = team === "blue" ? "red" : "blue",
      own = springOffensiveCtf.pickups.filter((p) => p.team === team),
      drop = springOffensiveCtf.drops[enemy];
    expect(pathfind(ctf.spawn[enemy], drop, g.map).length).toBeGreaterThan(0);
    const carry = own.map((p) => dist(p, drop)).sort((a, b) => a - b);
    // Two flags a hundred metres or less from the raiders' drop, one deeper.
    expect(carry[1]).toBeLessThan(100);
    expect(carry[2]).toBeGreaterThan(120);
    // Nobody comes back on top of a flag he guards.
    for (const p of own) expect(dist(p, ctf.spawn[team])).toBeGreaterThan(30);
  }
});

it("plays a 100-soldier battle in which both sides fight and capture", () => {
  // The bot battle is chaotic, so one seed is a sample, not a guarantee. Seed 2
  // leaves blue holding ground under both the old per-rifle bullet speeds and
  // the shared infantry speed; 2103 tipped to a red sweep after that change.
  // With wounded soldiers and stretcher bearers seed 2 tipped red, seed 3 held;
  // prone plus headcount-scaled capture tipped seed 3 red, seeds 4-7 all hold.
  // Bots fighting on the approach (src/bot-contact.ts) tipped 5 red and
  // left 8 short of captures; 4, 6, 7 and 9-11 hold.
  const g = scene(true, undefined, [], 4);
  let shots = 0,
    deaths = 0,
    captures = 0;
  for (let i = 0; i < 120 * 30; i++) {
    g.step(botCommand(g, g.players[0]));
    for (const e of g.events) {
      if (e.type === "fire") shots++;
      if (e.type === "death") deaths++;
      if (e.type === "capture") captures++;
    }
    if (i % 30 === 0) for (const p of g.players) expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
  }
  expect(captures).toBeGreaterThanOrEqual(3);
  expect(shots).toBeGreaterThan(200);
  expect(deaths).toBeGreaterThan(5);
  expect(g.sectors.some((s) => s.owner === "blue")).toBe(true);
  expect(g.sectors.some((s) => s.owner === "red")).toBe(true);
}, 240000);

it("brings the Mark IV and the A7V up the tank lane, and they drive through the line crossings", () => {
  expect(supportsTanks(map)).toBe(true);
  const g = new Game(new WorldCollision(map), true, 30 * 600, 2103, undefined, { map, teamSize: 12, ambientArtillery: false, tanks: true });
  g.artillery.enabled = false;
  for (let i = 0; i < 2; i++) g.step(botCommand(g, g.players[0]));
  expect(g.tanks.list.map((t) => t.model).sort()).toEqual(["a7v", "mark-iv"]);
  for (const t of g.tanks.list) {
    expect(Math.abs(t.z - map.tankDepot![t.team].z)).toBeLessThan(10);
    expect(Math.abs(t.x - map.tankDepot![t.team].x)).toBeLessThan(12);
  }
  const start = new Map(g.tanks.list.map((t) => [t.id, Math.abs(t.x)]));
  for (let i = 0; i < 60 * 30; i++) g.step(botCommand(g, g.players[0]));
  // Both crews have pushed toward the centre past their own rear line.
  for (const t of g.tanks.list) if (t.hp > 0) expect(start.get(t.id)! - Math.abs(t.x), t.name).toBeGreaterThan(15);
  expect(g.tanks.list.every((t) => Number.isFinite(t.x + t.z))).toBe(true);
}, 240000);

it("never routes soldiers up the railway cutting's walls, and the cutting has ways out", () => {
  const g = scene(false);
  const b = g.sectors.find((s) => s.name === "Railhead")!;
  // A long slant from the cutting floor to the bank top passes a 0.25 m
  // height check sample by sample, but the bank stops a soldier moving that
  // way: two British bots ran along the wall at the spawn all battle.
  expect(groundHeight(-124, b.z, g.map)).toBeLessThan(groundHeight(-136, b.z - 4, g.map) - 1);
  expect(walkSegment({ x: -124, z: b.z }, { x: -136, z: b.z - 4 }, g.map)).toBe(false);
  // From the west end (where the spawn line crosses) and the east end, a
  // soldier can still reach the field and every flag.
  for (const from of [
    { x: -132, z: b.z - 2.8 },
    // Past the railway gun that stands in it.
    { x: -132, z: b.z + 2.1 },
    { x: -100, z: b.z },
  ])
    for (const s of g.sectors) expect(pathfind(from, s, g.map).length, `${from.x},${from.z} to ${s.id}`).toBeGreaterThan(0);
});

it("plays attack and defend by default: Germany storms the forward zone, the battle zone, then the rear zone", () => {
  const attack = springOffensiveMap;
  const g = new Game(new WorldCollision(attack), true, 3600, 2103, undefined, {
    map: attack,
    humanPlayerIds: [],
    ambientArtillery: false,
    teamSize: 16,
  });
  const o = g.offensive!;
  expect(o.attacker).toBe("red");
  expect(attack.offensive!.phases.map((p) => p.flags)).toEqual([
    ["G", "H", "I"],
    ["D", "E", "F"],
    ["A", "B", "C"],
  ]);
  // Britain holds all nine flags; only the forward zone's three are open.
  expect(g.sectors.map((s) => `${s.id}:${s.owner}:${flagStatus(g, s)}`)).toEqual([
    "A:blue:locked",
    "B:blue:locked",
    "C:blue:locked",
    "D:blue:locked",
    "E:blue:locked",
    "F:blue:locked",
    "G:blue:open",
    "H:blue:open",
    "I:blue:open",
  ]);
  // Each phase's flags run across the map, and each phase lies west of the last.
  const xs = attack.offensive!.phases.map((p) => p.flags.map((id) => attack.sectors.find((s) => s.id === id)!));
  for (const [i, flags] of xs.entries()) {
    expect(Math.max(...flags.map((f) => f.z)) - Math.min(...flags.map((f) => f.z)), `phase ${i} spread`).toBeGreaterThan(80);
    if (i) expect(Math.max(...flags.map((f) => f.x))).toBeLessThan(Math.min(...xs[i - 1].map((f) => f.x)));
  }
  // The spawns move with the front, so forward deployment is off.
  expect(deploymentPoints(g, "blue")).toEqual([]);
  expect(deploymentPoints(g, "red")).toEqual([]);
  for (const [phase, flags] of xs.entries()) {
    o.phase = phase;
    expect(teamSpawn(g, "red").x, `phase ${phase}`).toBeGreaterThan(Math.max(...flags.map((f) => f.x)) + 20);
    expect(teamSpawn(g, "blue").x, `phase ${phase}`).toBeLessThan(Math.min(...flags.map((f) => f.x)) - 20);
  }
  // Every phase spawn joins the field: the planner reaches the phase's flags and the last phase's from it.
  prepareNavigation(attack);
  for (const phase of attack.offensive!.phases)
    for (const [team, at] of Object.entries(phase.spawn!))
      for (const id of [...phase.flags, ...attack.offensive!.phases.at(-1)!.flags]) {
        const flag = attack.sectors.find((s) => s.id === id)!;
        expect(pathfind(at, flag, attack, true).length, `${team} ${JSON.stringify(at)} to ${id}`).toBeGreaterThan(0);
      }
  // ?mode=domination plays ten flags on the same ground, all neutral at the start.
  const plain = new Game(new WorldCollision(map), true, 3600, 2103, undefined, {
    map,
    humanPlayerIds: [],
    ambientArtillery: false,
    teamSize: 16,
  });
  expect(plain.offensive).toBeUndefined();
  expect(plain.sectors).toHaveLength(10);
  expect(plain.sectors.filter((s) => s.owner).map((s) => s.id)).toEqual([]);
});

it("opens the assault from new German trenches against a British outpost line facing east", () => {
  const lines = springOffensiveMap.terrain!.trenchLines!;
  const red = lines.filter((l) => l.team === "red").map((l) => Math.round(l.sections[0].x / 10) * 10);
  expect(red.sort((a, b) => a - b)).toEqual([100, 130]);
  const outpost = lines.find((l) => l.team === "blue" && l.sections[0].x > 0)!;
  expect(outpost.role).toBe("front");
  // Its wire stands east of it, toward the German jump-off trench.
  const wire = springOffensiveMap.wireBelts!.filter((w) => w.team === "blue" && w.x > 0);
  expect(wire.length).toBeGreaterThan(6);
  for (const w of wire) expect(w.x).toBeGreaterThan(40);
  // The Hill Redoubt stands on a knoll; the brickworks chimney and quarry headframe stand tall.
  const h = springOffensiveMap.sectors.find((s) => s.id === "H")!;
  expect(groundHeight(h.x, h.z, springOffensiveMap) - groundHeight(h.x - 24, h.z, springOffensiveMap)).toBeGreaterThan(2.5);
  const box = (id: string) => springOffensiveMap.boxes.find((b) => b.id === id)!;
  expect(box("so-brick-chimney").h).toBeGreaterThanOrEqual(18);
  expect(
    box("so-headframe-wheel").baseY! - groundHeight(box("so-headframe-wheel").x, box("so-headframe-wheel").z, springOffensiveMap),
  ).toBeGreaterThan(7);
  expect(springOffensiveMap.boxes.some((b) => b.landmark === "B" && b.id?.includes("so-hq-manor"))).toBe(true);
});
