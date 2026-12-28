import { expect, test } from "vitest";
import { BotScheduler, botWorkRules, dueOn } from "./scheduler";
import { Game } from "../simulation";
import { botCommand } from "../bot-brain";
import { WorldCollision } from "../collision-world";
import { pathfind, prepareNavigation } from "../navigation";
import { idle } from "../command";
import { searchWork } from "../engine/nav/search";
import { springOffensiveMap } from "../spring-offensive-map";
import { trenchMap } from "../trench-map";

test("a periodic job falls due once a period for every id, the ids spread over the ticks", () => {
  for (const period of [1, 3, 6, 15, 30]) {
    const perTick = new Array(period).fill(0);
    for (let id = 0; id < 128; id++) {
      let due = 0;
      for (let tick = 0; tick < period * 4; tick++)
        if (dueOn(tick, id, period)) {
          due++;
          perTick[tick % period]++;
        }
      expect(due).toBe(4);
    }
    // 128 ids over the period's ticks, as evenly as whole soldiers divide.
    expect(Math.max(...perTick) - Math.min(...perTick)).toBeLessThanOrEqual(4);
  }
});

test("with a stride of two, half the bots think on each tick, and one that missed its last turn thinks at once", () => {
  const s = new BotScheduler();
  for (let id = 0; id < 8; id++) s.thoughtOn(9, id);
  const thinking = [...Array(8).keys()].filter((id) => s.thinksOn(10, id, 2));
  expect(thinking).toEqual([0, 2, 4, 6]);
  // Soldier 1 was dead on tick 9: no order to carry, so it decides now.
  const t = new BotScheduler();
  t.thoughtOn(5, 1);
  expect(t.thinksOn(10, 1, 2)).toBe(true);
  // Small battles: everyone, every tick.
  expect([...Array(8).keys()].every((id) => s.thinksOn(10, id, 1))).toBe(true);
});

test("the ledger starts fresh each tick and keeps the round's total and busiest tick", () => {
  const s = new BotScheduler();
  s.charge(1, "think", 100);
  s.charge(1, "villageReplan", 60);
  s.charge(1, "tankRoute", 40);
  expect(s.used(1, "villageReplan")).toBe(60);
  // A replan is part of a bot's thinking: counted once.
  expect(s.unitsThisTick()).toBe(140);
  s.begin(2);
  expect(s.used(2, "villageReplan")).toBe(0);
  s.charge(2, "think", 30);
  expect(s.summary()).toEqual({ ticks: 2, total: 170, average: 85, peak: 140, peakTick: 1, busy: 0, stalls: 0 });
  s.charge(3, "think", 500);
  expect(s.summary()).toMatchObject({ ticks: 3, total: 670, peak: 500, peakTick: 3 });
  // Ticks at or past a whole tick's worth of bot work, and at or past two, are counted.
  s.charge(4, "think", botWorkRules.busy);
  s.charge(5, "think", botWorkRules.stall);
  expect(s.summary()).toMatchObject({ ticks: 5, busy: 2, stalls: 1 });
  s.begin(6);
  expect(s.summary()).toMatchObject({ ticks: 6, busy: 2, stalls: 1 });
});

const play = (map: typeof trenchMap, teamSize: number, ticks: number) => {
  const g = new Game(new WorldCollision(map), true, ticks + 1, 12345, undefined, { map, teamSize, humanPlayerIds: [] });
  for (let i = 0; i < ticks; i++) g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
  return g;
};

test("a seeded round's bot work is the same count every time it is played", () => {
  const a = play(trenchMap, 12, 150).scheduler.summary(),
    b = play(trenchMap, 12, 150).scheduler.summary();
  expect(a.total).toBeGreaterThan(0);
  expect(b).toEqual(a);
});

test("no tick of a 32-a-side Spring Offensive opening does more bot work than the worst measured, with room", () => {
  // Measured 2026-12-10 over 1,800 ticks of this round: 360 units a tick on
  // average, 6,713 in the busiest. This is the ratchet the bot brain's later
  // layers are held to; lower it as the peaks come down.
  const { average, peak } = play(springOffensiveMap, 32, 450).scheduler.summary();
  expect(average).toBeLessThan(900);
  expect(peak).toBeLessThan(10_000);
}, 120_000);

test("once a tick has spent its share, bots that decided lately carry their order, but none for long", () => {
  const s = new BotScheduler();
  s.thoughtOn(10, 1);
  s.thoughtOn(4, 2);
  expect(s.crowded(11, 1)).toBe(false);
  s.charge(11, "think", botWorkRules.tickBudget);
  expect(s.crowded(11, 1)).toBe(true);
  // Never decided, or carried as long as allowed: decides whatever the tick has spent.
  expect(s.crowded(11, 3)).toBe(false);
  expect(s.crowded(11, 2)).toBe(false);
  expect(s.crowded(10 + botWorkRules.maxCarry, 2)).toBe(false);
  // A village replan is counted inside the thinking that ran it, so its own tally adds nothing.
  s.charge(12, "villageReplan", botWorkRules.tickBudget * 2);
  expect(s.crowded(12, 1)).toBe(false);
  // A tank's route plan and the picture share the tick with the soldiers: their work counts.
  s.charge(13, "tankRoute", botWorkRules.tickBudget / 2);
  s.charge(13, "picture", botWorkRules.tickBudget / 2);
  s.thoughtOn(12, 1);
  expect(s.crowded(13, 1)).toBe(true);
});

test("a slow server's battle spends less of a tick on its bots before they carry their orders", () => {
  const s = new BotScheduler();
  s.pace = 0.25;
  s.thoughtOn(10, 1);
  s.charge(11, "think", botWorkRules.tickBudget / 4 - 1);
  expect(s.crowded(11, 1)).toBe(false);
  s.charge(11, "think", 1);
  expect(s.crowded(11, 1)).toBe(true);
});

test("once a tick is past its ceiling, a bot carries its order longer before it may decide there", () => {
  const s = new BotScheduler();
  s.thoughtOn(10, 1);
  const waited = 10 + botWorkRules.maxCarry + 1;
  // Past the share but under the ceiling: a bot that has carried its order long enough decides.
  s.charge(waited, "think", botWorkRules.ceiling - 1);
  expect(s.crowded(waited, 1)).toBe(false);
  // Past the ceiling the tick is full: it waits on, though never past the longer limit.
  s.charge(waited, "think", 1);
  expect(s.crowded(waited, 1)).toBe(true);
  s.charge(10 + botWorkRules.hardCarry, "think", botWorkRules.ceiling);
  expect(s.crowded(10 + botWorkRules.hardCarry, 1)).toBe(true);
  s.charge(11 + botWorkRules.hardCarry, "think", botWorkRules.ceiling * 3);
  expect(s.crowded(11 + botWorkRules.hardCarry, 1)).toBe(false);
  expect(s.crowded(11 + botWorkRules.hardCarry, 7)).toBe(false);
  expect(botWorkRules.hardCarry).toBeGreaterThan(botWorkRules.maxCarry);
});

test("a bot's search takes only the room the tick has left, and never less than the floor", () => {
  prepareNavigation(springOffensiveMap);
  const a = { x: -60, z: 0 },
    b = { x: 60, z: 10 };
  // A cost on every edge, as a danger map lays, makes the search spread wide.
  const danger = (u: { x: number; z: number }, v: { x: number; z: number }) => 4 * Math.hypot(u.x - v.x, u.z - v.z);
  const count = (room: number) => {
    const before = searchWork.expanded;
    searchWork.room = room;
    try {
      pathfind(a, b, springOffensiveMap, true, danger);
    } finally {
      searchWork.room = Infinity;
    }
    return searchWork.expanded - before;
  };
  const whole = count(Infinity);
  expect(whole).toBeGreaterThan(botWorkRules.searchFloor * 2);
  expect(whole).toBeLessThanOrEqual(botWorkRules.searchNodes);
  expect(count(botWorkRules.searchFloor * 2)).toBe(botWorkRules.searchFloor * 2);
  expect(count(0)).toBe(botWorkRules.searchFloor);
  expect(count(-4000)).toBe(botWorkRules.searchFloor);
  // The player's and the tools' searches are never cut.
  const before = searchWork.expanded;
  searchWork.room = 0;
  try {
    pathfind(a, b, springOffensiveMap, false, danger);
  } finally {
    searchWork.room = Infinity;
  }
  expect(searchWork.expanded - before).toBeGreaterThanOrEqual(whole);
});

test("the lookup of the nearest route point can be cut short and taken up again, and ends the same", async () => {
  const { walkWork } = await import("../map");
  const { villageMap } = await import("../village-map");
  const { closestNode } = await import("../navigation");
  // A scatter of points to stand for route nodes, the same every run.
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const nodes = Array.from({ length: 400 }, () => ({ x: (random() - 0.5) * 120, z: (random() - 0.5) * 120 }));
  let cut = 0;
  for (let k = 0; k < 40; k++) {
    const p = { x: (random() - 0.5) * 120, z: (random() - 0.5) * 120 };
    const whole = closestNode(nodes, p, villageMap);
    let part = closestNode(nodes, p, villageMap, 60),
      calls = 1;
    while ("stage" in part) {
      const began = walkWork.samples;
      part = closestNode(nodes, p, villageMap, 60, part);
      // A call overruns its share by one walk to a candidate at most.
      expect(walkWork.samples - began).toBeLessThan(60 + 400);
      expect(++calls).toBeLessThan(2000);
    }
    if (calls > 1) cut++;
    expect(part).toEqual(whole);
  }
  expect(cut).toBeGreaterThan(0);
});

// Thirty soldiers that had all waited out `hardCarry` came through a full
// tick together, each at the search floor: 7,000 to 9,000 units in one tick.
test("past the ceiling only a few overdue bots decide in one tick, the rest a tick later", () => {
  const s = new BotScheduler();
  for (let id = 0; id < 12; id++) s.thoughtOn(0, id);
  const late = botWorkRules.hardCarry + 1;
  s.charge(late, "think", botWorkRules.ceiling);
  const through = [...Array(12).keys()].filter((id) => !s.crowded(late, id));
  expect(through).toHaveLength(botWorkRules.overdueAtOnce);
  for (const id of through) s.thoughtOn(late, id);
  // Next tick, full again: the next few.
  s.charge(late + 1, "think", botWorkRules.ceiling);
  const next = [...Array(12).keys()].filter((id) => !s.crowded(late + 1, id));
  expect(next).toHaveLength(botWorkRules.overdueAtOnce);
  expect(next.some((id) => through.includes(id))).toBe(false);
  // Under the ceiling nobody overdue is held back.
  s.charge(late + 2, "think", botWorkRules.tickBudget);
  expect([...Array(12).keys()].filter((id) => !through.includes(id) && !next.includes(id)).every((id) => !s.crowded(late + 2, id))).toBe(
    true,
  );
  // The worst such tick stays under a stall.
  expect(botWorkRules.ceiling + botWorkRules.overdueAtOnce * (botWorkRules.searchFloor + 200)).toBeLessThan(botWorkRules.stall);
});

test("a bot that plans every third tick carries its order for two, and one kept from deciding for longer decides at once", () => {
  const s = new BotScheduler();
  const decided: number[] = [];
  for (let tick = 30; tick < 42; tick++)
    if (s.thinksOn(tick, 1, 3)) {
      decided.push(tick);
      s.thoughtOn(tick, 1);
    }
  expect(
    decided
      .slice(1)
      .map((t, i) => t - decided[i])
      .slice(1),
  ).toEqual([3, 3, 3]);
  expect(s.thinksOn(50, 1, 3)).toBe(true);
  expect(new BotScheduler().thinksOn(31, 1, 3)).toBe(true);
});
