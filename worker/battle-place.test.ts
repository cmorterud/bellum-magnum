import { describe, expect, it, vi } from "vitest";
import { findRoom, placeRoom, type BattleServers, type Place } from "./battle-place";
import type { Env } from "./coop";

const room = "sq-abcdefghjkmn";
function world(answers: { look?: Place; start?: Place; here?: boolean; env?: Partial<Env>; broken?: boolean } = {}) {
  const asked: boolean[] = [],
    sent: Request[] = [];
  const battles: BattleServers = {
    place: async (_room, _build, start) => {
      if (answers.broken) throw Error("no such Worker");
      asked.push(start);
      return start ? (answers.start ?? "server") : (answers.look ?? "nowhere");
    },
    fetch: async (request) => {
      sent.push(request);
      return Response.json({ map: "trenches" });
    },
    hours: async () => ({ hours: 0, limit: 100 }),
  };
  const here = { inUse: async () => !!answers.here, fetch: vi.fn(), currentSetup: async () => null };
  const env = { BATTLES: battles, BUILD: "abc1234", COOP_ROOMS: { getByName: () => here }, ...answers.env } as unknown as Env;
  return { env, here, asked, sent, battles };
}

describe("where an online battle runs", () => {
  it("starts a server for a room nobody has open", async () => {
    const { env, here, asked } = world();
    expect(await findRoom(env, room, true)).not.toBe(here);
    expect(asked).toEqual([false, true]);
  });

  it("never starts one for a look at the room", async () => {
    const { env, here, asked } = world();
    expect(await findRoom(env, room, false)).toBe(here);
    expect(asked).toEqual([false]);
  });

  it("stays in the live Worker while someone is in the room there", async () => {
    const { battles, asked } = world();
    expect(await placeRoom(battles, room, "abc1234", async () => true)).toBe("away");
    expect(asked).toEqual([false]);
  });

  it.each([
    ["there are no servers", { env: { BATTLES: undefined } }],
    ["they are switched off", { env: { COOP_SERVERS: " Off " } }],
    ["none is free or it doesn't start", { start: "away" as const }],
    ["they are out of reach", { broken: true }],
  ])("falls back to the live Worker when %s", async (_why, answers) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { env, here, asked } = world(answers);
    expect(await findRoom(env, room, true)).toBe(here);
    if (answers.env) expect(asked).not.toContain(true);
  });

  it("falls back to the live Worker when the answer never comes, whether for the look or the start", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    for (const silent of [false, true]) {
      const { env, here, battles } = world(),
        place = battles.place;
      battles.place = (r, build, start) => (start === silent ? new Promise<Place>(() => undefined) : place(r, build, start));
      const found = findRoom(env, room, true);
      await vi.advanceTimersByTimeAsync(13_000);
      expect(await Promise.race([found, "still waiting"])).toBe(here);
    }
    vi.useRealTimers();
  });

  it("plays out a battle already on a server once they are switched off", async () => {
    const { env, here } = world({ look: "server", env: { COOP_SERVERS: "off" } });
    expect(await findRoom(env, room, true)).not.toBe(here);
  });

  it("asks a server what it is fighting", async () => {
    const { env } = world({ look: "server" });
    expect(await (await findRoom(env, room, false)).currentSetup()).toEqual({ map: "trenches" });
  });
});
