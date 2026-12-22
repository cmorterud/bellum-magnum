import { afterEach, expect, it, vi } from "vitest";
import { battlefields } from "../battlefields";
import { Game } from "../simulation";
import { WorldCollision } from "../collision-world";
import { idle, type Command } from "../command";
import { CoopClient, applyCoopSnapshot } from "./client";
import { loadCoopMap } from "./maps";
import { allCopies, coopSeats, coopSetup, encodeState, readClientMessage, wireEvents, type Input } from "./protocol";
import { CoopRoom } from "./room";
import { type StepTicks, stepsPerSecond } from "../engine/tick";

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
 * A guest on a 60 ms each-way link stands and works the trigger of `kit`
 * (pressed for `hold` ticks of every `every`) for 12 s, through a magazine
 * and its reload. Returns when the page showed each shot and when the
 * server's shots reached the screen unshown.
 */
async function shoot(stepTicks: StepTicks, kit: "rifleman" | "support", hold: number, every: number) {
  const stepMs = 1000 / stepsPerSecond(stepTicks);
  let clock = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  vi.stubGlobal("WebSocket", FakeSocket);
  const setup = coopSetup("fort-vaux", false, false);
  const room = new CoopRoom([kit], 480, setup, await loadCoopMap(setup.map), 0, stepTicks);
  const server = room.game,
    me = server.players[0];
  // Everyone else stays out of the way and holds fire.
  room.game.commandOverride = () => idle();
  const map = battlefields.find((b) => b.id === setup.map)!;
  const game = new Game(new WorldCollision(map), true, server.duration, 12345, undefined, {
    map,
    humanPlayerIds: coopSeats,
    teamSize: server.teamSize,
  });
  game.localPlayerId = 0;
  const unshown: number[] = [];
  const client = new CoopClient(
    new URL("wss://example.test/coop/t"),
    kit,
    {
      waiting() {},
      rematch() {},
      reconnecting() {},
      error(message) {
        throw new Error(message);
      },
      state({ state, local, events }) {
        applyCoopSnapshot(game, state, local);
        for (const e of events) if (e.type === "fire" && e.actor === 0) unshown.push(clock);
      },
    },
    map,
    setup,
  );
  const socket = FakeSocket.last!;
  socket.emit("message", JSON.stringify({ type: "waiting", seat: 0, token: "t", ack: 0 }));
  const toServer: { at: number; input: Input }[] = [],
    toPage: { at: number; data: string }[] = [];
  let first = true,
    serverShots = 0,
    sent = 0,
    serverDue = 0,
    accumulator = 0,
    tick = 0;
  const view = { sent: new Map<number, number>() };
  const publish = () => {
    const { snapshot, wire: shared } = room.publish();
    if (first) room.holdsAll(view);
    const wire = room.wireFor(shared, 0, view);
    const events = room.takeEvents();
    serverShots += events.filter((e) => e.type === "fire" && e.actor === 0).length;
    toPage.push({
      at: clock + 60,
      data: JSON.stringify({
        type: "state",
        round: 1,
        state: JSON.parse(encodeState(wire)),
        events: wireEvents(events),
        connected: [true, false, false, false],
        pings: [null, null, null, null],
        local: room.localSnapshot(0),
        ack: room.ack(0),
        ...(first ? { copies: JSON.parse(encodeState(allCopies(snapshot!))), history: [] } : {}),
      }),
    });
    first = false;
  };
  publish();
  const shown: number[] = [],
    pressedAt: number[] = [];
  for (let frame = 0; frame < 120 * 12; frame++) {
    clock += 1000 / 120;
    while (toServer.length && toServer[0].at <= clock) room.input(0, toServer.shift()!.input, clock);
    serverDue += 1000 / 120;
    while (serverDue >= stepMs) {
      serverDue -= stepMs;
      room.step(clock);
      publish();
    }
    while (toPage.length && toPage[0].at <= clock) socket.emit("message", toPage.shift()!.data);
    accumulator += 1 / 120;
    while (accumulator >= stepMs / 1000) {
      accumulator -= stepMs / 1000;
      const fire = tick > 30 && tick % every < hold;
      if (fire && tick % every === 0) pressedAt.push(clock);
      tick += stepTicks;
      const command: Command = { ...idle(), fire, reload: !fire && game.localPlayer.ammo === 0, yaw: Math.PI, pitch: 0.3 };
      if (client.input(command, undefined, game.localPlayer)) shown.push(clock);
    }
    for (; sent < socket.sent.length; sent++) toServer.push({ at: clock + 60, input: readClientMessage(socket.sent[sent]) as Input });
    client.alpha(clock);
  }
  return { shown, unshown, serverShots, pressedAt, client };
}

it.each(rates)(
  "shows a rifleman's shots at the trigger and never twice, through a reload (step %s)",
  async (rate) => {
    const { shown, unshown, serverShots, pressedAt, client } = await shoot(rate, "rifleman", 2, 45);
    expect(serverShots).toBeGreaterThan(5);
    // Every server shot was foreseen, or at most one was shown late; none twice.
    expect(shown.length + unshown.length).toBeGreaterThanOrEqual(serverShots - 1);
    expect(shown.length).toBeLessThanOrEqual(serverShots + 1);
    expect(unshown.length).toBeLessThanOrEqual(1);
    // Shown on the frame the trigger went down, not a round trip later.
    const delays = shown.map((at) => at - Math.max(...pressedAt.filter((p) => p <= at)));
    expect(Math.max(...delays)).toBeLessThan(40);
    expect(client.fire.unconfirmed).toBeLessThanOrEqual(1);
  },
  60_000,
);

it.each(rates)(
  "keeps a held machine gun's bursts in step with the server's (step %s)",
  async (rate) => {
    const { shown, unshown, serverShots } = await shoot(rate, "support", 20, 40);
    expect(serverShots).toBeGreaterThan(4);
    expect(Math.abs(shown.length - serverShots)).toBeLessThanOrEqual(3);
    expect(unshown.length).toBeLessThanOrEqual(3);
  },
  60_000,
);
