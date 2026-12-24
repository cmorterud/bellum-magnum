// Simulation-only diagnostics, not a rendered/GPU frame-rate benchmark.
import { writeFileSync, readFileSync } from "node:fs";
import { Game } from "../src/simulation";
import { botCommand } from "../src/bot-brain";
import { WorldCollision } from "../src/collision-world";
import { pathfind } from "../src/navigation";
import { idle } from "../src/command";
import { villageMap } from "../src/village-map";
import { bodyBlocked, groundHeight, supportHeight } from "../src/map";
import { artilleryExplosionProfile } from "../src/destruction";
import { kitWarningMaxTicks } from "../src/kit-collapse";
import { dominationRules, flagContains } from "../src/domination";
const destructionOnly = process.argv.includes("--destruction-only");
// The manor is the town hall on the Grand-Place; read its site instead of assuming the map centre.
const manorSite = villageMap.buildings!.find((building) => building.id === "town-hall")!;
const g = new Game(new WorldCollision(villageMap), true, 120 * 30, 12345, undefined, { map: villageMap, humanPlayerIds: [] });
let shots = 0,
  deaths = 0,
  captures = 0,
  impacts = 0;
const upstairs = new Set<number>(),
  visits = new Set<string>(),
  began = performance.now();
while (!destructionOnly && g.phase === "playing") {
  g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
  for (const p of g.players) {
    if (!Number.isFinite(p.x + p.y + p.z + p.hp)) throw Error("Nonfinite soldier state");
    if (p.hp > 0 && p.y > 5.65 && Math.abs(p.x - manorSite.x) < 7.5 && Math.abs(p.z - manorSite.z) < 7) upstairs.add(p.id);
    if (p.hp > 0 && Math.abs(p.x) < 60) visits.add(p.team);
  }
  for (const e of g.events) {
    if (e.type === "fire") shots++;
    if (e.type === "death") deaths++;
    if (e.type === "capture") captures++;
    if (e.type === "artilleryImpact") impacts++;
  }
}
const battle = destructionOnly
  ? JSON.parse(readFileSync("playtest-artifacts/village-redesign-audit.json", "utf8")).battle
  : {
      simulationSeconds: g.tick / 30,
      cpuSeconds: (performance.now() - began) / 1000,
      shots,
      deaths,
      captures,
      impacts,
      scores: g.scores,
      teamsInVillage: [...visits],
      upstairsSoldiers: [...upstairs],
    };
if (!destructionOnly && (shots < 100 || captures < 2 || visits.size !== 2)) throw Error("Battle did not progress");
const d = new Game(new WorldCollision(villageMap), false, 6000, 1, undefined, { map: villageMap, ambientArtillery: false });
const initial = d.map.boxes.filter((b) => b.architecture?.building === "town-hall").length;
const manor = d.map.buildings!.find((building) => building.id === "town-hall")!.kit!;
const disallowedRemainders = () =>
  d.map.boxes.filter(
    (b) =>
      b.architecture?.building === "town-hall" &&
      !manor.survivors.includes(b.id!) &&
      !(b.architecture.part === "floor" && !b.supports) &&
      !b.id!.includes("porch"),
  );
// A failed house-kit part falls on a later simulation tick. The stone piers,
// ground slabs and standalone porch can remain after a structural collapse.
const settle = () => {
  for (let i = 0; i < kitWarningMaxTicks * 2 && Object.keys(d.map.destruction?.failing ?? {}).length; i++) d.step(idle());
};
const strikes = [];
const points = [
  [-5, -5],
  [5, -5],
  [-5, 5],
  [5, 5],
  [0, 0],
  [-6, -2],
  [6, 2],
];
for (let n = 0; n < 35; n++) {
  const [dx, dz] = points[n % points.length],
    x = manorSite.x + dx,
    z = manorSite.z + dz,
    from = { x, y: 30, z },
    to = { x, y: groundHeight(x, z, d.map) - 0.05, z };
  const fraction = d.collision.ray(from, to),
    at = { x, y: from.y + (to.y - from.y) * fraction + 0.03, z };
  const start = performance.now();
  d.explode(at, -1, null, { ...artilleryExplosionProfile, damage: 0 });
  const remaining = d.map.boxes.filter((b) => b.architecture?.building === "town-hall").length;
  strikes.push({ n: n + 1, atY: at.y, remaining, ms: performance.now() - start });
}
settle();
// Deliberately finish remaining ground-floor supports after the scattered
// vertical impacts, proving structural failure through real blast/occlusion rules.
for (let n = 0; n < 80 && disallowedRemainders().length; n++) {
  const object = Object.values(d.map.destruction!.objects).find(
    (o) => o.stage !== 2 && o.original.architecture?.building === "town-hall" && o.original.architecture.bearing,
  );
  if (!object) break;
  const b = object.original,
    alongX = b.w > b.d;
  const at = { x: b.x + (alongX ? 0 : -b.w / 2 - 0.12), y: (b.baseY ?? 0) + 0.45, z: b.z + (alongX ? -b.d / 2 - 0.12 : 0) };
  const start = performance.now();
  d.explode(at, -1, null, { ...artilleryExplosionProfile, damage: 0 });
  strikes.push({
    n: strikes.length + 1,
    atY: at.y,
    remaining: d.map.boxes.filter((b) => b.architecture?.building === "town-hall").length,
    ms: performance.now() - start,
  });
  settle();
}
const standing = disallowedRemainders();
if (standing.length)
  throw Error(
    `Manor retained ${standing.length} structural parts after bearing support bombardment: ${standing
      .slice(0, 4)
      .map((b) => b.id)
      .join(", ")}`,
  );
// Reach a clear position that can actually capture the flag. Its exact center
// may be a crater after the test without blocking the rest of the zone.
const approaches = [
  { dx: 0, dz: 0 },
  ...[1.5, 3, 4.5].flatMap((radius) =>
    Array.from({ length: 8 }, (_, i) => ({
      dx: radius * Math.cos((i * Math.PI) / 4),
      dz: radius * Math.sin((i * Math.PI) / 4),
    })),
  ),
];
const reachable = d.sectors
  .filter((flag) =>
    approaches.some(({ dx, dz }) => {
      const x = flag.x + dx,
        z = flag.z + dz;
      const y = supportHeight(x, z, d.map, groundHeight(flag.x, flag.z, d.map) + dominationRules.heightTolerance);
      const post = { x, y, z };
      return flagContains(d, post, flag) && !bodyBlocked(x, z, y, 0.4, d.map) && pathfind(d.map.spawn.blue, post, d.map).length > 0;
    }),
  )
  .map((flag) => flag.id);
const report = {
  battle,
  destruction: {
    initialManorParts: initial,
    finalManorParts: d.map.boxes.filter((b) => b.architecture?.building === "town-hall").length,
    finalBoxes: d.map.boxes.length,
    rubble: d.map.boxes.filter((b) => b.id?.startsWith("village-rubble-town-hall")).length,
    reachableFlags: reachable.length,
    reachable,
    strikes,
  },
  initialBoxes: villageMap.boxes.length,
};
writeFileSync("playtest-artifacts/village-redesign-audit.json", JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
const inaccessible = d.sectors.filter((flag) => !reachable.includes(flag.id)).map((flag) => flag.id);
if (inaccessible.length) throw Error(`Collapse left no path to a clear capture position at ${inaccessible.join(", ")}`);
