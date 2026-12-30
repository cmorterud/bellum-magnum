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

it("keeps a place for each player it sends while his page loads, and gives it up after a minute", async () => {
  const { comingMs } = await import("./squad-lobby");
  const front = await lobby(),
    now = Date.now(),
    sent = new Map<string, number>();
  const battle = (room: string, players: number) => ({ room, map: "verdun" as const, players, seats: 32, phase: "playing" as const });
  // Eighty press Play before anyone is in; the rooms report the first few as they come.
  for (let i = 0; i < 80; i++) {
    const { room } = await front.match(now);
    sent.set(room, (sent.get(room) ?? 0) + 1);
    if (i % 10 === 9) for (const [open, players] of sent) front.reportBattle(open, battle(open, Math.floor(players / 4)));
  }
  expect([...sent.values()]).toEqual([32, 32, 16]);
  // An older word that arrives late changes nothing.
  const [, second] = sent.keys();
  front.reportBattle(second, battle(second, 9), now + 9_000);
  front.reportBattle(second, battle(second, 2), now + 8_000);
  expect(front.list().battles!.find((b) => b.room === second)?.players).toBe(9);
  // All but one of the first battle's come in; that one's place is free again after a minute.
  const [first] = sent.keys();
  front.reportBattle(first, battle(first, 31));
  expect((await front.match(now)).room).not.toBe(first);
  expect((await front.match(now + comingMs)).room).toBe(first);
});

it("sends a player to a battle on his side of the ocean, and across it rather than to an empty one", async () => {
  const front = await lobby(),
    now = Date.now();
  const report = (room: string, players: number) =>
    front.reportBattle(room, { room, map: "verdun", players, seats: 32, phase: "playing" }, Date.now());
  const { room: european } = await front.match(now, [], 1, "EU");
  report(european, 20);
  // The only one with people in it.
  expect((await front.match(now, [], 1, "NA")).room).toBe(european);
  const { room: american } = await front.match(now, [european], 1, "NA");
  report(american, 1);
  // A room's reports don't lose its place.
  report(american, 2);
  report(european, 21);
  expect((await front.match(now, [], 1, "NA")).room).toBe(american);
  expect((await front.match(now, [], 1, "EU")).room).toBe(european);
  // Unknown: the fullest, as ever.
  expect((await front.match(now)).room).toBe(european);
});
