import { describe, expect, it } from "vitest";
import { isSquadRoom, newSquadRoom, squadLink } from "./squads";
import { liveRoom, roomAllowed } from "../../worker/access";

const test = "a".repeat(24);
const live = { COOP_ORIGIN: "https://bellummagnum.com,https://codymorterud.com", COOP_TEST_ROOM: test };
const site = "https://bellummagnum.com";

describe("open co-op squads", () => {
  it("names a squad with 12 unguessable letters in its own shape", () => {
    const room = newSquadRoom();
    expect(room).toMatch(/^sq-[a-km-np-z2-9]{12}$/);
    expect(isSquadRoom(room)).toBe(true);
    expect(newSquadRoom()).not.toBe(room);
    expect(newSquadRoom((bytes) => bytes.fill(0))).toBe("sq-aaaaaaaaaaaa");
    expect(newSquadRoom((bytes) => bytes.fill(255))).toBe("sq-999999999999");
    for (const room of ["sq-short", "sq-AAAAAAAAAAAA", "sq-oooooooooooo", "squad-room", test]) expect(isSquadRoom(room)).toBe(false);
  });

  it("links the squad to its battlefield and side", () => {
    expect(squadLink("/", "sq-abcdefghijkm", "verdun", "red")).toBe("/?coop=sq-abcdefghijkm&map=verdun&side=red");
  });

  it("opens any squad on the live site, from the site's origins only", () => {
    expect(roomAllowed(live, "sq-abcdefghijkm", site, "bellummagnum.com")).toBe(true);
    expect(roomAllowed(live, "sq-abcdefghijkm", "https://codymorterud.com", "bellummagnum.com")).toBe(true);
    expect(roomAllowed(live, "sq-abcdefghijkm", "https://evil.example", "bellummagnum.com")).toBe(false);
    expect(roomAllowed(live, "sq-abcdefghijkm", null, "bellummagnum.com")).toBe(false);
    expect(roomAllowed(live, "fort-test", site, "bellummagnum.com")).toBe(false);
  });

  it("keeps the private test rooms working, and only those when squads are switched off", () => {
    for (const room of [test, `${test}-ci`, `${test}-profile`]) {
      expect(liveRoom(live, room)).toBe(true);
      expect(roomAllowed({ ...live, COOP_SQUADS: "off" }, room, site, "bellummagnum.com")).toBe(true);
    }
    expect(roomAllowed({ ...live, COOP_SQUADS: " Off " }, "sq-abcdefghijkm", site, "bellummagnum.com")).toBe(false);
    expect(roomAllowed({ ...live, COOP_SQUADS: "on" }, "sq-abcdefghijkm", site, "bellummagnum.com")).toBe(true);
    expect(liveRoom({ ...live, COOP_TEST_ROOM: "short" }, "short")).toBe(false);
  });

  it("serves any room to the local dev servers", () => {
    expect(roomAllowed({}, "fort-test", "http://127.0.0.1:5173", "127.0.0.1")).toBe(true);
    expect(roomAllowed({}, "fort-test", "https://bellummagnum.com", "127.0.0.1")).toBe(false);
    expect(roomAllowed({}, "fort-test", "http://127.0.0.1:5173", "bellummagnum.com")).toBe(false);
  });
});

import { openSquads, pickSquad, readListing, readSquadList, squadListingMs } from "./squads";
import { coopSetup, readClientMessage } from "./protocol";

describe("the quick-join list", () => {
  const now = 1_000_000;
  const squad = (room: string, players: number, phase: "waiting" | "playing" | "ended", age = 0) => ({
    room,
    map: "verdun",
    side: "blue" as const,
    players,
    phase,
    updated: now - age,
  });

  it("lists squads with a free seat, waiting ones first, then the fullest", () => {
    const list = openSquads(
      [
        squad("sq-aaaaaaaaaaaa", 1, "playing"),
        squad("sq-bbbbbbbbbbbb", 2, "waiting"),
        squad("sq-cccccccccccc", 4, "playing"),
        squad("sq-dddddddddddd", 3, "playing"),
        squad("sq-eeeeeeeeeeee", 1, "waiting", squadListingMs + 1),
      ],
      4,
      now,
    );
    expect(list.map((s) => s.room)).toEqual(["sq-bbbbbbbbbbbb", "sq-dddddddddddd", "sq-aaaaaaaaaaaa"]);
    expect(list[0]).toEqual({ room: "sq-bbbbbbbbbbbb", map: "verdun", side: "blue", players: 2, phase: "waiting" });
  });

  it("finds company for a mission: his level first, then a squad not yet under way, then the fullest", () => {
    const on = (room: string, players: number, phase: "waiting" | "playing" | "ended", difficulty: "recruit" | "regular" | "veteran") =>
      readListing({ ...squad(room, players, phase), map: "beersheba", difficulty, mission: 1 })!;
    const hard = on("sq-aaaaaaaaaaaa", 3, "waiting", "veteran"),
      going = on("sq-bbbbbbbbbbbb", 3, "playing", "regular"),
      waiting = on("sq-cccccccccccc", 1, "waiting", "regular"),
      battle = readListing({ ...squad("sq-dddddddddddd", 3, "waiting"), map: "beersheba" })!;
    const pick = (...s: (typeof hard)[]) =>
      pickSquad(
        openSquads(
          s.map((q) => ({ ...q, updated: now })),
          4,
          now,
        ),
        "beersheba",
        "regular",
      )?.room;
    expect(pick(battle, hard, going, waiting)).toBe(waiting.room);
    expect(pick(battle, hard, going)).toBe(going.room);
    expect(pick(battle, hard)).toBe(hard.room);
    expect(pick(battle)).toBeUndefined();
  });

  it("reads only well-formed listings", () => {
    expect(readListing({ room: "sq-bbbbbbbbbbbb", map: "verdun", side: "red", players: 2, phase: "ended" })).toBeDefined();
    for (const bad of [
      null,
      {},
      { room: "fort-test", map: "verdun", side: "red", players: 2, phase: "ended" },
      { room: "sq-bbbbbbbbbbbb", map: "<b>", side: "red", players: 2, phase: "ended" },
      { room: "sq-bbbbbbbbbbbb", map: "verdun", side: "green", players: 2, phase: "ended" },
      { room: "sq-bbbbbbbbbbbb", map: "verdun", side: "red", players: 0, phase: "ended" },
      { room: "sq-bbbbbbbbbbbb", map: "verdun", side: "red", players: 2, phase: "lobby" },
    ])
      expect(readListing(bad)).toBeUndefined();
    expect(
      readSquadList({
        squads: [{ room: "x" }, { room: "sq-bbbbbbbbbbbb", map: "verdun", side: "red", players: 2, phase: "ended" }],
        at: 5,
      }),
    ).toEqual({ squads: [{ room: "sq-bbbbbbbbbbbb", map: "verdun", side: "red", players: 2, phase: "ended" }], battles: [], at: 5 });
    expect(readSquadList("nonsense")).toEqual({ squads: [], battles: [], at: 0 });
  });

  it("carries the Open squad choice in the join only when it is on", () => {
    const join = (extra: object) =>
      readClientMessage(
        JSON.stringify({ type: "join", version: 1, mapRevision: "r", kit: "rifleman", setup: { map: "verdun" }, ...extra }),
      );
    expect(join({ listed: true })).toMatchObject({ type: "join", listed: true });
    expect(join({ listed: "yes" })).not.toHaveProperty("listed");
    expect(join({})).not.toHaveProperty("listed");
  });
});

describe("Start now", () => {
  it("reads a waiting player's start request", () => {
    expect(readClientMessage(JSON.stringify({ type: "start" }))).toEqual({ type: "start" });
  });
});

describe("co-op bot difficulty", () => {
  const join = (setup: object) => readClientMessage(JSON.stringify({ type: "join", version: 1, mapRevision: "x", kit: "rifleman", setup }));
  it("carries the first soldier's choice in the room setup, Regular when missing or unknown", () => {
    const pick = (setup: object) => {
      const message = join(setup);
      return message && "setup" in message ? message.setup.difficulty : undefined;
    };
    expect(pick({ map: "verdun", difficulty: "veteran" })).toBe("veteran");
    expect(pick({ map: "verdun", difficulty: "recruit" })).toBe("recruit");
    expect(pick({ map: "verdun" })).toBe("regular");
    expect(pick({ map: "verdun", difficulty: "godlike" })).toBe("regular");
    expect(coopSetup("verdun", false, false, "red", "veteran").difficulty).toBe("veteran");
  });

  it("puts it on the squad link and the open squads list", () => {
    expect(squadLink("/", "sq-abcdefghijkm", "verdun", "red", "recruit")).toBe(
      "/?coop=sq-abcdefghijkm&map=verdun&side=red&difficulty=recruit",
    );
    expect(squadLink("/", "sq-abcdefghijkm", "verdun", "red", "recruit", "ctf", true)).toBe(
      "/?coop=sq-abcdefghijkm&map=verdun&side=red&difficulty=recruit&mode=ctf&join=1",
    );
    expect(squadLink("/", "sq-abcdefghijkm", "verdun", "red", undefined, "map")).toBe("/?coop=sq-abcdefghijkm&map=verdun&side=red");
    const listing = { room: "sq-bbbbbbbbbbbb", map: "verdun", side: "red", players: 2, phase: "waiting" } as const;
    expect(readListing({ ...listing, difficulty: "veteran" })?.difficulty).toBe("veteran");
    expect(readListing({ ...listing, difficulty: "nonsense" })).not.toHaveProperty("difficulty");
    const now = 1e6;
    expect(openSquads([{ ...listing, difficulty: "recruit", updated: now }], 4, now)[0].difficulty).toBe("recruit");
    expect(openSquads([{ ...listing, difficulty: null as never, updated: now }], 4, now)[0]).not.toHaveProperty("difficulty");
  });
});

it("sends Play to the fullest public battle with a free seat, mid-round before between rounds", async () => {
  const { pickBattle, readBattleListing, newBattleRoom, isBattleRoom } = await import("./squads");
  const room = newBattleRoom((bytes) => bytes.fill(1));
  expect(isBattleRoom(room)).toBe(true);
  const now = 1_000_000;
  const row = (name: string, players: number, phase: "waiting" | "playing" | "ended", updated = now) => ({
    room: `pb-${name.repeat(12)}`,
    map: "trenches",
    players,
    seats: 32,
    phase,
    updated,
  });
  expect(pickBattle([row("a", 32, "playing"), row("b", 10, "playing"), row("c", 20, "ended"), row("d", 5, "waiting")], now)?.room).toBe(
    `pb-${"b".repeat(12)}`,
  );
  // A battle that went quiet, or a full one, is never picked; nothing open means a new battle.
  expect(pickBattle([row("a", 1, "playing", now - 200_000), row("b", 32, "playing")], now)).toBeUndefined();
  expect(readBattleListing(row("a", 3, "playing"))).toBeTruthy();
  expect(readBattleListing({ ...row("a", 3, "playing"), room: "sq-aaaaaaaaaaaa" })).toBeUndefined();
});

it("lists public battles for the landing: open ones first, full ones last, with their clocks", async () => {
  const { openBattles, battleTimeLabel, readSquadList } = await import("./squads");
  const now = 1_000_000;
  const row = (name: string, players: number, phase: "waiting" | "playing" | "ended", extra: { ends?: number; updated?: number } = {}) => ({
    room: `pb-${name.repeat(12)}`,
    map: "trenches",
    players,
    seats: 32,
    phase,
    updated: extra.updated ?? now,
    ...(extra.ends ? { ends: extra.ends } : {}),
  });
  const listed = openBattles(
    [
      row("a", 32, "playing"),
      row("b", 10, "playing", { ends: now + 600_000 }),
      row("c", 20, "ended", { ends: now + 40_000 }),
      row("d", 14, "playing"),
      row("e", 0, "playing"),
      row("f", 5, "playing", { updated: now - 200_000 }),
    ],
    now,
  );
  // Empty and quiet battles go; full ones stay, last; no updated field leaks out.
  expect(listed.map((b) => b.room[3])).toEqual(["d", "b", "c", "a"]);
  expect(listed[1]).toEqual({
    room: `pb-${"b".repeat(12)}`,
    map: "trenches",
    players: 10,
    seats: 32,
    phase: "playing",
    ends: now + 600_000,
  });
  expect(battleTimeLabel(listed[1], now)).toBe("10 min left");
  expect(battleTimeLabel(listed[1], now + 590_000)).toBe("Under a minute left");
  expect(battleTimeLabel(listed[2], now)).toBe("Next battle in 40 s");
  expect(battleTimeLabel(listed[0], now)).toBe("Fighting");
  expect(battleTimeLabel({ ...listed[0], phase: "waiting" }, now)).toBe("Starting");
  // The browser reads battles beside squads; a list from before battles reads as none.
  expect(readSquadList({ squads: [], battles: [...listed, { room: "sq-aaaaaaaaaaaa" }], at: now }).battles).toHaveLength(4);
  expect(readSquadList({ squads: [], at: now }).battles).toEqual([]);
});
