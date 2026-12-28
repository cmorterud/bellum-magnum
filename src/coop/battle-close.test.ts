import { expect, it } from "vitest";
import { closeRules } from "../battle-close";
import { idle } from "../command";
import { loadCoopBattle } from "./maps";
import { allCopies, battleSetup, encodeState, ReceivedCopies, type Snapshot } from "./protocol";
import { CoopRoom } from "./room";

const wired = <T>(value: T): T => JSON.parse(encodeState(value as Snapshot)) as T;

it("plays the ending in a room: every page hears of it, a late one too, and the honours wait for it", async () => {
  const setup = battleSetup("railhead");
  const { map } = await loadCoopBattle(setup.map, setup.mode);
  const room = new CoopRoom(["rifleman", "rifleman"], 10, setup, map);
  room.game.closingTicks = closeRules.ticks;
  const view = { sent: new Map<number, number>() },
    page = new ReceivedCopies();
  let ends = 0,
    moved = 0,
    told = 0,
    late: Snapshot | undefined,
    last: Snapshot | undefined;
  for (let i = 0; i < 3000 && room.game.phase !== "ended"; i++) {
    const closing = room.game.phase === "ending",
      p = room.game.players[0],
      from = { x: p.x, z: p.z };
    room.input(
      0,
      { type: "input", round: 1, sequence: i + 1, command: { ...idle(), x: i % 80 < 40 ? 1 : -1, fire: true } } as never,
      i * 33,
    );
    room.step(i * 33);
    const events = room.takeEvents();
    ends += events.filter((e) => e.type === "end").length;
    const { snapshot, wire } = room.publishSnapshot();
    if (i === 0) room.holdsAll(view);
    last = page.read(wired(room.wireFor(wire, 0, view)), i === 0 ? wired(allCopies(snapshot)) : undefined) as Snapshot;
    expect(last).toBeTruthy();
    expect(last.phase).toBe(room.game.phase);
    if (!closing) continue;
    told++;
    moved += Math.hypot(p.x - from.x, p.z - from.z);
    expect(last.close).toEqual(wired(room.game.close));
    if (room.game.phase === "ending") expect(room.honours()).toBeUndefined();
    if (told === 100) {
      const fresh = new ReceivedCopies();
      late = fresh.read(wired(room.publishSnapshot().wire), wired(allCopies(snapshot))) as Snapshot | undefined;
    }
  }
  expect(told).toBeGreaterThanOrEqual(closeRules.ticks - 1);
  expect(room.game.phase).toBe("ended");
  expect(ends).toBe(1);
  expect(room.honours()).toBeDefined();
  expect(moved).toBeGreaterThan(5);
  expect(late?.close?.at).toBe(last!.close?.at);
}, 60_000);
