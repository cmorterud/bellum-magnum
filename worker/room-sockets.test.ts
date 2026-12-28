import { expect, it, vi } from "vitest";
import { RoomSockets } from "./room-sockets";
import { FakeSocket } from "./test-room";

const setUp = () => {
  const sleeping: WebSocket[] = [],
    message = vi.fn(),
    closed = vi.fn();
  const sockets = new RoomSockets({ acceptWebSocket: (s: WebSocket) => void sleeping.push(s), getWebSockets: () => sleeping } as never, {
    message,
    closed,
  });
  return { sockets, sleeping, message, closed };
};
const socket = () => new FakeSocket() as FakeSocket & WebSocket;

it("hears a public battle's connections itself, and reports each one's end once", () => {
  const { sockets, sleeping, message, closed } = setUp();
  const one = socket(),
    two = socket();
  sockets.accept(one, false);
  sockets.accept(two, false);
  expect(sleeping).toEqual([]);
  expect(sockets.all()).toEqual([one, two]);
  one.listeners.message({ data: "hello" });
  expect(message).toHaveBeenCalledWith(one, "hello");
  one.listeners.error({});
  one.listeners.close({ code: 1006 });
  expect(closed).toHaveBeenCalledTimes(1);
  two.listeners.close({ code: 1001 });
  expect(closed).toHaveBeenLastCalledWith(two, 1001);
  expect(sockets.all()).toEqual([]);
});

it("leaves a squad's connections to Cloudflare, so its lobby can sleep", () => {
  const { sockets, sleeping } = setUp();
  const one = socket();
  sockets.accept(one, true);
  expect(sleeping).toEqual([one]);
  expect(one.listeners).toEqual({});
  expect(sockets.all()).toEqual([one]);
});
