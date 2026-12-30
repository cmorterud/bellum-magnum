// What a player is told and hears of the wagons on the move
// (src/rolling-stock.ts): the engine's whistle, the rake rolling and its
// buffers closing up as it stops, and a line on the screen when he is on the rails.
import type { V3 } from "./engine/vec";
import { groundHeight, type MapDefinition } from "./map";
import { rollingAt, rollingLane, rollingRules, type RollingTrack } from "./rolling-stock";
import type { Game } from "./simulation";

/** Metres either side of the wagons that count as standing on the rails. */
const beside = 0.6;

/** The line on the screen now, if any: a man on the rails is told to get off them, his neighbours that they are moving. */
export function rollingLine(g: Pick<Game, "map" | "tick" | "localPlayer" | "phase">): string | undefined {
  const p = g.localPlayer;
  if (!g.map.rollingStock || !p || p.hp <= 0 || g.phase !== "playing") return;
  for (const track of g.map.rollingStock) {
    if (!track.crushes) continue;
    const at = rollingAt(track, g.tick),
      lane = rollingLane(g.map, track.id);
    if (!lane || !(at.moving || at.whistled)) continue;
    // Not up on the footbridge or a wagon.
    const low = p.y < groundHeight(p.x, p.z, g.map) + 0.3,
      inside = p.x > lane.x0 - beside && p.x < lane.x1 + beside && p.z > lane.z0 - 1 && p.z < lane.z1 + 1,
      onRails = inside && low;
    if (onRails) return at.moving ? "ON THE RAILS · GET CLEAR" : `ON THE RAILS · GET CLEAR · ${Math.ceil(at.next / 30)}`;
    // While they roll as well as before: stepping in front of one is what kills.
    if (low && Math.abs(p.x - (lane.x0 + lane.x1) / 2) < 7) return "WAGONS MOVING · KEEP OFF THE RAILS";
  }
}

/** Where a track's noise comes from: its first box, the engine. */
export function rollingHead(map: MapDefinition, track: RollingTrack): V3 | undefined {
  const b = map.boxes.find((q) => q.id === track.boxes[0]);
  return b && { x: b.x, y: (b.baseY ?? 0) + 1.5, z: b.z };
}

export type RollingSound = { kind: "whistle" | "roll" | "buffers"; track: RollingTrack; at: V3; seconds: number };
/** The last tick each page heard the wagons at. */
const heard = new WeakMap<MapDefinition, number>();
/** What has started sounding since this was last asked. */
export function rollingSounds(map: MapDefinition, tick: number): RollingSound[] {
  if (!map.rollingStock) return [];
  const last = heard.get(map) ?? tick;
  heard.set(map, tick);
  // One long gone when the page came to it (a match joined late) is let go.
  if (tick <= last || tick - last > 30) return [];
  const since = (when: number) => when > last && when <= tick;
  return map.rollingStock.flatMap((track): RollingSound[] => {
    const now = rollingAt(track, tick),
      at = rollingHead(map, track);
    if (!at) return [];
    const starts = now.into === Infinity ? Infinity : tick - now.into,
      sounds: RollingSound[] = [];
    if (track.crushes && since(tick + now.next - rollingRules.warning * 30)) sounds.push({ kind: "whistle", track, at, seconds: 1.6 });
    if (since(starts)) sounds.push({ kind: "roll", track, at, seconds: track.move });
    if (track.crushes && since(starts + track.move * 30)) sounds.push({ kind: "buffers", track, at, seconds: 0.6 });
    return sounds;
  });
}
