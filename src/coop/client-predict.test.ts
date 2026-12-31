import { fieldGuns } from "../field-guns";
import { fieldGunRules } from "../field-gun-stats";
import { groundHeight } from "../map";
import { afterEach, expect, it, vi } from "vitest";
import { battlefields } from "../battlefields";
import { gunAim, type Emplacement } from "../emplacements";
import { Game } from "../simulation";
import { WorldCollision } from "../collision-world";
import { idle, type Command } from "../command";
import { CoopClient, applyCoopSnapshot } from "./client";
import { equipLoadout, kitFor } from "../loadouts";
import { loadCoopMap } from "./maps";
import { allCopies, coopSeats, coopSetup, encodeState, readClientMessage, wireEvents, type Input } from "./protocol";
import { CoopRoom } from "./room";
import { type StepTicks, stepsPerSecond } from "../engine/tick";

// The page's socket, played by the test.
class FakeSocket {
  static OPEN = 1;
  static last?: FakeSocket;
  readyState = 1;
  bufferedAmount = 0;
  sent: string[] = [];
  private listeners = new Map<string, ((event: { data?: string }) => void)[]>();
  constructor() {
    FakeSocket.last = this;
  }
  addEventListener(type: string, listener: (event: { data?: string }) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  emit(type: string, data?: string) {
    for (const listener of this.listeners.get(type) ?? []) listener({ data });
  }
  send(text: string) {
    this.sent.push(text);
  }
  close() {
    this.readyState = 3;
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Rooms stepping by whole ticks (30 Hz) and by halves (60 Hz).
const rates: StepTicks[] = [1, 0.5];

/**
 * A guest sprints straight on through a 50 ms each-way connection at 120
 * frames a second, the real CoopClient between them. At 2 s the server
 * shoves the guest 0.3 m sideways, which no page could have predicted.
 * Returns where each frame drew the guest, and where the server had him.
 */
async function walk(stepTicks: StepTicks, { x = -66, z = 0, shove = true, jumpAt = -1, coat = false } = {}) {
  const stepMs = 1000 / stepsPerSecond(stepTicks);
  let clock = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  vi.stubGlobal("WebSocket", FakeSocket);
  const setup = coopSetup("spring-offensive", false, false);
  const room = new CoopRoom(["rifleman", "marksman"], 480, setup, await loadCoopMap(setup.map), 0, stepTicks);
  room.game.commandOverride = () => idle();
  const server = room.game,
    guest = server.players[1];
  for (const p of server.players)
    if (p !== guest) {
      p.x += 500;
      p.z += 500;
    }
  // On open ground with room to sprint east, clear of the village's walls.
  Object.assign(guest, { x, z });
  guest.y = groundHeight(guest.x, guest.z, server.map);
  if (coat) {
    // A spy with a dead enemy at his feet, whose coat he puts on with a walking key still down.
    equipLoadout(guest, "spy", kitFor(server.map));
    const foe = server.players.find((p) => p.team !== guest.team)!;
    Object.assign(foe, { x: guest.x + 0.8, z: guest.z, y: guest.y, protectedUntil: 0 });
    for (let i = 0; i < 2; i++) server.damage(foe, 1000, guest.id, guest.team, { kind: "bullet", weapon: "x" } as never);
  }
  const map = battlefields.find((b) => b.id === setup.map)!;
  const game = new Game(new WorldCollision(map), true, server.duration, 12345, undefined, {
    map,
    humanPlayerIds: coopSeats,
    teamSize: server.teamSize,
  });
  game.localPlayerId = 1;
  const client = new CoopClient(
    new URL("wss://example.test/coop/t"),
    "rifleman",
    {
      waiting() {},
      rematch() {},
      reconnecting() {},
      error(message) {
        throw new Error(message);
      },
      state({ state, local }) {
        applyCoopSnapshot(game, state, local);
      },
    },
    map,
    setup,
  );
  const socket = FakeSocket.last!;
  socket.emit("message", JSON.stringify({ type: "waiting", seat: 1, token: "t", ack: 0 }));
  const toServer: { at: number; input: Input }[] = [],
    toPage: { at: number; data: string }[] = [];
  let first = true;
  const publish = () => {
    const { snapshot, wire } = room.publish();
    toPage.push({
      at: clock + 50,
      data: JSON.stringify({
        type: "state",
        round: 1,
        state: JSON.parse(encodeState(room.wireFor(wire, 1))),
        events: wireEvents(room.takeEvents()),
        connected: [true, true, false, false],
        pings: [null, null, null, null],
        local: room.localSnapshot(1),
        ack: room.ack(1),
        ...(first ? { copies: JSON.parse(encodeState(allCopies(snapshot!))), history: [] } : {}),
      }),
    });
    first = false;
  };
  publish();
  const command: Command = { ...idle(), x: 1, sprint: !coat, interact: coat, yaw: 0, firstPerson: true };
  const drawn: { x: number; y: number; z: number }[] = [];
  let fell = false,
    jumped = false,
    jumpFrame = -1,
    hopped = false;
  let truth = { x: 0, z: 0 };
  let accumulator = 0,
    serverDue = 0,
    sentCount = 0;
  const frameMs = 1000 / 120,
    start = clock;
  for (let frame = 0; frame < 120 * 3.5; frame++) {
    clock += frameMs;
    while (toServer.length && toServer[0].at <= clock) room.input(1, toServer.shift()!.input, clock);
    serverDue += frameMs;
    while (serverDue >= stepMs) {
      serverDue -= stepMs;
      if (shove && Math.abs(clock - start - 2000) < 1000 / 60 && server.tick % 2 === 1) guest.z += 0.3;
      room.step(clock);
      publish();
    }
    while (toPage.length && toPage[0].at <= clock) socket.emit("message", toPage.shift()!.data);
    accumulator += frameMs / 1000;
    while (accumulator >= stepMs / 1000) {
      accumulator -= stepMs / 1000;
      const jump = jumpAt >= 0 && frame >= jumpAt && !jumped;
      if (jump) {
        jumped = true;
        jumpFrame = frame;
      }
      client.input({ ...command, mantle: jump });
    }
    for (; sentCount < socket.sent.length; sentCount++)
      toServer.push({ at: clock + 50, input: readClientMessage(socket.sent[sentCount]) as Input });
    client.alpha(clock);
    const p = client.predict(game, 0, 0, true, (accumulator * 1000) / stepMs, clock);
    if (frame > 60) drawn.push(p ? { x: p.x, y: p.y, z: p.z } : { x: NaN, y: NaN, z: NaN });
    if (guest.fall) fell = true;
    if (guest.hop) hopped = true;
    truth = { x: guest.x, z: guest.z };
  }
  return { drawn, truth, fell, floor: guest.y, hopped, jumpFrame };
}

it.each(rates)("draws the walking player smoothly at 120 frames a second and eases out a server correction (step %s)", async (rate) => {
  const { drawn, truth } = await walk(rate);
  expect(drawn.length).toBe(120 * 3.5 - 61);
  const steps = drawn.slice(1).map((p, i) => Math.hypot(p.x - drawn[i].x, p.z - drawn[i].z));
  // A sprint is 7 m/s: about 6 cm a frame at 120 Hz. Before, the soldier sat
  // still for three frames and jumped 23 cm on the fourth, and the shove
  // landed as one 30 cm jump.
  expect(Math.max(...steps)).toBeLessThan(0.1);
  expect(steps.filter((step) => step < 0.02).length).toBeLessThan(5);
  // The shove is in the drawn path by the end, not eased away forever.
  const last = drawn[drawn.length - 1];
  expect(Math.abs(last.z - truth.z)).toBeLessThan(0.02);
});

it.each(rates)("draws a spy standing still as he puts a coat on, with a walking key held (step %s)", async (rate) => {
  const { drawn } = await walk(rate, { shove: false, coat: true });
  // From one second on, when the page has long heard of his work, until just before the coat is on.
  const work = drawn.slice(60, 60 + 120 * 1.5);
  expect(Math.max(...work.map((p) => Math.hypot(p.x - work[0].x, p.z - work[0].z)))).toBeLessThan(0.02);
});

it.each(rates)("keeps predicting a player who sprints off a trench edge, without pulling them back (step %s)", async (rate) => {
  // East along z = -30 the ground falls away into a trench about 1.3 s on.
  const { drawn, fell, floor } = await walk(rate, { x: -108, z: -30, shove: false });
  expect(fell).toBe(true);
  // Before, the page stopped walking the soldier for the whole fall and drew
  // the server's copy, a round trip and a playout behind: undefined here, and
  // on screen a pull back of about a metre, then a lurch on landing.
  expect(drawn.every((p) => Number.isFinite(p.x))).toBe(true);
  const back = drawn.slice(1).map((p, i) => drawn[i].x - p.x);
  expect(Math.max(...back)).toBeLessThan(0.05);
  // The fall is drawn as a fall, down to the floor the server landed on.
  const drops = drawn.slice(1).map((p, i) => drawn[i].y - p.y);
  expect(Math.max(...drops)).toBeLessThan(0.5);
  expect(drawn[drawn.length - 1].y).toBeCloseTo(floor, 1);
});

it.each(rates)("starts a jump on the player's screen at the press, not a round trip later (step %s)", async (rate) => {
  const { drawn, hopped, jumpFrame } = await walk(rate, { shove: false, jumpAt: 180 });
  expect(hopped).toBe(true);
  // drawn starts at frame 61; the press is at frame 180 of a 120 Hz page.
  const at = jumpFrame - 61,
    ground = drawn[at - 1].y;
  // Off the ground within two inputs of the press (the round trip is 100 ms,
  // twelve frames; before, the soldier stood still that long, then leapt).
  expect(Math.max(...drawn.slice(at, at + 10).map((p) => p.y)) - ground).toBeGreaterThan(0.1);
  const back = drawn.slice(1).map((p, i) => drawn[i].x - p.x);
  expect(Math.max(...back)).toBeLessThan(0.02);
  const steps = drawn.slice(1).map((p, i) => Math.hypot(p.x - drawn[i].x, p.z - drawn[i].z));
  expect(Math.max(...steps)).toBeLessThan(0.1);
});

it("lays a mounted machine gun and a tank's aim with the mouse at once, within the gun's arc", async () => {
  vi.stubGlobal("WebSocket", FakeSocket);
  const setup = coopSetup("spring-offensive", false, false);
  const map = battlefields.find((b) => b.id === setup.map)!;
  const game = new Game(new WorldCollision(map), true, 14400, 12345, undefined, { map, humanPlayerIds: coopSeats });
  game.localPlayerId = 1;
  const client = new CoopClient(
    new URL("wss://example.test/coop/t"),
    "rifleman",
    {
      waiting() {},
      rematch() {},
      reconnecting() {},
      error(message) {
        throw new Error(message);
      },
      state() {},
    },
    map,
    setup,
  );
  const p = game.localPlayer;
  // The server's copy of the gun still points where it did a round trip ago.
  const gun = {
    owner: 1,
    baseYaw: 1,
    yaw: 1,
    pitch: 0,
    at: { x: p.x, y: p.y, z: p.z },
    seat: { x: p.x, y: p.y, z: p.z },
  } as unknown as Emplacement;
  game.emplacements.set(1, gun);
  p.mountedGun = 1;
  const drawn = client.predict(game, 1.3, 0.1, true)!;
  expect(drawn.yaw).toBeCloseTo(1.3);
  expect(drawn.pitch).toBeCloseTo(0.1);
  expect(gun.yaw).toBeCloseTo(1.3);
  // Past the traverse the gun stops at its edge.
  const far = client.predict(game, 1 + 3, 0, true)!;
  expect(far.yaw).toBeCloseTo(gunAim(gun, 4, 0).yaw);
  expect(far.yaw).toBeLessThan(4);
  p.mountedGun = undefined;
  p.tank = 0;
  expect(client.predict(game, 2.5, 0.2, true)).toMatchObject({ yaw: 2.5, pitch: 0.2 });
});

it("turns a field gun after the mouse at the pace the server will, without losing a flick", async () => {
  vi.stubGlobal("WebSocket", FakeSocket);
  const setup = coopSetup("spring-offensive", false, false);
  const map = battlefields.find((b) => b.id === setup.map)!;
  const game = new Game(new WorldCollision(map), true, 14400, 12345, undefined, { map, humanPlayerIds: coopSeats, tanks: true });
  game.localPlayerId = 1;
  const client = new CoopClient(
    new URL("wss://example.test/coop/t"),
    "rifleman",
    {
      waiting() {},
      rematch() {},
      reconnecting() {},
      error(message) {
        throw new Error(message);
      },
      state() {},
    },
    map,
    setup,
  );
  // No sockets here: a dug-in gun of the map's own, as a snapshot leaves it.
  const gun = [...fieldGuns(game)][0],
    was = gun.yaw;
  game.localPlayer.mountedGun = gun.owner;
  const at = (frame: number, look: number) => client.predict(game, look, 0, true, 1, (frame * 1000) / 60)!.yaw - was;
  expect(at(0, was)).toBeCloseTo(0);
  // The mouse is flicked a radian aside and held there; each snapshot brings the gun back a round trip old.
  let turned = 0;
  for (let frame = 1; frame <= 40; frame++) {
    turned = at(frame, was + 1);
    expect(turned).toBeLessThanOrEqual((fieldGunRules.playerRate.yaw * frame) / 2 + 1e-9);
    gun.yaw = was;
    client.fieldGun.keep(gun);
  }
  expect(turned).toBeCloseTo(1);
});
