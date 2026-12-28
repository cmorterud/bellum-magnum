import type { summarizeWindows } from "../src/coop/room-stats";

// A room's lines as Analytics Engine keeps them for months (tools/coop-rooms.mjs
// reads them). The room is named by a short piece of its Durable Object id; an
// open squad or a public battle adds its name.

type RoomLine = {
  coopRoom: { map: string | null; tick: number; teamSize: number; playersConnected: number; pings: readonly unknown[] };
  roundEnded?: unknown;
  lastMinute?: unknown;
};

/** A minute of a room, or a round's end. */
export function statsPoint(id: string, name: string | undefined, json: string, line: RoomLine) {
  const { coopRoom } = line,
    minute = line.lastMinute as ReturnType<typeof summarizeWindows> | undefined;
  return {
    indexes: [id.slice(0, 16)],
    blobs: [line.roundEnded ? "roundEnded" : "minute", coopRoom.map ?? "", name ?? "", json.slice(0, 15_000)],
    doubles: [
      coopRoom.tick,
      coopRoom.teamSize,
      coopRoom.playersConnected,
      Math.max(0, ...coopRoom.pings.map(Number).filter(Number.isFinite)),
      minute?.ticksPerSecond?.mean ?? 0,
      minute?.ticksPerSecond?.min ?? 0,
      minute?.kbOutPerSecondPerPlayer ?? 0,
      Math.max(0, ...(minute?.bufferedMaxBytes ?? [0])),
    ],
  };
}

/** A report, a vote's end or a flag in a public battle. */
export function fairPlayPoint(
  id: string,
  name: string | undefined,
  json: string,
  map: string | undefined,
  game: { tick: number; teamSize: number } | undefined,
  players: number,
) {
  return {
    indexes: [id.slice(0, 16)],
    blobs: ["fairPlay", map ?? "", name ?? "", json.slice(0, 15_000)],
    doubles: [game?.tick ?? 0, game?.teamSize ?? 0, players, 0, 0, 0, 0, 0],
  };
}
