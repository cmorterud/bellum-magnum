import { expect, it } from "vitest";
import { idle } from "../command";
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

it("sends a dead player the soldiers round the comrade they watch, and only a comrade's", async () => {
  const setup = battleSetup("spring-offensive");
  const { map } = await loadCoopBattle(setup.map, setup.mode);
  const room = new CoopRoom(["rifleman"], 480, setup, map),
    g = room.game;
  g.commandOverride = () => idle();
  const me = g.players[0],
    [near, far] = g.players.filter((p) => p.team === me.team && p.id > 0),
    enemy = g.players.find((p) => p.team !== me.team)!;
  Object.assign(near, { x: me.x + 5, z: me.z });
  Object.assign(far, { x: me.x + 150 * (me.x > 0 ? -1 : 1), z: me.z, vx: 1 });
  Object.assign(enemy, { x: far.x, z: far.z + 300, vx: 1 });
  const view = { sent: new Map<number, number>() };
  const sends = (id: number, watch?: number, dead = true) => {
    me.hp = dead ? 0 : 100;
    room.input(0, { type: "input", sequence: ++sequence, command: idle(), ...(watch === undefined ? {} : { watch }) }, 0);
    let n = 0;
    for (let i = 0; i < 12; i++) {
      g.tick++;
      const { wire } = room.publishSnapshot();
      n += Number(room.wireFor(wire, 0, view).players.some((p) => p.id === id));
    }
    return n;
  };
  let sequence = 0;
  expect(sends(far.id)).toBeLessThan(5);
  expect(sends(far.id, far.id)).toBe(12);
  // The living see from their own eyes, and nobody watches the enemy.
  expect(sends(far.id, far.id, false)).toBeLessThan(5);
  expect(sends(enemy.id, enemy.id)).toBeLessThan(5);
});

it("reads out a round's honours once it is over, the same however often it is asked", async () => {
  const setup = battleSetup("railhead");
  const { map } = await loadCoopBattle(setup.map, setup.mode);
  const room = new CoopRoom(["rifleman", "rifleman"], 20, setup, map);
  let kills = 0;
  for (let i = 0; i < 20 * 30 + 5 && room.game.phase === "playing"; i++) {
    room.step(i * 33);
    kills += room.takeEvents().filter((e) => e.type === "death" && e.killer !== undefined).length;
    if (room.game.phase === "playing") expect(room.honours()).toBeUndefined();
  }
  expect(room.game.phase).toBe("ended");
  const honours = room.honours()!;
  expect(room.honours()).toBe(honours);
  if (kills) expect(honours.top.length).toBeGreaterThan(0);
  expect(JSON.stringify(honours).length).toBeLessThan(1500);
});
