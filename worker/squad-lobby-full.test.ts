import { DatabaseSync } from "node:sqlite";
import { expect, it, vi } from "vitest";
import { battleRoomPattern, squadListSize } from "../src/coop/squads";
import { defaultMaxRooms } from "../src/net/room-cap";

// The squad lobby (worker/squad-lobby.ts) on a real SQLite, with as many
// battles running as it may hold.
vi.mock("cloudflare:workers", () => ({
  DurableObject: class {
    constructor(
      public ctx: unknown,
      public env: unknown,
    ) {}
  },
}));

// Codes leave out 0 and 1, so those digits become letters.
const roomName = (i: number) => `pb-${String(i).padStart(12, "x").replaceAll("0", "y").replaceAll("1", "z")}`;

async function lobby() {
  const { SquadLobby } = await import("./squad-lobby");
  const db = new DatabaseSync(":memory:");
  const exec = (query: string, ...values: (string | number | null)[]) => {
    const rows = db.prepare(query).all(...values);
    return { toArray: () => rows.map((row) => ({ ...row })) };
  };
  return new SquadLobby({ storage: { sql: { exec }, setAlarm: async () => {} } } as never, {} as never);
}

it("holds as many battles as may run, keeps the list short and fills the fullest with a free seat", async () => {
  const front = await lobby(),
    now = Date.now();
  for (let i = 0; i < defaultMaxRooms; i++) {
    const room = roomName(i);
    expect(room).toMatch(battleRoomPattern);
    expect(front.claimRun(room, `runner ${i}`, now)).toBe("ok");
    // Every battle is full but two.
    front.reportBattle(room, { room, map: "verdun", players: i === 700 ? 20 : i === 800 ? 31 : 32, seats: 32, phase: "playing" });
  }
  const list = front.list();
  expect(list.battles).toHaveLength(squadListSize);
  expect(list.battles!.slice(0, 2).map((b) => b.room)).toEqual([roomName(800), roomName(700)]);
  // One more player fills the last seat of 800, and the next goes to 700.
  expect((await front.match(now)).room).toBe(roomName(800));
  expect((await front.match(now)).room).toBe(roomName(700));
  // The front is full for a new battle until one ends; a rematch still starts.
  expect(front.claimRun("sq-abcdefghjkmn", "somebody", now)).toBe("full");
  expect(front.claimRun(roomName(5), "runner 5", now)).toBe("ok");
  front.endRun(roomName(5));
  expect(front.claimRun("sq-abcdefghjkmn", "somebody", now)).toBe("ok");
});
