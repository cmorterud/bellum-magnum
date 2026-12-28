import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { SignJWT, generateKeyPair } from "jose";
import { beforeAll, expect, it, vi } from "vitest";
import { keepPlayingMs, stillPlayingMs, type PlayingBeat } from "../src/playing-now";
import { ownerAllowed, teamAddress } from "./owner-only";
import { maxBattles, maxRowsWritten, PlayingNow, playingRequest, type PlayingEnv } from "./playing-now";

vi.mock("cloudflare:workers", () => ({
  DurableObject: class {
    constructor(
      public ctx: unknown,
      public env: unknown,
    ) {}
  },
}));

function counter(settings: Partial<PlayingEnv> = {}) {
  const db = new DatabaseSync(":memory:");
  let alarm: number | null = null;
  const exec = (query: string, ...values: SQLInputValue[]) => {
    const rows = db.prepare(query).all(...values);
    return { toArray: () => rows, one: () => rows[0] };
  };
  const kept = new Map<string, unknown>();
  const storage = {
    get: async (key: string) => kept.get(key),
    put: async (key: string, value: unknown) => void kept.set(key, value),
    sql: { exec },
    getAlarm: async () => alarm,
    setAlarm: async (at: number) => void (alarm = at),
  };
  const start = () => new PlayingNow({ storage } as unknown as DurableObjectState, settings as PlayingEnv);
  return { now: start(), start, alarm: () => alarm, db };
}
const id = (n: number) => n.toString(16).padStart(16, "0");
const beat = (visit: number, battle: number, more: Partial<PlayingBeat> = {}): PlayingBeat => ({
  v: 1,
  visit: id(visit),
  battle: id(battle),
  kind: "alone",
  map: "verdun",
  mode: "offensive",
  ...more,
});
const minute = 60_000,
  noon = 1_800_000_000_000;

it("shows who is playing now and drops those who stop", async () => {
  const { now } = counter();
  await now.beat(beat(1, 1), noon);
  await now.beat(beat(2, 2, { kind: "public", map: "gallipoli" }), noon + minute);
  await now.beat(beat(1, 1), noon + minute);
  expect(now.report(noon, noon + minute).now).toEqual([
    { kind: "public", map: "gallipoli", mode: "offensive", since: noon + minute },
    { kind: "alone", map: "verdun", mode: "offensive", since: noon },
  ]);
  await now.beat(beat(2, 2, { gone: true }), noon + 2 * minute);
  expect(now.report(noon, noon + 2 * minute).now.map((p) => p.map)).toEqual(["verdun"]);
  const later = now.report(noon, noon + minute + stillPlayingMs);
  expect(later.now).toEqual([]);
  expect(later.last).toBe(noon + 2 * minute);
});

it("counts a person once across battles, today only, and training as no battle", async () => {
  const { now } = counter();
  await now.beat(beat(9, 9), noon - 60 * minute);
  await now.beat(beat(1, 1), noon);
  await now.beat(beat(1, 2, { map: "gallipoli" }), noon + minute);
  await now.beat(beat(2, 3), noon + minute);
  await now.beat(beat(3, 4, { kind: "practice", map: "training" }), noon + minute);
  const report = now.report(noon, noon + minute);
  expect(report.now).toHaveLength(3);
  expect(report.today).toEqual({
    people: 3,
    battles: 3,
    maps: [
      { map: "verdun", people: 2, battles: 2 },
      { map: "gallipoli", people: 1, battles: 1 },
      { map: "training", people: 1, battles: 0 },
    ],
  });
});

it("forgets battles after two days, even when nobody comes back", async () => {
  const { now, alarm } = counter();
  await now.beat(beat(1, 1), noon);
  await now.beat(beat(1, 1), noon + minute);
  expect(alarm()).toBe(noon + keepPlayingMs);
  await now.tidy(alarm()!);
  expect(alarm()).toBe(noon + minute + keepPlayingMs);
  await now.tidy(alarm()!);
  expect(now.report(1, noon + minute + keepPlayingMs)).toMatchObject({ last: null, today: { people: 0, battles: 0, maps: [] } });
});

it("remembers the battles when the counter restarts", async () => {
  const { now, start } = counter();
  await now.beat(beat(1, 1), noon);
  await now.beat(beat(1, 1), noon + minute);
  await now.beat(beat(2, 2, { gone: true }), noon + minute);
  expect(start().report(noon, noon + minute)).toEqual(now.report(noon, noon + minute));
});

it("reads storage only as it starts, and stops writing at the day's share", async () => {
  const { now, db } = counter();
  const queries = vi.spyOn(db, "prepare");
  for (let i = 0; i < maxRowsWritten; i++) await now.beat(beat(1, 1), noon + i);
  now.report(noon, noon);
  expect(queries.mock.calls.filter(([query]) => query.startsWith("SELECT"))).toEqual([]);
  expect(queries.mock.calls.length).toBeLessThan(maxRowsWritten);
  // Still counted, and written again the next day.
  await now.beat(beat(2, 2), noon + minute);
  expect(now.report(noon, noon + minute).now).toHaveLength(2);
  const before = queries.mock.calls.length;
  await now.beat(beat(1, 1), noon + 24 * 60 * minute);
  expect(queries.mock.calls.length).toBe(before + 1);
});

it("counts no more than it can hold", async () => {
  const { now } = counter();
  for (let i = 0; i <= maxBattles; i++) await now.beat(beat(i, i), noon);
  expect(now.report(noon, noon).today.people).toBe(maxBattles);
});

it("emails the owner when someone new joins online, and not again for a while", async () => {
  const send = vi.fn(async (_mail: { to: string; subject: string; text: string }) => ({}));
  const { now } = counter({ OWNER_EMAIL: "owner@example.com", OWNER_MAIL: { send } as unknown as SendEmail });
  await now.beat(beat(1, 1), noon);
  await now.beat(beat(2, 2, { kind: "practice", map: "training" }), noon);
  expect(send).not.toHaveBeenCalled();
  await now.beat(beat(3, 3, { kind: "public", map: "gallipoli" }), noon);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0][0]).toMatchObject({ to: "owner@example.com", subject: "Someone joined a public battle on Gallipoli" });
  expect(send.mock.calls[0][0].text).toContain("3 people are playing now");
  // Someone else soon after, then the same person's next battle.
  await now.beat(beat(4, 4, { kind: "coop" }), noon + 10 * minute);
  await now.beat(beat(3, 5, { kind: "public" }), noon + 20 * minute);
  expect(send).toHaveBeenCalledTimes(1);
  await now.beat(beat(5, 6, { kind: "coop" }), noon + 21 * minute);
  expect(send).toHaveBeenCalledTimes(2);
});

it("counts on when the email can't be sent, and sends none without an address", async () => {
  const quiet = vi.spyOn(console, "warn").mockImplementation(() => {});
  const send = vi.fn(async () => {
    throw Error("owner@example.com is not verified");
  });
  const { now } = counter({ OWNER_EMAIL: "owner@example.com", OWNER_MAIL: { send } as unknown as SendEmail });
  await now.beat(beat(1, 1, { kind: "coop" }), noon);
  expect(send).toHaveBeenCalled();
  expect(now.report(noon, noon).now).toHaveLength(1);
  expect(JSON.stringify(quiet.mock.calls)).not.toContain("owner@example.com");
  quiet.mockRestore();
  const unset = vi.fn();
  await counter({ OWNER_MAIL: { send: unset } as unknown as SendEmail }).now.beat(beat(1, 1, { kind: "coop" }), noon);
  expect(unset).not.toHaveBeenCalled();
});

const site = "https://bellummagnum.com";
function env(report = vi.fn(() => ({ secret: true })), beats = vi.fn()) {
  return {
    report,
    beats,
    env: { COOP_ORIGIN: site, PLAYING_NOW: { getByName: () => ({ report, beat: beats }) } } as unknown as PlayingEnv,
  };
}

it("keeps the page and its numbers from everyone until sign-in is switched on", async () => {
  const { env: settings, report } = env();
  for (const path of ["/playing", "/playing/", "/playing/data?since=1"]) {
    const reply = await playingRequest(new Request(site + path, { headers: { "Cf-Access-Jwt-Assertion": "x.y.z" } }), settings);
    expect(reply!.status, path).toBe(403);
    expect(await reply!.text()).toBe("This page is private.");
  }
  expect(report).not.toHaveBeenCalled();
  expect(await playingRequest(new Request(`${site}/playing-soon`), settings)).toBeNull();
  const owner = async () => true;
  expect(await (await playingRequest(new Request(`${site}/playing/data?since=5`), settings, owner))!.json()).toEqual({ secret: true });
  expect(report).toHaveBeenCalledWith(5);
  expect(await (await playingRequest(new Request(`${site}/playing`), settings, owner))!.text()).toContain("Playing Bellum Magnum now");
});

it("takes beats from the site's own pages only", async () => {
  const { env: settings, beats } = env();
  const post = (body: unknown, origin = site) =>
    playingRequest(
      new Request(`${site}/playing-now`, { method: "POST", headers: { Origin: origin }, body: JSON.stringify(body) }),
      settings,
    );
  expect((await post(beat(1, 1)))!.status).toBe(204);
  expect(beats).toHaveBeenCalledWith(beat(1, 1));
  expect((await post(beat(1, 1), "https://elsewhere.example"))!.status).toBe(403);
  expect((await post({ ...beat(1, 1), map: "<b>" }))!.status).toBe(422);
  expect((await post("x".repeat(600)))!.status).toBe(413);
  expect(beats).toHaveBeenCalledTimes(1);
});

let pair: Awaited<ReturnType<typeof generateKeyPair>>, other: typeof pair;
beforeAll(async () => {
  [pair, other] = [await generateKeyPair("RS256"), await generateKeyPair("RS256")];
});

it("lets in only a token Access signed for this page", async () => {
  const team = "https://my-team.cloudflareaccess.com";
  const settings = { ACCESS_TEAM: "my-team", ACCESS_AUD: "abc123" };
  const token = (over: { iss?: string; aud?: string; exp?: string; key?: CryptoKey } = {}) =>
    new SignJWT({})
      .setProtectedHeader({ alg: "RS256" })
      .setIssuer(over.iss ?? team)
      .setAudience(over.aud ?? "abc123")
      .setExpirationTime(over.exp ?? "1h")
      .sign(over.key ?? pair.privateKey);
  const allowed = (jwt: string | undefined, use: object = settings) =>
    ownerAllowed(new Request(site, jwt ? { headers: { "Cf-Access-Jwt-Assertion": jwt } } : {}), use, () => async () => pair.publicKey);
  expect(await allowed(await token())).toBe(true);
  expect(await allowed(undefined)).toBe(false);
  expect(await allowed("nonsense")).toBe(false);
  expect(await allowed(await token({ iss: "https://their-team.cloudflareaccess.com" }))).toBe(false);
  expect(await allowed(await token({ aud: "another-app" }))).toBe(false);
  expect(await allowed(await token({ exp: "-1h" }))).toBe(false);
  expect(await allowed(await token({ key: other.privateKey }))).toBe(false);
  expect(await allowed(await token(), { ACCESS_TEAM: "my-team" })).toBe(false);
  expect(await allowed(await token(), { ACCESS_AUD: "abc123" })).toBe(false);
});

it("reads the team's name however it was pasted", () => {
  for (const team of ["my-team", " My-Team ", "my-team.cloudflareaccess.com", "https://my-team.cloudflareaccess.com/"])
    expect(teamAddress(team)).toBe("https://my-team.cloudflareaccess.com");
  for (const team of [undefined, "", "evil.com", "https://evil.com/x"]) expect(teamAddress(team)).toBeUndefined();
});
