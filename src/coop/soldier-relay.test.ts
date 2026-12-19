import { expect, it } from "vitest";
import { CoopRoom } from "./room";
import { loadCoopBattle } from "./maps";
import {
  allCopies,
  battleSetup,
  encodeState,
  ReceivedCopies,
  SentCopies,
  SentFields,
  SentTree,
  wireSnapshot,
  type Snapshot,
  type WireSnapshot,
} from "./protocol";
import { relayEvery, relayRules } from "./soldier-relay";
import type { SoldierSnapshot } from "./soldier-snapshot";

const roundTrip = <T>(value: T): T => JSON.parse(encodeState(value as Snapshot)) as T;

it("sends near soldiers every snapshot and far ones less often, and the page rebuilds them all", async () => {
  const setup = battleSetup("spring-offensive");
  const { map } = await loadCoopBattle(setup.map, setup.mode);
  const room = new CoopRoom(["rifleman", "rifleman"], 480, setup, map);
  const view = { sent: new Map<number, number>() };
  const page = new ReceivedCopies();
  // The same snapshots with every soldier's change since the last tick (protocol 33).
  const all = { cards: new SentCopies(), drops: new SentCopies(), hot: new SentFields(), rest: new SentTree() };
  let relayed = 0,
    everyTick = 0,
    held = 0,
    worstHeld = 0;
  for (let i = 0; i < 600; i++) {
    room.step(i * 33);
    room.takeEvents();
    const { snapshot, wire: shared } = room.publishSnapshot();
    const whole = encodeState(wireSnapshot(snapshot, all)).length;
    if (i === 0) room.holdsAll(view);
    const wire = roundTrip(room.wireFor(shared, 0, view));
    const got = page.read(wire, i === 0 ? roundTrip(allCopies(snapshot)) : undefined);
    expect(got).toBeTruthy();
    if (i === 0) continue;
    relayed += encodeState(wire).length;
    everyTick += whole;
    const want = roundTrip(snapshot).players,
      sent = new Set((wire as WireSnapshot).players.map((change) => change.id));
    const me = want[0];
    for (const truth of want) {
      const shown = got!.players[truth.id];
      if (sent.has(truth.id) || relayEvery({ x: me.x, z: me.z, yaw: me.yaw, aim: false }, truth) === 1) {
        if (relayEvery({ x: me.x, z: me.z, yaw: me.yaw, aim: false }, truth) === 1) expect(shown).toEqual(truth);
        continue;
      }
      held++;
      worstHeld = Math.max(worstHeld, Math.hypot(shown.x - truth.x, shown.z - truth.z));
    }
  }
  expect(held).toBeGreaterThan(1000);
  // Carried on along its velocity, a held soldier is never far from where he is.
  expect(worstHeld).toBeLessThan(1.5);
  expect(relayed / everyTick).toBeLessThan(0.75);
}, 120_000);

it("keeps soldiers close by, in the sights and in vehicles at the full rate", () => {
  const viewer = { x: 0, z: 0, yaw: 0, aim: false };
  const at = (x: number, z: number, more: Partial<SoldierSnapshot> = {}) => ({ x, z, ...more }) as SoldierSnapshot;
  expect(relayEvery(viewer, at(0, -relayRules.near + 1))).toBe(1);
  expect(relayEvery(viewer, at(0, -(relayRules.near + 10)))).toBe(relayRules.midEvery);
  expect(relayEvery(viewer, at(0, -(relayRules.far + 10)))).toBe(relayRules.farEvery);
  // Forward is -z at yaw 0: aiming brings a far soldier ahead in, not one beside.
  expect(relayEvery({ ...viewer, aim: true }, at(3, -(relayRules.far + 50)))).toBe(1);
  expect(relayEvery({ ...viewer, aim: true }, at(relayRules.far + 50, 0))).toBe(relayRules.farEvery);
  expect(relayEvery(viewer, at(0, -300, { sidecar: 1 }))).toBe(1);
});
