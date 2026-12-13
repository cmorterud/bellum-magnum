import { expect, it } from "vitest";
import { CoopRoom } from "./room";
import { loadCoopMap } from "./maps";
import { allCopies, coopSetup, encodeState, ReceivedCopies, SentCopies, SentFields, wireSnapshot, type Snapshot } from "./protocol";

const roundTrip = (value: unknown) => JSON.parse(encodeState(value as Snapshot));
// What a screen gets back must be the snapshot itself, numbers as the wire rounds them.
const same = (got: Snapshot | undefined, want: Snapshot) => expect(roundTrip(got)).toEqual(roundTrip(want));

it("sends each soldier's and section's changes only, and screens rebuild the whole snapshot", async () => {
  const setup = coopSetup("spring-offensive", true, false);
  const room = new CoopRoom(["rifleman", "rifleman"], 480, setup, await loadCoopMap(setup.map));
  const sent = { cards: new SentCopies(), drops: new SentCopies(), hot: new SentFields(), rest: new SentFields() };
  const early = new ReceivedCopies(), late = new ReceivedCopies();
  let deltaBytes = 0, fullBytes = 0;
  for (let i = 0; i < 900; i++) {
    room.step(i * 33);
    room.takeEvents();
    const snapshot = room.snapshot();
    const wire = roundTrip(wireSnapshot(snapshot, sent));
    if (i === 0) {
      same(early.read(wire, roundTrip(allCopies(snapshot))), snapshot);
      continue;
    }
    deltaBytes += encodeState(wire).length;
    fullBytes += encodeState(wireSnapshot(snapshot)).length;
    same(early.read(wire), snapshot);
    // A player resuming mid-stream (rejoin, or after skipped snapshots) gets every copy with this delta.
    if (i === 600) same(late.read(wire, roundTrip(allCopies(snapshot))), snapshot);
    if (i > 600) same(late.read(wire), snapshot);
  }
  expect(deltaBytes / fullBytes).toBeLessThan(.6);
}, 120_000);

it("tells a field set to null from a field that is gone", () => {
  const fields = new SentFields();
  const first = fields.change({ id: 1, x: 1, lastHit: null, mantle: { t: .5 } } as never);
  expect(first).toEqual({ id: 1, x: 1, lastHit: null, mantle: { t: .5 } });
  const next = fields.change({ id: 1, x: 1.0001, lastHit: null } as never);
  expect(next).toEqual({ id: 1, "-": ["mantle"] });
  const copies = new ReceivedCopies();
  const pose = (players: unknown[]) => ({ tick: 1, phase: "playing", players, cards: [[1, {}]], weaponDrops: { list: [], sequence: 0, resting: [] } });
  expect(copies.read(pose([first]) as never)?.players[0]).toEqual({ id: 1, x: 1, lastHit: null, mantle: { t: .5 } });
  expect(copies.read(pose([next]) as never)?.players[0]).toEqual({ id: 1, x: 1, lastHit: null });
  // A soldier the screen never saw whole: it rejoins for every copy.
  expect(new ReceivedCopies().read(pose([next]) as never)).toBeUndefined();
});
