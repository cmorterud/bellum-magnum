import { DatabaseSync } from "node:sqlite";
import { beforeEach, expect, it, vi } from "vitest";
import { frontPath, frontVersion, isFrontReply, weekStarts, frontWeek, type FrontWinReply } from "../src/shared-front";
import { linkCalls } from "./battles/links";
import { forgetFront, frontRequest } from "./front";
import { WarOffice, type WarOfficeEnv } from "./war-office";
import { WarReports } from "./war-reports";

vi.mock("cloudflare:workers", () => ({
  DurableObject: class {
    constructor(
      public ctx: unknown,
      public env: unknown,
    ) {}
  },
}));

const origin = "https://bellummagnum.com",
  day = 86_400_000,
  // A Wednesday morning.
  start = weekStarts(2973) + 2 * day + 9 * 3_600_000;
beforeEach(() => {
  vi.useFakeTimers({ now: start, toFake: ["Date"] });
  forgetFront();
});

function office(db = new DatabaseSync(":memory:")) {
  const exec = (query: string, ...values: (string | number | null)[]) => {
    const rows = db.prepare(query).all(...values);
    return { toArray: () => rows.map((row) => ({ ...row })), one: () => ({ ...rows[0] }) };
  };
  const object = new WarOffice({ storage: { sql: { exec } } } as never, {} as never);
  const env = { COOP_ORIGIN: origin, WAR_OFFICE: { getByName: () => object } } as unknown as WarOfficeEnv;
  return { db, object, env };
}
let address = 0;
const ask = (env: WarOfficeEnv, body?: unknown, ip = `203.0.113.${++address}`, from = origin) =>
  frontRequest(
    new Request(origin + frontPath, {
      headers: { Origin: from, "CF-Connecting-IP": ip },
      ...(body === undefined ? {} : { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }),
    }),
    env,
  ) as Promise<Response>;
const win = (map: string, side = "allies") => ({ v: frontVersion, map, side });

it("answers only its own address and its own page", async () => {
  const { env } = office();
  expect(await frontRequest(new Request(`${origin}/war-office`), env)).toBeNull();
  expect((await ask(env, undefined, "1", "https://elsewhere.example")).status).toBe(403);
});

it("a win moves the line in the map's part, and the answer says how far", async () => {
  const { env } = office();
  expect(isFrontReply(await (await ask(env)).json())).toBe(true);
  const reply = (await (await ask(env, win("railhead"))).json()) as FrontWinReply;
  expect(reply.won.part).toBe("somme");
  expect(reply.won.km).toBeGreaterThan(0.5);
  expect(reply.line.somme.km).toBeCloseTo(reply.won.km);
  expect(reply.wins).toEqual({ allies: 1, germany: 0 });
  // Whoever looks next sees it at once.
  const seen = (await (await ask(env)).json()) as FrontWinReply;
  expect(seen.line.somme.km).toBeCloseTo(reply.won.km);
  expect(seen.won).toBeUndefined();
});

it("refuses what is no win", async () => {
  const { env, object } = office();
  const statuses = async (...bodies: unknown[]) => Promise.all(bodies.map(async (b) => (await ask(env, b)).status));
  expect(
    await statuses("{", "null", win("training"), win("nowhere"), win("verdun", "blue"), { ...win("verdun"), v: 9 }, win("x".repeat(400))),
  ).toEqual([400, 422, 422, 422, 422, 422, 413]);
  expect(object.front().wins).toEqual({ allies: 0, germany: 0 });
});

it("one address can nudge the line, not run it", async () => {
  const { env, object } = office();
  const answers = [];
  for (let i = 0; i < 9; i++) answers.push((await ask(env, win("verdun", "germany"), "198.51.100.7")).status);
  expect(answers).toEqual([...Array(6).fill(200), 429, 429, 429]);
  expect(object.front().wins.germany).toBe(6);
  let more = 0;
  for (let i = 0; i < 24 * 5; i++) {
    vi.setSystemTime(Date.now() + 11 * 60_000);
    if ((await ask(env, win("verdun", "germany"), "198.51.100.7")).status === 200) more++;
  }
  expect(more).toBeLessThanOrEqual(60);
});

it("on Monday the week is written down, and the line starts again", async () => {
  const { env, db } = office();
  for (let i = 0; i < 15; i++) await ask(env, win("verdun"));
  await ask(env, win("gallipoli", "germany"));
  // Another copy of the object, woken two weeks on: the empty week between leaves no line.
  vi.setSystemTime(start + 13 * day);
  forgetFront();
  const again = office(db),
    reply = again.object.front();
  expect(reply.week).toBe(frontWeek(start) + 2);
  expect(Object.values(reply.line).every((p) => p.km === 0 && !p.owner)).toBe(true);
  expect(reply.past).toEqual([{ week: frontWeek(start), parts: { allies: 1, germany: 0 }, winner: "allies" }]);
  expect(reply.wins).toEqual({ allies: 0, germany: 0 });
  again.object.winFromRoom("sawmill", "germany");
  expect(again.object.front().line.vosges.km).toBeLessThan(0);
  expect(again.object.front().past).toHaveLength(1);
});

it("keeps nothing of who won", async () => {
  const { env, db } = office();
  await ask(env, win("verdun"), "198.51.100.99");
  const tables = db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all() as { name: string }[];
  const all = JSON.stringify(tables.map(({ name }) => db.prepare(`SELECT * FROM ${name}`).all()));
  expect(all).toContain("verdun");
  expect(all).not.toContain("198.51");
});

it("with the object out of reach it says so, and never an old week's line", async () => {
  const { env } = office();
  await ask(env, win("verdun"));
  const down = {
    ...env,
    WAR_OFFICE: { getByName: () => ({ front: async () => Promise.reject(Error("down")) }) },
  } as unknown as WarOfficeEnv;
  vi.setSystemTime(start + 60_000);
  expect((await ask(down)).status).toBe(200);
  vi.setSystemTime(start + 2 * 3_600_000);
  expect((await ask(down)).status).toBe(503);
});

it("a room tells of a battle once, for the side that won it, if a player fought on it", () => {
  const { object, env } = office();
  const game = (winner: string, humans: number[], map = "verdun") =>
    ({ game: { winner, map: { id: map }, humanPlayerIds: humans, players: [{ team: "blue" }, { team: "red" }] } }) as never;
  const room = new WarReports(env, () => {}, true);
  room.ended(game("red", [1]));
  expect(object.front().wins).toEqual({ allies: 0, germany: 1 });
  // Bots beat the players; nobody won; the camp; and a front nobody has yet.
  room.ended(game("red", [0]));
  room.ended(game("draw", [0, 1]));
  room.ended(game("blue", [0], "training"));
  room.ended({ ...(game("blue", [0]) as object), drill: {} } as never);
  new WarReports(env, () => {}, false).ended(game("blue", [0]));
  expect(object.front().wins).toEqual({ allies: 0, germany: 1 });
  // A room on a server of its own reaches it too.
  expect(linkCalls.WAR_OFFICE).toContain("winFromRoom");
});
