// The map editor's rule checks: what a layout should satisfy beyond what the
// game itself refuses (src/map-layout-patch.ts throws on those). Red checks
// block the editor's Submit; amber ones are worth a look but allowed.
//
// They run on the draft laid on the base map. Route checks need the walking
// graph, which takes a while to build on a big map, so they are separate
// (routeChecks) and the page runs them after the graph is ready.
import { ctfLayout } from "./ctf";
import { beyondPlayArea, canalDepthInto, coastDistance, groundHeight, playArea, topSurface, type Box, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { outOfReach } from "./map-armoury";
import { editorItems, type EditorItem } from "./map-editor-model";
import type { ModePatch } from "./map-layout-patch";
import { routesJoin } from "./navigation";

export type RuleLevel = "ok" | "warn" | "error";
export interface RuleResult {
  level: RuleLevel;
  text: string;
  // The item it is about, to select on click.
  item?: EditorItem;
}
export const ruleNumbers = {
  // A spawn this close to an enemy objective is warned about (a smaller map: a fifth of its length).
  spawnToEnemyFlag: 30,
  // Spawns this close: within the bots' rifle range of each other.
  spawnToSpawn: 59,
  // (a small map: three fifths of its length)
  // Flags should spread over at least this share of the length between the spawns.
  flagSpread: 0.35,
  // A new flag with no cover this close is warned about.
  flagCover: 15,
  // A sidecar needs this much open ground ahead of its shed.
  sidecarRunOut: 6,
  // Items this close count as the same spot when testing a mirrored map.
  mirrorSlack: 1.5,
};
// Box kinds a soldier or marker can't stand inside.
const solidKinds: ReadonlySet<Box["kind"]> = new Set([
  "building",
  "container",
  "masonry",
  "concrete",
  "bunker",
  "wood",
  "barrier",
  "gun",
  "tree",
  "log",
]);
const points: ReadonlySet<EditorItem["list"]> = new Set([
  "flags",
  "drops",
  "spawns",
  "phaseSpawns",
  "tankDepots",
  "motorcycles",
  "fieldGuns",
  "nests",
  "weaponPickups",
]);
const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);

// A solid box standing on the ground at this spot, if any.
function solidAt(map: MapDefinition, x: number, z: number, skip?: (b: Box) => boolean): Box | undefined {
  const ground = groundHeight(x, z, map);
  return map.boxes.find(
    (b) =>
      solidKinds.has(b.kind) &&
      !skip?.(b) &&
      Math.abs(x - b.x) < b.w / 2 &&
      Math.abs(z - b.z) < b.d / 2 &&
      (b.baseY ?? 0) <= ground + 0.3 &&
      (b.baseY ?? 0) + b.h >= ground + 1.2,
  );
}

/** The checks that need no walking graph, on the draft laid on the base map. */
export function layoutChecks(base: MapDefinition, draft: ModePatch, map: MapDefinition): RuleResult[] {
  const out: RuleResult[] = [],
    items = editorItems(base, draft, map);
  const markers = items.filter((i) => points.has(i.list)),
    area = playArea(map);
  const bad = (item: EditorItem, text: string, level: RuleLevel = "error") => out.push({ level, text: `${item.label}: ${text}`, item });

  // Red: where markers stand.
  const before = out.length;
  for (const item of markers) {
    if (beyondPlayArea(item.x, item.z, map) > 0) bad(item, "outside the play area");
    else if (map.coast && coastDistance(item.x, item.z, map) < 0) bad(item, "in the sea");
    else if (map.canal && canalDepthInto(item.x, item.z, map) > 0) bad(item, "in the canal");
    else if (item.list !== "nests" && item.list !== "weaponPickups" && solidAt(map, item.x, item.z)) bad(item, "inside a wall or building");
  }
  for (const c of items.filter((i) => i.list === "cover")) if (beyondPlayArea(c.x, c.z, map) > 0) bad(c, "outside the play area");
  if (out.length === before)
    out.push({ level: "ok", text: "Every flag, spawn, vehicle and gun stands in the play area, on land and in the open" });

  // Amber: "on top" with no roof under it, or no steps up the roof.
  for (const g of items.filter((i) => (i.list === "nests" || i.list === "weaponPickups") && i.onTop)) {
    if (topSurface(g.x, g.z, map) - groundHeight(g.x, g.z, map) < 0.5)
      bad(g, "set on top, but there is no roof here: it stands on the ground", "warn");
    else if (outOfReach(g, map)) bad(g, "on a roof with no steps up to it: bots leave it alone", "warn");
  }

  // Red: a sidecar must be able to drive out of its shed.
  for (const m of items.filter((i) => i.list === "motorcycles")) {
    const ahead = { x: Math.sin(m.yaw ?? 0), z: -Math.cos(m.yaw ?? 0) };
    for (let s = 2; s <= ruleNumbers.sidecarRunOut; s += 1) {
      const x = m.x + ahead.x * s,
        z = m.z + ahead.z * s,
        box = solidAt(map, x, z);
      if (box || beyondPlayArea(x, z, map) > 0) {
        bad(m, "can't drive out: something blocks the way it faces");
        break;
      }
    }
  }

  // Amber: spawns too near the enemy.
  const length = Math.max(area.width, area.depth);
  const near = Math.min(ruleNumbers.spawnToEnemyFlag, length / 5);
  const spawns = items.filter((i) => i.list === "spawns" || i.list === "phaseSpawns");
  const stands = map.scoring === "ctf" ? ctfLayout(map)?.pickups : undefined;
  for (const s of spawns) {
    // Enemy objectives: the other side's stands, or the flags it starts holding.
    const enemy = stands
      ? stands.filter((p) => p.team !== s.team)
      : map.offensive
        ? []
        : map.sectors.filter((f) => f.home && f.home !== s.team);
    const close = enemy.find((f) => dist(f, s) < near);
    if (close) bad(s, `${dist(close, s).toFixed(0)} m from an enemy flag (${close.id}); raiders can be caught at spawn`, "warn");
  }
  const [blue, red] = [map.spawn.blue, map.spawn.red];
  if (dist(blue, red) < Math.min(ruleNumbers.spawnToSpawn, length * 0.6))
    out.push({ level: "warn", text: `The two spawns are ${dist(blue, red).toFixed(0)} m apart, inside rifle range of each other` });

  // Amber: flags spread across the map (every mode uses the whole map).
  const axis = { x: red.x - blue.x, z: red.z - blue.z },
    span = Math.hypot(axis.x, axis.z);
  if (span > 1 && map.sectors.length > 1) {
    const along = map.sectors.map((f) => ((f.x - blue.x) * axis.x + (f.z - blue.z) * axis.z) / span);
    const spread = (Math.max(...along) - Math.min(...along)) / span;
    if (spread < ruleNumbers.flagSpread)
      out.push({
        level: "warn",
        text: `The flags cover only ${(spread * 100).toFixed(0)}% of the ground between the spawns; every mode should use the whole map`,
      });
    else out.push({ level: "ok", text: "The flags spread across the map" });
  }

  // Amber: a mirrored map stays mirrored.
  const mirrored = (list: { x: number; z: number }[]) =>
    list.every((a) => list.some((b) => Math.hypot(a.x + b.x, a.z + b.z) < ruleNumbers.mirrorSlack));
  const baseMarkers = editorItems(base, {}).filter((i) => points.has(i.list));
  if (baseMarkers.length > 2 && mirrored(baseMarkers)) {
    const lonely = markers.filter((a) => !markers.some((b) => Math.hypot(a.x + b.x, a.z + b.z) < ruleNumbers.mirrorSlack));
    if (lonely.length) for (const item of lonely) bad(item, "has no twin on the other half of this mirrored map", "warn");
    else out.push({ level: "ok", text: "Both halves still mirror each other" });
  }

  // Amber: new cover in the way.
  for (const c of items.filter((i) => i.list === "cover")) {
    const street = map.streets?.find((s) =>
      s.points.some((p, k) => k > 0 && segmentDistance(c, s.points[k - 1], p) < s.width / 2 + Math.max(c.w!, c.d!) / 2),
    );
    if (street) bad(c, "stands on a road", "warn");
    const door = map.boxes.find(
      (b) => b.architecture?.opening === "door" && Math.hypot(b.x - c.x, b.z - c.z) < 1.5 + Math.max(c.w!, c.d!) / 2,
    );
    if (door) bad(c, "blocks a doorway", "warn");
    for (const m of items.filter((i) => i.list === "motorcycles")) {
      const ahead = { x: Math.sin(m.yaw ?? 0), z: -Math.cos(m.yaw ?? 0) };
      if (
        segmentDistance(c, m, { x: m.x + ahead.x * ruleNumbers.sidecarRunOut, z: m.z + ahead.z * ruleNumbers.sidecarRunOut }) <
        Math.max(c.w!, c.d!) / 2 + 1
      )
        bad(c, "blocks a patrol car's way out", "warn");
    }
  }

  // Amber: new flags in the open.
  for (const f of items.filter((i) => i.list === "flags" && i.added)) {
    const cover = map.boxes.some((b) => b.h >= 0.8 && b.kind !== "wire" && dist(b, f) < ruleNumbers.flagCover);
    if (!cover) bad(f, `no cover within ${ruleNumbers.flagCover} m`, "warn");
  }
  return out;
}

/** Whether bots can walk from each spawn to every objective (needs the walking graph; undefined until it is built). */
export function routeChecks(base: MapDefinition, draft: ModePatch, map: MapDefinition, routes = map): RuleResult[] | undefined {
  const items = editorItems(base, draft, map),
    out: RuleResult[] = [];
  const goals = items.filter((i) => i.list === "flags" || i.list === "drops");
  for (const s of items.filter((i) => i.list === "spawns" || i.list === "phaseSpawns")) {
    for (const g of goals) {
      const joined = routesJoin(s, [g], routes);
      if (joined === undefined) return undefined;
      if (!joined) out.push({ level: "error", text: `Bots can't walk from ${s.label.toLowerCase()} to ${g.label.toLowerCase()}`, item: g });
    }
  }
  if (!out.length) out.push({ level: "ok", text: "Bots can walk from every spawn to every flag" });
  return out;
}

function segmentDistance(p: Vec, a: Vec, b: Vec) {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
}
/** Whether a set of results lets the editor submit. */
export const submittable = (results: RuleResult[]) => !results.some((r) => r.level === "error");
