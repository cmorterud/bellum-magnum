// What a man's boot comes down on.
import { inCraterPond } from "./no-mans-land";
import { onFloodTrack } from "./standing-water";
import { duckboards, intactBoard } from "./duckboards";
import { waterDepth } from "./weather";
import { groundField, villageRoad } from "./ground-surface";
import { fortLevel, inFortRect } from "./fort-plan";
import { baseGroundHeight, groundHeight, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";

export function footSurface(
  p: Vec,
  map: MapDefinition,
  boards = duckboards(map),
  // In the rain (src/weather.ts): the flood level, so water reaches farther
  // and the mud is heavy.
  flood?: number,
): "wood" | "mud" | "concrete" | "leaves" | "splash" | "sludge" {
  if (map.fort) {
    const level = fortLevel(p.y ?? 0);
    if (level === "roof") return "mud";
    if (level === "cistern") return (p.y ?? 0) < map.fort.waterHeight && inFortRect(p, map.fort.water) ? "splash" : "concrete";
    if (map.fort.rooms.some((room) => room.id === "barracks" && inFortRect(p, room))) return "wood";
  }
  // An airship's keel, catwalks and decks are all planked.
  if (map.sky) return "wood";
  if (!map.terrain) return "concrete";
  if (map.buildings && p.y !== undefined) {
    const floor = map.boxes.find(
      (b) => b.walkable && Math.abs((b.baseY ?? 0) + b.h - p.y!) < 0.12 && Math.abs(p.x - b.x) <= b.w / 2 && Math.abs(p.z - b.z) <= b.d / 2,
    );
    if (floor) return floor.kind === "wood" ? "wood" : "concrete";
  }
  if (villageRoad(map, p.x, p.z) > 0.7 && groundHeight(p.x, p.z, map) > baseGroundHeight(p.x, p.z, map) - 0.15) return "concrete";
  const board = boards.find((b) => Math.abs(p.x - b.x) <= 0.65 && Math.abs(p.z - b.z) <= 0.9);
  if (board && intactBoard(board, map)) return "wood";
  const y = groundHeight(p.x, p.z, map);
  if (onFloodTrack(p.x, p.z, map, y)) return "wood";
  if (map.woodland && y > 1.5 && y >= baseGroundHeight(p.x, p.z, map) - 0.15 && groundField(map, p.x, p.z).litter > 0.35) return "leaves";
  if (flood !== undefined) return waterDepth(p, map, flood) > 0.03 ? "splash" : "sludge";
  return inCraterPond(p, map) ? "splash" : "mud";
}
