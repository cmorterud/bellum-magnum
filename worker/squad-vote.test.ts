import { expect, it, vi } from "vitest";
import { coopSetup } from "../src/coop/protocol";
import { testRoom } from "./test-room";

// A squad's vote on where to fight next (src/coop/ballot.ts) in its room.
vi.mock("cloudflare:workers", () => ({
  DurableObject: class {
    constructor(
      public ctx: unknown,
      public env: unknown,
    ) {}
  },
}));
const setup = coopSetup("railhead", true, false);

it("moves a squad where it votes to go, and leaves it where it is when it votes to stay", async () => {
  const room = await testRoom("sq-defghjkmnpqr");
  try {
    const [a, b] = [await room.join(setup), await room.join(setup)];
    for (const { socket } of [a, b]) await room.send(socket, { type: "ready", kit: "rifleman" });
    const first = room.inner.room!;
    first.game.phase = "ended";
    room.inner.roundEnded(first);
    const vote = (socket: typeof a.socket, choice: number) => room.send(socket, { type: "ballot", round: 1, choice });
    const news = () => a.socket.last("rematch")!;
    const { choices } = news().ballot;
    expect(choices[0]).toEqual({ map: "railhead", mode: "map" });
    expect(news().ballot.left).toBeUndefined();
    await vote(a.socket, 0);
    await vote(b.socket, 0);
    expect(news()).toMatchObject({ setup, ballot: { votes: [2, 0, 0, 0], mine: 0 } });
    // The leader changes his mind, and his vote breaks the tie.
    await vote(a.socket, 2);
    await vi.waitFor(() => expect(news().setup.map).toBe(choices[2].map));
    expect(news().ballot).toBeUndefined();
  } finally {
    room.stop();
  }
}, 60_000);

it("hears a player who is ready behind a burst of inputs too long to use", async () => {
  const room = await testRoom("sq-defghjkmnpqs");
  try {
    const a = await room.join(setup);
    await room.join(setup);
    await room.send(a.socket, { type: "start" });
    const first = await vi.waitFor(() => {
      expect(room.inner.room).toBeDefined();
      return room.inner.room!;
    });
    first.game.phase = "ended";
    room.inner.roundEnded(first);
    // What a room or a network that stood still for ten seconds hands over at once.
    const command = { x: 0, z: 0, yaw: 0, pitch: 0 };
    for (let sequence = 1; sequence <= 600; sequence++) await room.send(a.socket, { type: "input", round: 1, sequence, command });
    await room.send(a.socket, { type: "rematch", round: 1, kit: "rifleman" });
    expect(a.socket.last("rematch")!.ready[0]).toBe(true);
  } finally {
    room.stop();
  }
}, 60_000);
