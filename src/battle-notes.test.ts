import { describe, expect, it } from "vitest";
import { battlesByMap, battleStory, battleSummary, deathsInARow, readNotes, type BattleRow } from "../worker/battle-stories";
import { BattleNotebook } from "./battle-notes";
import { wagonDeath } from "./rolling-stock";
import type { Event } from "./sim-types";
import type { Game } from "./simulation";
import { battleNumbers, maxVisitBytes, visitProblem, type BattleNotes } from "./visit-events";

const soldier = () => ({ id: 3, team: "blue", hp: 100, x: 0, z: 0, kills: 2, deaths: 1, captures: 0, loadout: "medic" });
const battle = (readyAt = 0) => {
  const p: Record<string, unknown> & ReturnType<typeof soldier> = soldier();
  const g = {
    tick: 300,
    localPlayerId: 3,
    localPlayer: p,
    map: {},
    artillery: { readyAt: { blue: readyAt, red: 0 }, missions: [] },
    gas: { clouds: [] },
    emplacements: new Map([[-1, { field: {} }]]),
  };
  const told: { notes: BattleNotes; n: Record<string, number>; text: string; numbers: number[] }[] = [];
  const book = new BattleNotebook(
    (text, n) => told.push({ notes: JSON.parse(text), n: Object.fromEntries(battleNumbers.map((k, i) => [k, n[i]])), text, numbers: n }),
    () => 1_800_000_000,
  );
  const game = g as unknown as Game;
  const event = (e: object) => book.event(game, e as Event);
  /** Goes on for this long, looked at each tick. */
  const run = (seconds: number, glasses = false) => {
    for (let i = 0; i < seconds * 30; i++) {
      g.tick++;
      book.look(game, glasses);
    }
  };
  book.begin(game);
  return { g, p, book, told, event, run, game };
};
const death = (kind: string, weapon = "") => ({ type: "death", actor: 3, report: { kind, weapon } });
const row = ({ text, numbers: [, seconds, shots, hits, kills, deaths, flags, calls] }: { text: string; numbers: number[] }): BattleRow => ({
  ...{ text, seconds, shots, hits, kills, deaths, flags, calls },
});

describe("what a player did in a battle", () => {
  it("counts his own shots, hits, kills and flags, and not those before he came", () => {
    const { p, book, told, event, run } = battle();
    event({ type: "fire", actor: 3 });
    event({ type: "fire", actor: 4 });
    event({ type: "damage", actor: 9, source: 3, kind: "bullet" });
    event({ type: "damage", actor: 3, source: 9, kind: "bullet" });
    run(10);
    p.kills++;
    run(5);
    p.captures++;
    run(5);
    book.tell();
    expect(told[0].n).toMatchObject({ seconds: 20, shots: 1, hits: 1, kills: 1, deaths: 0, flags: 1, calls: 0 });
    expect(told[0].notes).toMatchObject({ cls: "medic", kill: 10, flag: 15, now: "up" });
    expect(told[0].notes.last.map(([, what]) => what)).toEqual(["kill", "flag"]);
  });

  it("knows how long artillery waited for him, and whether he called it", () => {
    const { book, told, event, run } = battle(300 + 30 * 30);
    run(60);
    book.tell();
    expect(told[0].notes.ready).toBeGreaterThanOrEqual(29);
    expect(told[0].notes.ready).toBeLessThanOrEqual(31);
    expect(battleStory(row(told[0])).join(" ")).toContain("was never called");
    event({ type: "artilleryCall", actor: 5 });
    event({ type: "gasStrike", phase: "call", actor: 3 });
    event({ type: "gasStrike", phase: "land", actor: 3 });
    book.tell();
    expect(told[1].n.calls).toBe(1);
    expect(battleStory(row(told[1])).join(" ")).toContain("Called artillery once.");
  });

  it("counts a tank, a gun and the glasses once each time he takes them up", () => {
    const { p, book, told, run } = battle();
    p.tank = 1;
    run(3);
    p.tank = undefined;
    run(1, true);
    run(1);
    p.mountedGun = -1;
    run(2, true);
    p.x = 5000;
    run(1);
    book.tell();
    expect(told[0].notes.gear).toEqual({ tank: 1, glasses: 2, fieldGun: 1 });
    expect(told[0].notes.walked).toBe(0);
  });

  it("leaves the last word of one who quits after dying again and again", () => {
    const { p, book, told, event, run } = battle();
    for (const kind of ["bullet", "artillery", "bullet"]) {
      run(20);
      p.hp = 0;
      p.deaths++;
      event(death(kind, "Gewehr 98"));
      run(5);
      if (p.deaths < 4) {
        p.hp = 100;
        event({ type: "respawn", actor: 3 });
      }
    }
    book.tell();
    book.tell();
    expect(told).toHaveLength(1);
    expect(told[0].notes).toMatchObject({ now: "dead", by: { "Gewehr 98": 2, artillery: 1 } });
    const story = battleStory(row(told[0])).join(" ");
    expect(story).toContain("Killed by Gewehr 98 (twice) and a shell.");
    expect(story).toContain("Died 3 times in a row");
    expect(story).toContain("died to Gewehr 98 at 1:10, and was waiting to come back.");
  });

  it("says once that the battle is over, and ends the one before when the next begins", () => {
    const { book, told, event, run, game } = battle();
    run(30);
    book.begin({ ...game, tick: 0 } as Game);
    expect(told.map((t) => t.n.seconds)).toEqual([30]);
    event({ type: "end" });
    event({ type: "fire", actor: 3 });
    book.tell();
    expect(told.map((t) => t.notes.now)).toEqual(["up", "over"]);
  });

  it("fits what the Worker takes, at its fullest", () => {
    const { p, book, told, event, run } = battle();
    for (let i = 0; i < 40; i++) {
      run(60);
      p.deaths++;
      event(death("bullet", `A weapon with a long name ${String.fromCharCode(65 + (i % 9)).repeat(20)}`));
      for (const type of ["grenadeThrow", "smokeThrow", "respawn"]) event({ type, actor: 3 });
      event({ type: "revived", rescuer: 3 });
      event(death("redeploy"));
    }
    book.tell();
    const [{ text, numbers: n }] = told;
    const event_ = { v: 1, visit: "0123456789abcdef", step: "notes", kind: "alone", map: "verdun", mode: "offensive", build: "b" };
    const whole = { ...event_, gpu: "g".repeat(160), quality: "high", ago: 0, since: -1, load: 0, text, n };
    expect(visitProblem(whole)).toBeNull();
    expect(JSON.stringify(whole).length).toBeLessThan(maxVisitBytes);
    expect(visitProblem({ ...whole, step: "minute" })).toBe("Bad text");
  });
});

describe("a week of battles", () => {
  const notes = (more: Partial<BattleNotes>, numbers: Partial<BattleRow> = {}): BattleRow => ({
    text: JSON.stringify({ cls: "rifleman", ready: 0, walked: 5, kill: -1, flag: -1, by: {}, gear: {}, last: [], now: "up", ...more }),
    ...{ seconds: 60, shots: 0, hits: 0, kills: 0, deaths: 0, flags: 0, calls: 0, ...numbers },
  });
  it("says what players find, of the battles in which they could", () => {
    const { battles, did } = battleSummary([
      notes({ kill: 40, now: "over" }, { shots: 9, kills: 1 }),
      notes({ kill: 20, ready: 30, now: "dead", gear: { glasses: 1 } }, { shots: 4, kills: 2 }),
      notes({ ready: 60 }, { calls: 1 }),
      notes({}, { seconds: 5, shots: 5 }),
    ]);
    const of = (what: string) => did.find((d) => d.what === what);
    expect(battles).toBe(3);
    expect(of("Fired a shot")).toMatchObject({ times: 2, of: 3 });
    expect(of("Killed somebody")).toMatchObject({ times: 2, of: 3, by: 20 });
    expect(of("Called artillery")).toMatchObject({ times: 1, of: 2 });
    expect(of("Left dead or wounded")).toMatchObject({ times: 1, of: 2 });
  });
  it("adds up each map on its own, with the stories of those who left", () => {
    const [railhead, fort, ...others] = battlesByMap([
      {
        ...notes({ kill: 40, now: "over", by: { collapse: 2, melee: 1 } }, { seconds: 300, kills: 5, deaths: 3 }),
        map: "railhead",
        os: "android",
      },
      { ...notes({ now: "dead", by: { collapse: 1 } }, { seconds: 30, deaths: 1 }), map: "railhead", os: "windows" },
      { ...notes({}, { seconds: 5 }), map: "railhead", os: "windows" },
      { ...notes({ flag: 20 }, { seconds: 60, flags: 1 }), map: "fort-vaux", os: "ios" },
      notes({}),
    ]);
    expect(others).toEqual([]);
    expect(railhead).toMatchObject({ map: "railhead", battles: 2, phones: 1, seconds: 30, stayed: 1, deaths: 7.3, kills: 9.1 });
    expect(railhead).toMatchObject({
      killed: 1,
      killBy: 40,
      flagged: 0,
      flagBy: null,
      by: [
        ["a falling building", 3],
        ["a blade", 1],
      ],
    });
    expect(railhead.left).toEqual([{ os: "windows", story: expect.arrayContaining([expect.stringContaining("In 0:30 of battle")]) }]);
    expect(fort).toMatchObject({ map: "fort-vaux", battles: 1, phones: 1, flagBy: 20 });
  });
  it("tells a man run down by a wagon from one under a falling house", () => {
    const { event, book, told } = battle();
    event(death("collapse", wagonDeath));
    book.tell();
    expect(told[0].notes.by).toEqual({ wagon: 1 });
    expect(battleStory(row(told[0])).join(" ")).toContain("Killed by a moving wagon.");
  });
  it("never says that the page is open beside its goodbye, and goes on to the next battle with a clean page", () => {
    const { book, told, run, game } = battle();
    run(10);
    book.tell(false, "away");
    run(1);
    book.tell();
    book.tell(false, "open");
    run(1);
    book.tell(false, "closed");
    run(1);
    book.tell();
    book.begin(game);
    run(1);
    book.tell();
    expect(told.map((t) => t.notes.page)).toEqual(["away", "away", "open", "closed", "closed", "open"]);
  });
  it("says of a battle left for another on the same page that he went on", () => {
    const { book, told, run, game } = battle();
    run(10);
    book.begin(game);
    expect(told.map((t) => t.notes.page)).toEqual(["closed"]);
  });
  it("tells a page that stopped without a word from one that was closed or put away", () => {
    const { event, book, told } = battle();
    event({ type: "flag", action: "take", team: "red", flag: "B", actor: 3 } as never);
    book.tell();
    book.tell(false, "away");
    book.tell(false, "closed");
    expect(told.map((t) => t.notes.page)).toEqual(["open", "away", "closed"]);
    expect(told[0].notes.took).toBe(1);
    const stories = told.map((t) => battleStory(row(t)).join(" "));
    expect(stories[0]).toContain("The page stopped without a word");
    expect(stories[0]).toContain("Picked up the enemy's flag once.");
    expect(stories[1]).toContain("another app or tab");
    expect(stories[2]).toContain("Closed the page");
    const [map] = battlesByMap([
      { ...notes({ page: "open" }), map: "railhead" },
      { ...notes({ page: "away" }), map: "railhead" },
      { ...notes({ page: "open", now: "over" }), map: "railhead" },
    ]);
    expect(map).toMatchObject({ battles: 3, stayed: 1, stopped: 1, away: 1 });
  });
  it("makes nothing of a made-up note", () => {
    for (const text of ["", "{", "null", "[1]", '"x"']) expect(readNotes(text)).toBeNull();
    const odd = readNotes(
      '{"cls":7,"by":{"__proto__":1,"x":"y"},"gear":{"tank":-4,"bomb":3},"last":[[1],[2,"toString"],[3,"died",{}]],"now":"x"}',
    );
    expect(odd).toMatchObject({ cls: "", gear: {}, last: [[3, "died", ""]], now: "up" });
    expect(battleStory({ ...notes({}), text: "{" })).toHaveLength(1);
    expect(battleSummary([{ ...notes({}), text: "{" }]).battles).toBe(0);
  });
  it("counts deaths in a row back to the last thing gained", () => {
    expect(deathsInARow([[1, "died"], [2, "kill"], [3, "died"], [4, "back"], [5, "died"]])).toBe(2); // biome-ignore format: one line
  });
});
