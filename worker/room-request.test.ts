import { expect, it } from "vitest";
import type { Env } from "./coop";
import { roomRequest } from "./room-request";

const room = "sq-abcdefghjkmn";
function world() {
  const started: string[] = [];
  let up = () => {};
  const place = async (name: string, _build: string, start: boolean) => {
    if (!start) return "nowhere" as const;
    started.push(name);
    await new Promise<void>((done) => (up = done));
    return "server" as const;
  };
  const env = {
    COOP_ORIGIN: "https://x.test",
    BATTLES: { place },
    COOP_ROOMS: { getByName: () => ({ inUse: async () => false }) },
  } as unknown as Env;
  const later: Promise<unknown>[] = [];
  const ask = (method: string, origin = "https://x.test") =>
    roomRequest(new Request(`https://x.test/coop/${room}/soon`, { method, headers: { Origin: origin } }), env, (work) => later.push(work));
  return { ask, started, later, up: () => up() };
}

it("starts a battle's server for a page that is about to join, and doesn't keep the page waiting", async () => {
  const { ask, started, later, up } = world();
  expect((await ask("POST")).status).toBe(204);
  // The server is still starting, and the work outlives the answer.
  expect(later).toHaveLength(1);
  await Promise.resolve();
  await new Promise((done) => setTimeout(done));
  expect(started).toEqual([room]);
  up();
  await later[0];
});

it("starts none for another site, or for a mere look", async () => {
  const { ask, started, later } = world();
  expect((await ask("POST", "https://elsewhere.test")).status).toBe(403);
  expect((await ask("GET")).status).toBe(405);
  expect(later).toEqual([]);
  expect(started).toEqual([]);
});
