import { expect, it } from "vitest";
import { groundHeight } from "../map";
import { artilleryExplosionProfile, grenadeExplosionProfile } from "../destruction";
import { fortVauxMap } from "../fort-vaux-map";
// The classic, narrower Ypres layout these coordinates were written for.
import { classicTrenchMap as trenchMap } from "../classic-trench-map";
import { Game } from "../simulation";
import { WorldCollision } from "../collision-world";
import type { Event } from "../sim-types";
import { idle } from "../command";
import { reloadMotion, throwBody } from "../soldier-presentation";
import { weaponAim } from "../recoil";
import { applyCoopDestruction, applyCoopSnapshot } from "./client";
import {
  coopIdleKickMs,
  coopIdleWarnMs,
  squadSeats,
  rallyCooldownTicks,
  rallyVisibleTicks,
  readChange,
  readClientMessage,
  saluteCooldownTicks,
  seatSide,
  coopSetup,
  wireChange,
  wireEvents,
} from "./protocol";
import { CoopRoom } from "./room";
import { equipLoadout, kitFor } from "../loadouts";
import { beckonDurationTicks, coopGesture, saluteDurationTicks } from "./salute";

function testRoom() {
  const room = new CoopRoom(["rifleman", "marksman"]);
  room.game.commandOverride = () => idle();
  return room;
}

it("acknowledges independent seat inputs and clears stale movement without ejecting a player", () => {
  const room = testRoom();
  const [first, second] = room.game.players;
  const firstStart = first.x,
    secondStart = second.x;
  room.input(0, { type: "input", sequence: 1, command: { ...idle(), x: -1 } }, 0);
  room.input(1, { type: "input", sequence: 3, command: { ...idle(), x: 1, yaw: 1, fire: true } }, 0);
  room.input(1, { type: "input", sequence: 2, command: idle() }, 0);
  room.step(33);
  expect(first.x).toBeLessThan(firstStart);
  expect(second.x).toBeGreaterThan(secondStart);
  expect(second.loadout).toBe("marksman");
  expect([room.ack(0), room.ack(1)]).toEqual([1, 3]);
  expect(room.takeEvents().some((e) => e.type === "fire" && e.actor === 1)).toBe(true);
  room.step(533);
  expect(second.command).toMatchObject({ x: 0, fire: false, yaw: 1 });
  room.input(1, { type: "input", sequence: 4, command: { ...idle(), x: -1 } }, 540);
  room.step(566);
  expect(room.ack(1)).toBe(4);
  expect(second.command.x).toBe(-1);
});

it("seats third and fourth players in bots' places mid-round and hands an empty seat back to its bot", () => {
  const room = new CoopRoom(["rifleman", "marksman"]);
  // Bots walk a marked pace, so a soldier's controller can be told apart.
  room.game.commandOverride = () => ({ ...idle(), z: 0.25 });
  expect(squadSeats).toHaveLength(4);
  expect(room.snapshot().humans).toEqual([0, 1]);
  room.step(33);
  const third = room.game.players[2];
  expect(third.command.z).toBe(0.25);

  room.join(2, "marksman");
  expect(room.snapshot().humans).toEqual([0, 1, 2]);
  expect(third.loadout).toBe("marksman");
  expect(room.ack(2)).toBe(0);
  room.input(2, { type: "input", sequence: 1, command: { ...idle(), x: 1 } }, 40);
  room.step(66);
  expect(third.command).toMatchObject({ x: 1, z: 0 });
  expect(room.ack(2)).toBe(1);

  room.join(3, "rifleman");
  room.leave(1);
  expect(room.snapshot().humans).toEqual([0, 2, 3]);
  room.step(99);
  expect(room.game.players[1].command.z).toBe(0.25);
  // A newcomer in the emptied seat counts inputs from one again.
  room.input(1, { type: "input", sequence: 900, command: idle() }, 100);
  room.join(1, "rifleman");
  room.input(1, { type: "input", sequence: 1, command: { ...idle(), x: -1 } }, 120);
  room.step(133);
  expect(room.ack(1)).toBe(1);
  expect(room.game.players[1].command.x).toBe(-1);
  expect(room.game.players.slice(0, 4).every((p) => p.team === "blue")).toBe(true);
});

it("makes a rifleman of a newcomer who asks to be a third spy, whatever the bot before him was", () => {
  const room = new CoopRoom(["spy", "spy"]),
    third = room.game.players[2];
  equipLoadout(third, "medic", kitFor(room.game.map));
  room.join(2, "spy");
  expect(room.game.players.slice(0, 3).map((p) => p.loadout)).toEqual(["spy", "spy", "rifleman"]);
});

// A bot that fell while its player reloaded the page came back as a rifleman,
// and the player had that kit until he fell too (2026-12-28).
it("gives a player back his kit when the bot in his place took another", () => {
  const room = new CoopRoom(["rifleman", "marksman"]),
    p = room.game.players[1];
  room.step(33);
  room.leave(1);
  // Nothing changed: he carries on with the rounds the bot left.
  p.ammo = 2;
  room.takeBack(1, "marksman");
  expect(p).toMatchObject({ loadout: "marksman", ammo: 2 });
  room.leave(1);
  equipLoadout(p, "rifleman", kitFor(room.game.map));
  room.takeBack(1, "marksman");
  expect(p.loadout).toBe("marksman");
  // Down with a wound he can't change: the kit waits for his next life.
  room.leave(1);
  equipLoadout(p, "rifleman", kitFor(room.game.map));
  p.downed = { since: room.game.tick, bleedUntil: room.game.tick + 750, wound: {} as never, team: null, giveUp: 0 };
  room.takeBack(1, "marksman");
  expect(p).toMatchObject({ loadout: "rifleman", pendingLoadout: "marksman" });
});

it("tells an idle player from one who moves, looks, presses or calls", () => {
  const room = testRoom();
  room.markActive(0, 0);
  room.markActive(1, 0);
  let sequence = 0;
  const send = (seat: 0 | 1, now: number, command = {}, extra = {}) =>
    room.input(seat, { type: "input", sequence: ++sequence, command: { ...idle(), ...command }, ...extra }, now);
  // Crouched in first person and aiming, the same view every time: still idle.
  for (let now = 1000; now <= 50_000; now += 1000) send(0, now, { crouch: true, firstPerson: true, aim: true });
  expect(room.idleMs(0, 50_000)).toBe(50_000);
  send(0, 51_000, { yaw: 0.3 });
  expect(room.idleMs(0, 52_000)).toBe(1000);
  send(0, 60_000, { yaw: 0.3, fire: true });
  send(0, 61_000, { yaw: 0.3, x: 1 });
  expect(room.idleMs(0, 61_000)).toBe(0);
  send(1, 30_000, {}, { salute: true });
  expect(room.idleMs(1, 40_000)).toBe(10_000);
  // No inputs at all (a paused or hidden tab) counts as idle too.
  expect(room.idleMs(0, 151_000)).toBe(90_000);
  expect(coopIdleKickMs).toBeGreaterThan(coopIdleWarnMs);
});

it("doesn't call a mission's player idle while he can only watch", () => {
  const room = testRoom();
  room.markActive(0, 0);
  let sequence = 0;
  const watch = (now: number) => room.input(0, { type: "input", sequence: ++sequence, command: idle() }, now);
  const p = room.game.players[0];
  p.hp = 0;
  // In a battle he is back within seconds, so lying there doesn't start his clock afresh.
  watch(30_000);
  expect(room.idleMs(0, 30_000)).toBe(30_000);
  room.game.mission = {} as NonNullable<typeof room.game.mission>;
  watch(80_000);
  expect(room.idleMs(0, 80_000)).toBe(0);
  p.hp = 100;
  p.aloft = true;
  watch(160_000);
  expect(room.idleMs(0, 160_000)).toBe(0);
  // On his own two feet, or with a page that sends nothing, he is idle as ever.
  p.aloft = undefined;
  watch(170_000);
  expect(room.idleMs(0, 260_000)).toBe(100_000);
});

it("doesn't call a player idle who can't come back, as his side has no men left", () => {
  const room = testRoom(),
    { game } = room,
    p = game.players[0];
  room.markActive(0, 0);
  let sequence = 0;
  const watch = (now: number) => room.input(0, { type: "input", sequence: ++sequence, command: idle() }, now);
  Object.assign(game.reinforcements, { enabled: true, finalAt: 0, unlimited: undefined });
  game.reinforcements.remaining[p.team] = 1;
  p.hp = 0;
  watch(30_000);
  expect(room.idleMs(0, 30_000)).toBe(30_000);
  game.reinforcements.remaining[p.team] = 0;
  watch(80_000);
  expect(room.idleMs(0, 80_000)).toBe(0);
  // Still standing, he plays on like anyone else.
  p.hp = 100;
  watch(170_000);
  expect(room.idleMs(0, 170_000)).toBe(90_000);
});

it("replicates destructible cover and its collision from the round's history", () => {
  const room = testRoom();
  const client = new Game(new WorldCollision(fortVauxMap), true, 14400, 12345, undefined, { map: fortVauxMap, humanPlayerIds: squadSeats });
  client.localPlayerId = 1;
  const coverId = "fort-cistern-barricade";
  const box = room.game.map.boxes.find((b) => b.id === coverId)!;
  const from = { x: box.x, y: 0.5, z: box.z - 0.6 };
  const to = { x: box.x, y: 0.5, z: box.z + 0.6 };
  expect(client.collision.ray(from, to)).toBeLessThan(1);
  // Blasts set off outside a tick: the room keeps the changes a tick emits.
  for (let i = 0; i < 3; i++) room.game.explode({ ...from, y: 1 }, 0, "blue", grenadeExplosionProfile);
  for (const e of room.game.events) if (e.type === "destruction") room.remember(e.change);
  const { state, local, history } = JSON.parse(
    JSON.stringify({ state: room.snapshot(), local: room.localSnapshot(1), history: room.history().map(readChange) }),
  );
  applyCoopSnapshot(client, state, local);
  expect(applyCoopDestruction(client, history.slice(1))).toBe(false);
  expect(applyCoopDestruction(client, history)).toBe(true);
  expect(client.localPlayer.id).toBe(1);
  expect(client.map.destruction!.revision).toBe(state.world);
  expect(client.map.destruction!.objects[coverId].stage).toBe(2);
  expect(client.map.boxes.map((b) => [b.id, b.h])).toEqual(room.game.map.boxes.map((b) => [b.id, b.h]));
  expect(client.collision.ray(from, to)).toBe(1);
});

it("sends only the owning seat's detail and restores remote poses after skipped snapshots", () => {
  const room = testRoom();
  const [host, guest, bot] = room.game.players;
  expect(host.inventory?.primary.id).not.toBe(guest.inventory?.primary.id);
  const client = new Game(new WorldCollision(fortVauxMap), true, 14400, 12345, undefined, { map: fortVauxMap, humanPlayerIds: squadSeats });
  client.localPlayerId = 1;
  room.game.tick = 20;
  Object.assign(host, { reloadAt: 38, recoilPitch: 0.01, recoilYaw: 0.006, kills: 2 });
  Object.assign(bot, { throwUntil: 30, command: { ...idle(), sprint: true } });
  Object.assign(guest, { vx: 0.64624137, staggerUntil: 28, command: { ...idle(), x: 0.6, firstPerson: true } });
  const apply = () => {
    const { state, local } = JSON.parse(JSON.stringify({ state: room.snapshot(), local: room.localSnapshot(1) }));
    applyCoopSnapshot(client, state, local);
    return { state, local };
  };
  const { state, local } = apply();
  expect(state.players.every((p: object) => !("inventory" in p) && !("awareness" in p) && !("villagePlan" in p))).toBe(true);
  expect(local.inventory).toEqual(guest.inventory);
  expect(client.localPlayer).toMatchObject({
    vx: guest.vx,
    staggerUntil: guest.staggerUntil,
    command: JSON.parse(JSON.stringify(guest.command)),
  });
  expect(client.players[0].kills).toBe(2);
  expect(reloadMotion(client.players[0], 20)).toEqual(reloadMotion(host, 20));
  expect(weaponAim(client.players[0])).toEqual(weaponAim(host));
  expect(throwBody(client.players[2], 20)).toEqual(throwBody(bot, 20));
  expect(client.players[2].command.sprint).toBe(true);

  room.game.tick = 40;
  Object.assign(host, { reloadAt: 0, recoilPitch: 0, recoilYaw: 0 });
  Object.assign(bot, { throwUntil: 0, command: idle() });
  apply();
  expect(reloadMotion(client.players[0], 40)).toBeNull();
  expect(throwBody(client.players[2], 40)).toBeNull();
  expect(client.players[2].command.sprint).toBe(false);
});

it("keeps sampled Fort Vaux packets under a 21 KB average per seat", () => {
  const room = new CoopRoom(["rifleman", "marksman"]);
  const encoder = new TextEncoder();
  const bytes = squadSeats.map(() => 0);
  let samples = 0;
  for (let tick = 1; tick <= 900; tick++) {
    room.step((tick * 1000) / 30);
    const state = room.snapshot(),
      events = room.takeEvents();
    for (const seat of squadSeats) {
      bytes[seat] += encoder.encode(
        JSON.stringify({
          type: "state",
          round: 1,
          state,
          local: room.localSnapshot(seat),
          events,
          connected: squadSeats.map(() => true),
          ack: room.ack(seat),
        }),
      ).length;
    }
    samples++;
  }
  // Whole snapshots of 24 soldiers; the wire sends only what changed (delta snapshots).
  for (const seat of squadSeats) expect(bytes[seat] / samples).toBeLessThan(21_000);
});

it("clears a disconnected seat's queued inputs and preserves its acknowledgement on return", () => {
  const room = testRoom();
  const guest = room.game.players[1];
  const move = { ...idle(), x: 1, fire: true };
  room.input(1, { type: "input", sequence: 1, command: move }, 0);
  room.input(1, { type: "input", sequence: 2, command: move }, 0);
  room.step(33);
  room.clearInput(1);
  room.step(66);
  expect(guest.command).toMatchObject({ x: 0, fire: false });
  expect(room.ack(1)).toBe(2);
  room.input(1, { type: "input", sequence: 3, command: move }, 99);
  room.step(99);
  expect(guest.command.x).toBe(1);
  expect(room.ack(1)).toBe(3);
});

it("lets either seat answer a salute and enforces cooldown per seat", () => {
  const room = testRoom();
  const signal = (seat: 0 | 1, sequence: number) => {
    room.input(seat, { type: "input", sequence, command: idle(), salute: true }, 0);
    room.step(0);
  };
  signal(0, 1);
  signal(1, 1);
  signal(0, 2);
  expect(room.snapshot().salutes).toEqual([0, 1, -saluteCooldownTicks, -saluteCooldownTicks]);
  expect(room.takeEvents().some((event) => event.type === "whistle")).toBe(false);
  while (room.game.tick < saluteCooldownTicks) room.step(0);
  signal(0, 3);
  expect(room.snapshot().salutes).toEqual([saluteCooldownTicks, 1, -saluteCooldownTicks, -saluteCooldownTicks]);
});

it("pins On me to each caller, expires the marker, and preserves movement and fire", () => {
  const room = testRoom();
  const [host, guest] = room.game.players;
  const position = ({ x, y, z }: typeof host) => ({ x, y, z });
  const start = position(host);
  const signal = (seat: 0 | 1, sequence: number, command = idle()) => {
    room.input(seat, { type: "input", sequence, command, rally: true }, 0);
    room.step(0);
  };
  signal(0, 1, { ...idle(), x: -1, fire: true });
  expect(host.x).toBeLessThan(start.x);
  expect(room.takeEvents()).toContainEqual(expect.objectContaining({ type: "fire", actor: 0 }));
  const guestStart = position(guest);
  signal(1, 1);
  signal(0, 2);
  expect(room.snapshot().rallies).toEqual([{ tick: 0, at: start }, { tick: 1, at: guestStart, beckon: true }, null, null]);

  while (room.game.tick < rallyCooldownTicks) room.step(600);
  const newStart = position(host);
  signal(0, 3);
  expect(room.snapshot().rallies[0]).toEqual({ tick: rallyCooldownTicks, at: newStart, beckon: true });
  while (room.game.tick < rallyCooldownTicks + rallyVisibleTicks) room.step(600);
  expect(room.snapshot().rallies).toEqual([null, null, null, null]);

  signal(0, 4, { ...idle(), redeploy: true });
  expect(room.snapshot().rallies[0]).toBeNull();
  guest.hp = 0;
  signal(1, 2);
  expect(room.snapshot().rallies[1]).toBeNull();
});

it("sweeps an idle caller's hand in and cancels the gesture when they aim", () => {
  const room = testRoom(),
    [host] = room.game.players;
  room.input(0, { type: "input", sequence: 1, command: idle(), rally: true }, 0);
  room.step(0);
  const point = room.snapshot().rallies[0]!;
  expect(point.beckon).toBe(true);
  const reaching = coopGesture(host, 5, undefined, point);
  expect(reaching).toMatchObject({ kind: "beckon", lift: 1 });
  expect(reaching?.kind === "beckon" && reaching.sweep).toBeLessThan(0.1);
  expect(coopGesture(host, 13, undefined, point)).toMatchObject({ kind: "beckon", sweep: 1 });
  expect(coopGesture(host, beckonDurationTicks, undefined, point)).toBeUndefined();

  room.input(0, { type: "input", sequence: 2, command: { ...idle(), aim: true } }, 0);
  room.step(0);
  expect(host.command.aim).toBe(true);
  expect(room.snapshot().rallies[0]).toEqual({ tick: point.tick, at: point.at });
  room.input(0, { type: "input", sequence: 3, command: idle() }, 0);
  room.step(0);
  expect(coopGesture(host, room.game.tick, undefined, room.snapshot().rallies[0])).toBeUndefined();
});

it("lowers the saluting player's weapon while movement and the teammate's fire continue", () => {
  const room = testRoom();
  const [host, guest] = room.game.players;
  const startX = host.x,
    hostAmmo = host.ammo,
    guestAmmo = guest.ammo;
  const fire = { ...idle(), x: -1, aim: true, fire: true };
  room.input(1, { type: "input", sequence: 1, command: { ...idle(), fire: true } }, 0);
  for (let tick = 0; tick < saluteDurationTicks; tick++) {
    room.input(0, { type: "input", sequence: tick + 1, command: fire, salute: tick === 0 ? true : undefined }, tick * 33);
    room.step(tick * 33);
    expect(host.command).toMatchObject({ fire: false, aim: false });
  }
  expect(host.x).toBeLessThan(startX);
  expect(host.ammo).toBe(hostAmmo);
  expect(guest.ammo).toBe(guestAmmo - 1);

  room.step(saluteDurationTicks * 33);
  expect(host.ammo).toBe(hostAmmo);
  room.input(0, { type: "input", sequence: saluteDurationTicks + 1, command: fire }, (saluteDurationTicks + 1) * 33);
  room.step((saluteDurationTicks + 1) * 33);
  expect(host.ammo).toBe(hostAmmo - 1);
});

it.each([
  ["a reload", { reloadAt: 30 }],
  ["a bolt cycle", { lastShotAt: -1 }],
] as const)("keeps the weapon action when a player tries to salute during %s", (_, action) => {
  const room = testRoom();
  Object.assign(room.game.players[0], action);
  room.input(0, { type: "input", sequence: 1, command: idle(), salute: true }, 0);
  room.step(0);
  expect(room.snapshot().salutes[0]).toBeLessThan(0);
});

it("rejects malformed moves and keeps actor IDs and bot actions out of the wire input", () => {
  const command = { ...idle(), x: 1, throwSpeed: 100, mortarRange: 80 };
  const valid = { type: "input", round: 1, sequence: 2, seat: 1, command };
  expect(readClientMessage(JSON.stringify(valid))).toEqual({
    type: "input",
    round: 1,
    sequence: 2,
    command: { ...idle(), x: 1 },
  });
  expect(readClientMessage(JSON.stringify({ ...valid, rally: true, at: { x: 9, y: 9, z: 9 } }))).toEqual({
    type: "input",
    round: 1,
    sequence: 2,
    command: { ...idle(), x: 1 },
    rally: true,
  });
  expect(readClientMessage(JSON.stringify({ ...valid, command: { ...command, x: 100 } }))).toBeUndefined();
  expect(readClientMessage(JSON.stringify({ ...valid, command: { ...command, fire: 1 } }))).toBeUndefined();
  expect(readClientMessage(JSON.stringify({ ...valid, sequence: 0.1 }))).toBeUndefined();
  expect(readClientMessage(JSON.stringify({ ...valid, round: undefined }))).toBeUndefined();
});

it("passes the tactical map's calls, the gas mask, tank driving and a kit change, and rejects bad ones", () => {
  const command = {
    ...idle(),
    artillery: { x: 12.5, z: -4, area: true, shell: "smoke" },
    flare: { x: 1, z: 2 },
    gasStrike: { x: -3, z: 9 },
    gasMask: true,
    order: true,
    kick: true,
    veterans: [{ name: "T. Wilson", stripes: 2, battles: 3 }],
    nameSeed: 77,
    valour: true,
    drive: { throttle: 1, turn: -0.5 },
    loadout: "antiTank",
  };
  const valid = { type: "input", round: 1, sequence: 2, command };
  expect(readClientMessage(JSON.stringify(valid))).toEqual({ type: "input", round: 1, sequence: 2, command: { ...idle(), ...command } });
  for (const bad of [
    { artillery: { x: "1", z: 0 } },
    { artillery: { x: 1, z: 0, shell: "mustard" } },
    { flare: { x: 1e6, z: 0 } },
    { gasMask: 1 },
    { order: 1 },
    { kick: 1 },
    { nameSeed: "Bad word" },
    { nameSeed: -1 },
    { veterans: [{ name: "Not on any roll", stripes: 2, battles: 3 }] },
    { valour: { kind: "strafe", x: 4 } },
    { valour: "iron" },
    { drive: { throttle: 3, turn: 0 } },
    { drive: null },
  ])
    expect(readClientMessage(JSON.stringify({ ...valid, command: { ...command, ...bad } }))).toBeUndefined();
  expect(readClientMessage(JSON.stringify({ ...valid, command: { ...command, loadout: "general" } }))?.type).toBe("input");
});

it("puts both seats on the side the room's first player picked, on the server and both screens", () => {
  expect(
    (
      readClientMessage(
        JSON.stringify({ type: "join", version: 1, mapRevision: "x", kit: "rifleman", setup: { map: "trenches", side: "red" } }),
      ) as { setup: unknown }
    ).setup,
  ).toMatchObject({ map: "trenches", side: "red" });
  expect(
    (
      readClientMessage(
        JSON.stringify({ type: "join", version: 1, mapRevision: "x", kit: "rifleman", setup: { map: "trenches", side: "green" } }),
      ) as { setup: unknown }
    ).setup,
  ).toMatchObject({ side: "blue" });
  const room = new CoopRoom(["rifleman", "marksman"], 480, {
    map: "fort-vaux",
    tanks: false,
    rain: false,
    side: "red",
    difficulty: "regular",
    mode: "map",
  });
  const [host, guest] = room.game.players;
  expect([host.team, guest.team]).toEqual(["red", "red"]);
  expect([host.faction, guest.faction]).toEqual(["german", "german"]);
  const { state } = JSON.parse(JSON.stringify({ state: room.snapshot() }));
  const client = new Game(new WorldCollision(fortVauxMap), true, 14400, 12345, undefined, {
    map: fortVauxMap,
    humanPlayerIds: squadSeats,
    teamSize: state.teamSize,
    humanTeam: state.setup.side,
  });
  client.localPlayerId = 1;
  applyCoopSnapshot(client, state, JSON.parse(JSON.stringify(room.localSnapshot(1))));
  expect(client.localPlayer.team).toBe("red");
  expect(client.players.map((p) => p.team)).toEqual(room.game.players.map((p) => p.team));
});

it("accepts a kit or a ready cancellation for a specific finished round", () => {
  const ready = { type: "rematch", round: 2, kit: "marksman" };
  const cancel = { ...ready, kit: null };
  expect(readClientMessage(JSON.stringify(ready))).toEqual(ready);
  expect(readClientMessage(JSON.stringify(cancel))).toEqual(cancel);
  expect(readClientMessage(JSON.stringify({ ...ready, kit: "unknown" }))).toBeUndefined();
  expect(readClientMessage(JSON.stringify({ ...ready, round: 0 }))).toBeUndefined();
});

it("drains an input backlog left by a lag spike without losing presses", () => {
  const room = testRoom();
  const host = room.game.players[0];
  let now = 0,
    sequence = 0;
  const send = (command = idle()) => room.input(0, { type: "input", sequence: ++sequence, command }, now);
  // A 200 ms stall, then six inputs land together; one of them is a click.
  for (let i = 0; i < 6; i++) send(i === 1 ? { ...idle(), fire: true } : { ...idle(), x: 1 });
  const backlog: number[] = [];
  let fired = false;
  for (let tick = 0; tick < 12; tick++) {
    now += 33;
    send({ ...idle(), x: 1 });
    room.step(now);
    fired ||= room.takeEvents().some((e) => e.type === "fire" && e.actor === 0);
    backlog.push(room.backlog(0));
  }
  expect(fired).toBe(true);
  // Back to the steady depth instead of carrying the spike as added delay.
  expect(backlog.at(-1)).toBeLessThanOrEqual(2);
  expect(room.ack(0)).toBeGreaterThanOrEqual(sequence - 2);
  expect(host.command.x).toBe(1);
});

it("folds away a standing backlog of inputs but leaves a jitter cushion alone", () => {
  const steady = (bunchEvery: number) => {
    const room = testRoom();
    let now = 0,
      sequence = 0;
    const send = () => room.input(0, { type: "input", sequence: ++sequence, command: { ...idle(), x: 1 } }, now);
    // One input already waiting, then one a tick: a tick of delay on every
    // input that never drains by itself.
    send();
    const backlog: number[] = [];
    for (let tick = 0; tick < 60; tick++) {
      now += 33;
      // A jittery page: now and then an input is late and lands with the next.
      if (bunchEvery && tick % bunchEvery === 0) {
        /* held back */
      } else {
        send();
        if (bunchEvery && tick % bunchEvery === 1) send();
      }
      room.step(now);
      backlog.push(room.backlog(0));
    }
    return backlog;
  };
  // Standing: drained within a second, so each input is taken the tick it lands.
  expect(
    steady(0)
      .slice(-15)
      .every((depth) => depth === 0),
  ).toBe(true);
  // A late input now and then empties the queue on its own; the cushion stays.
  expect(Math.max(...steady(7).slice(-30))).toBeGreaterThanOrEqual(1);
});

it("folds rather than drops inputs past the queue limit", () => {
  const room = testRoom();
  for (let sequence = 1; sequence <= 12; sequence++)
    room.input(0, { type: "input", sequence, command: { ...idle(), grenade: sequence === 1 } }, 0);
  expect(room.backlog(0)).toBe(8);
  room.step(33);
  expect(room.game.players[0].command.grenade).toBe(true);
});

it("keeps a big co-op battle's server ticks short: bounded route rebuilds", async () => {
  const { loadCoopMap } = await import("./maps");
  const { coopSetup, coopMaxTeamSize } = await import("./protocol");
  const { coopNavigationChecks, coopNavigationSteps } = await import("./room");
  const spring = new CoopRoom(
    ["rifleman", "rifleman"],
    480,
    coopSetup("spring-offensive", true, false),
    await loadCoopMap("spring-offensive"),
  );
  expect(spring.game.teamSize).toBe(coopMaxTeamSize);
  expect([spring.game.navigationChecks, spring.game.navigationSteps]).toEqual([coopNavigationChecks, coopNavigationSteps]);
});

it("sends a crater's dug ground as compact runs that replay to the same cuts", () => {
  const setup = coopSetup("trenches", false, false);
  const room = new CoopRoom(["rifleman", "rifleman"], 480, setup, trenchMap);
  const client = new Game(new WorldCollision(trenchMap), true, 14400, 12345, undefined, { map: trenchMap, humanPlayerIds: squadSeats });
  // Shells on the open ground of the spawn line, behind the reserve trench the soldiers deploy into.
  for (const p of room.game.players.slice(2, 12)) {
    const x = trenchMap.spawn[p.team].x;
    room.game.explode({ x, y: groundHeight(x, p.z, trenchMap), z: p.z }, 0, "blue", artilleryExplosionProfile);
  }
  const changes = room.game.events.flatMap((e) => (e.type === "destruction" ? [e.change] : []));
  const dug = changes.find((c) => c.terrain.length > 4)!;
  expect(dug).toBeDefined();
  const wire = JSON.stringify(wireEvents(room.game.events));
  expect(wire.length).toBeLessThan(JSON.stringify(room.game.events).length / 3);
  const back = (JSON.parse(wire) as Event[]).flatMap((e) => (e.type === "destruction" ? [readChange(e.change)] : []));
  const read = back.find((c) => c.revision === dug.revision)!;
  expect(read.terrain.map((t) => t.key)).toEqual(dug.terrain.map((t) => t.key));
  for (const [i, t] of read.terrain.entries()) expect(t.depth).toBeCloseTo(dug.terrain[i].depth, 6);
  expect(applyCoopDestruction(client, back)).toBe(true);
  for (const { key, depth } of dug.terrain) expect(client.map.destruction!.cuts[key]).toBeCloseTo(depth, 6);
  // A change without dug ground, or with keys that aren't whole cells, travels as it was.
  const plain = { ...dug, terrain: [] };
  expect(wireChange(plain)).toBe(plain);
  const odd = { ...dug, terrain: [{ key: "1.5,2", depth: 1 }] };
  expect(wireChange(odd)).toBe(odd);
});

it("holds a round for the match intro and tells every player when it ends", () => {
  const room = new CoopRoom(["rifleman", "marksman"], 480, undefined, undefined, 60);
  const [first] = room.game.players,
    start = first.x;
  room.input(0, { type: "input", sequence: 1, command: { ...idle(), x: -1, yaw: 0.5 } }, 0);
  room.step(33);
  expect(first.x).toBe(start);
  expect(first.yaw).toBeCloseTo(0.5);
  expect(room.snapshot().standTo).toBe(60);
  // A client copies the hold from the snapshot and keeps its controls idle until it passes.
  const client = new Game(new WorldCollision(fortVauxMap), true, 480 * 30, 12345, undefined, { map: fortVauxMap, humanPlayerIds: [0, 1] });
  applyCoopSnapshot(client, room.snapshot(), { seat: 0, sequence: 1 } as never);
  expect(client.standingTo).toBe(true);
  let t = 66;
  for (let sequence = 2; room.game.standingTo; t += 33) {
    room.input(0, { type: "input", sequence: sequence++, command: { ...idle(), x: -1 } }, t);
    room.step(t);
  }
  expect(first.x).toBe(start);
  room.input(0, { type: "input", sequence: 999, command: { ...idle(), x: -1 } }, t);
  room.step(t);
  expect(first.x).toBeLessThan(start);
});

it("fights its bots at the difficulty the room was set up with", () => {
  const veteran = new CoopRoom(["rifleman", null], 30, coopSetup("fort-vaux", false, false, "blue", "veteran"));
  expect(veteran.game.botSettings.difficulty).toBe("veteran");
  expect(new CoopRoom(["rifleman", null], 30).game.botSettings.difficulty).toBe("regular");
});

it("rides a Sawmill motorcycle in co-op: board, drive, and both screens see the bike and its rider", async () => {
  const { loadCoopMap } = await import("./maps");
  const { seatAt } = await import("../sidecar");
  const map = await loadCoopMap("sawmill");
  const room = new CoopRoom(["rifleman", "rifleman"], 480, coopSetup("sawmill", false, false), map);
  // The valley plays capture the flag in co-op too.
  expect(room.game.ctf?.flags.length).toBeGreaterThan(0);
  room.game.commandOverride = () => idle();
  let now = 0,
    sequence = 0;
  const send = (command: ReturnType<typeof idle>) => {
    room.input(0, { type: "input", sequence: ++sequence, command }, now);
    now += 33;
    room.step(now);
  };
  for (let i = 0; i < 10 && !room.game.sidecars.list.length; i++) send(idle());
  const bike = room.game.sidecars.list.find((b) => b.team === room.game.players[0].team)!;
  expect(bike).toBeDefined();
  const rider = room.game.players[0],
    seat = seatAt(bike, "driver");
  Object.assign(rider, { x: seat.x + 0.6, z: seat.z, y: seat.y });
  send({ ...idle(), interact: true });
  send(idle());
  expect(rider.sidecar).toBe(bike.id);
  expect(bike.seats.driver).toBe(rider.id);
  const start = { x: bike.x, z: bike.z };
  for (let i = 0; i < 45; i++) send({ ...idle(), drive: { throttle: 1, turn: 0 } });
  expect(Math.hypot(bike.x - start.x, bike.z - start.z)).toBeGreaterThan(3);
  const { state } = JSON.parse(JSON.stringify({ state: room.snapshot() }));
  const client = new Game(new WorldCollision(map), true, 14400, 12345, undefined, {
    map,
    humanPlayerIds: squadSeats,
    teamSize: state.teamSize,
    humanTeam: state.setup.side,
  });
  client.localPlayerId = 0;
  applyCoopSnapshot(client, state, JSON.parse(JSON.stringify(room.localSnapshot(0))));
  const seen = client.sidecars.list.find((b) => b.id === bike.id)!;
  expect(seen.seats.driver).toBe(rider.id);
  expect(seen.x).toBeCloseTo(bike.x, 5);
  expect(client.localPlayer.sidecar).toBe(bike.id);
  expect(client.ctf?.flags.length).toBe(room.game.ctf?.flags.length);
});

it("gives two players on Sawmill Valley a bot in the seat they leave free", async () => {
  const { loadCoopMap } = await import("./maps");
  const { board } = await import("../sidecar");
  const map = await loadCoopMap("sawmill");
  const room = new CoopRoom(["rifleman", "rifleman"], 480, coopSetup("sawmill", false, false), map),
    g = room.game;
  let now = 0,
    sequence = 0;
  const steps = (n: number, until = () => false) => {
    for (let i = 0; i < n && !until(); i++) {
      for (const seat of [0, 1])
        room.input(seat, { type: "input", sequence: sequence + 1, command: { ...idle(), yaw: g.players[squadSeats[seat]].yaw } }, now);
      sequence++;
      room.step((now += 33));
    }
  };
  steps(10, () => g.sidecars.list.length > 0);
  const bike = g.sidecars.list.find((b) => b.team === g.players[0].team && !b.solo)!;
  const [a, b] = [0, 1].map((s) => g.players[squadSeats[s]]);
  board(g, bike, a, "driver");
  board(g, bike, b, "gunner");
  // A comrade by the car, wherever the start put them.
  const mate = g.players.find((q) => q.team === a.team && !g.humanPlayerIds.includes(q.id))!;
  const at = { x: bike.x - 1, z: bike.z - 3.5 };
  Object.assign(mate, { ...at, y: groundHeight(at.x, at.z, map) });
  steps(240, () => bike.seats.pillion !== undefined);
  expect(bike.seats.pillion).toBeDefined();
  expect(g.humanPlayerIds).not.toContain(bike.seats.pillion);
  expect([bike.seats.driver, bike.seats.gunner]).toEqual([a.id, b.id]);
});

it("splits a squad between the two sides: Players 2 and 4 fight the leader, every side still full", () => {
  const setup = coopSetup("fort-vaux", false, false, "blue", "regular", "map", true);
  expect(setup.versus).toBe(true);
  expect(
    readClientMessage(
      JSON.stringify({
        type: "join",
        version: 1,
        mapRevision: "x",
        kit: "rifleman",
        setup: { map: "trenches", side: "blue", versus: true },
      }),
    ),
  ).toMatchObject({ setup: { versus: true } });
  const room = new CoopRoom(["rifleman", "rifleman", "rifleman", "rifleman"], 480, setup);
  const g = room.game;
  expect(squadSeats.map((s) => g.players[s].team)).toEqual(["blue", "red", "blue", "red"]);
  expect(squadSeats.map((s) => seatSide(setup, s))).toEqual(["blue", "red", "blue", "red"]);
  for (const team of ["blue", "red"] as const) {
    const side = g.players.filter((p) => p.team === team);
    expect(side).toHaveLength(g.teamSize);
    expect(side.map((p) => p.teamIndex)).toEqual(side.map((_, i) => i));
  }
  // A screen built from the snapshot shows Player 2 on the other side.
  const { state } = JSON.parse(JSON.stringify({ state: room.snapshot() }));
  expect(state.setup.versus).toBe(true);
  const client = new Game(new WorldCollision(fortVauxMap), true, 14400, 12345, undefined, {
    map: fortVauxMap,
    humanPlayerIds: squadSeats,
    teamSize: state.teamSize,
    humanTeam: state.setup.side,
  });
  client.localPlayerId = 1;
  applyCoopSnapshot(client, state, JSON.parse(JSON.stringify(room.localSnapshot(1))));
  expect(client.localPlayer.team).toBe("red");
  // A squad that stays together is unchanged.
  expect(coopSetup("fort-vaux", false, false)).not.toHaveProperty("versus");
});
