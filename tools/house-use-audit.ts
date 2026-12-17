// House use audit: plays one seeded all-bot match headless and records what
// happens to the kit houses of a map (Spring Offensive by default): how much
// of each house still stands over time and what knocked it down, how long
// soldiers spend inside (and upstairs), and how many kills and deaths happen
// inside, by cause. It answers "does anyone fight from these houses, or are
// they flattened first?".
//   npx esbuild tools/house-use-audit.ts --bundle --platform=node --format=esm --outfile=playtest-artifacts/house-use-audit.mjs
//   node playtest-artifacts/house-use-audit.mjs [map] [mode] [seed] [teamSize]
import { Game } from "../src/simulation";
import { botCommand } from "../src/bot-brain";
import { TestCollision } from "../src/collision-world";
import { prepareNavigation } from "../src/navigation";
import { idle } from "../src/command";
import { battlefields, battleModes } from "../src/battlefields";
import { supportsTanks } from "../src/tanks";
import type { Box } from "../src/map";

const [mapId = "spring-offensive", modeId = "default", seedText = "1", sizeText] = process.argv.slice(2);
const field = battlefields.find((m) => m.id === mapId)!;
const mode = battleModes(field).find((m) => m.id === modeId)!;
const map = mode.map;
const g = new Game(new TestCollision(map), true, 480 * 30, Number(seedText), { difficulty: "regular" }, {
  map, humanPlayerIds: [], tanks: supportsTanks(map), ...(sizeText ? { teamSize: Number(sizeText) } : {}),
});
prepareNavigation(g.map);

// Houses = kit buildings; a piece is structural if it is a wall, floor or stair.
type House = { id: string; name: string; x: number; z: number; w: number; d: number; baseY: number; pieces: Map<string, Box> };
const houses: House[] = [];
for (const b of g.map.buildings ?? []) {
  if (!b.kit) continue;
  const pieces = new Map<string, Box>();
  for (const p of g.map.boxes) if (p.id?.startsWith("kit-" + b.id + "-") && p.architecture && p.architecture.part !== "detail" && p.kind !== "rubble") pieces.set(p.id, p);
  if (!pieces.size) continue;
  houses.push({ id: b.id, name: b.name ?? b.id, x: b.x, z: b.z, w: b.w, d: b.d, baseY: b.baseY, pieces });
}
const pieceHouse = new Map<string, House>();
for (const h of houses) for (const id of h.pieces.keys()) pieceHouse.set(id, h);
const destroyedBy = new Map<string, string>(); // piece id -> cause
const alive = (h: House) => [...h.pieces.keys()].filter((id) => !destroyedBy.has(id)).length;
const inside = (h: House, p: { x: number; z: number }) => Math.abs(p.x - h.x) < h.w / 2 && Math.abs(p.z - h.z) < h.d / 2;
const houseAt = (p: { x: number; z: number }) => houses.find((h) => inside(h, p));

const stats = new Map(houses.map((h) => [h.id, {
  presence: 0, upstairs: 0, kills: 0, deaths: {} as Record<string, number>, hitsBy: {} as Record<string, number>,
  standing: [] as number[],
}]));
const start = g.offensive?.zeroHour?.at ?? 0;
const shellsNear: Record<string, number> = {};
let tick = 0;
let lastCause = new Map<string, string>(); // last blow kind per player

while (g.phase === "playing") {
  const before = new Map(g.players.map((p) => [p.id, { x: p.x, z: p.z }]));
  g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
  tick++;
  for (const e of g.events) {
    if (e.type === "damage") lastCause.set(String(e.actor), e.kind ?? "?");
    if (e.type === "destruction") {
      const c = e.change;
      if (houses.some((h) => Math.hypot(c.at.x - h.x, c.at.z - h.z) < Math.max(h.w, h.d) / 2 + 8))
        shellsNear[c.kind] = (shellsNear[c.kind] ?? 0) + 1;
      for (const o of c.objects) {
        const h = pieceHouse.get(o.id);
        if (!h) continue;
        const s = stats.get(h.id)!;
        s.hitsBy[c.kind] = (s.hitsBy[c.kind] ?? 0) + 1;
        if (o.hp <= 0 && !destroyedBy.has(o.id)) destroyedBy.set(o.id, c.kind);
      }
      for (const id of c.collapses ?? []) if (pieceHouse.has(id) && !destroyedBy.has(id)) destroyedBy.set(id, "collapse<-" + c.kind);
    }
    if (e.type === "death") {
      const victim = g.players[e.actor];
      const at = before.get(victim.id) ?? victim;
      const h = houseAt(at);
      if (h) { const s = stats.get(h.id)!; const k = lastCause.get(String(victim.id)) ?? "?"; s.deaths[k] = (s.deaths[k] ?? 0) + 1; }
      const killer = e.killer !== undefined ? g.players[e.killer] : undefined;
      const kAt = e.killer !== undefined ? before.get(e.killer) : undefined;
      if (killer && kAt && killer.team !== victim.team) { const kh = houseAt(kAt); if (kh) stats.get(kh.id)!.kills++; }
    }
  }
  if (tick % 30 === 0) for (const p of g.players) {
    if (p.hp <= 0) continue;
    const h = houseAt(p);
    if (!h) continue;
    const s = stats.get(h.id)!;
    s.presence++;
    if (p.y > h.baseY + 2.5) s.upstairs++;
  }
  if ((g.tick - start) % (30 * 30) === 0) for (const h of houses) stats.get(h.id)!.standing.push(Math.round(100 * alive(h) / h.pieces.size));
}
const o = g.offensive;
console.log(JSON.stringify({
  map: mapId, mode: modeId, seed: Number(seedText), minutes: +((g.tick - start) / 1800).toFixed(1), winner: g.winner,
  phases: o ? `${o.phase}/${o.phases.length}` : undefined,
  shellsNearHouses: shellsNear,
  houses: houses.map((h) => {
    const s = stats.get(h.id)!;
    const causes: Record<string, number> = {};
    for (const [id, k] of destroyedBy) if (pieceHouse.get(id) === h) causes[k] = (causes[k] ?? 0) + 1;
    return { id: h.id, pieces: h.pieces.size, standingEnd: Math.round(100 * alive(h) / h.pieces.size), standingEvery30s: s.standing.join(" "),
      destroyedBy: causes, soldierSeconds: s.presence, upstairsSeconds: s.upstairs, killsFromInside: s.kills, deathsInside: s.deaths };
  }),
}, null, 1));
