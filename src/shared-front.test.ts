import { expect, it } from "vitest";
import { demoWeek } from "./front-demo";
import { partOf, teamSide } from "./front-place";
import { mapCards } from "./maps/cards";
import {
  bigPush,
  freshLine,
  frontParts,
  frontRules,
  frontScore,
  frontShown,
  frontWeek,
  isFrontReply,
  noWins,
  pushed,
  weekday,
  weekStarts,
  winWorth,
  type FrontSide,
} from "./shared-front";

const at = (iso: string) => Date.parse(iso),
  day = 86_400_000;

it("a week runs from Monday to Sunday night, UTC", () => {
  const monday = at("2027-01-04T00:00:00Z");
  expect(weekStarts(frontWeek(monday))).toBe(monday);
  expect(frontWeek(monday - 1)).toBe(frontWeek(monday) - 1);
  expect(frontWeek(monday + 7 * day - 1)).toBe(frontWeek(monday));
  expect([weekday(monday - 1), weekday(monday), weekday(at("2027-01-09T12:00:00Z"))]).toEqual([6, 0, 5]);
});

it("every part has the big push once a week, in another order the next", () => {
  const order = (week: number) => Array.from({ length: 7 }, (_, d) => bigPush(weekStarts(week) + d * day + 1000));
  const weeks = [2970, 2971, 2972, 2973].map(order);
  for (const w of weeks) expect([...w].sort()).toEqual([...frontParts].sort());
  expect(new Set(weeks.map(String)).size).toBeGreaterThan(1);
});

it("every battlefield but the camp and Last Trench, which nobody wins, lies on the front, and each part has one", () => {
  for (const card of mapCards) expect(!!card.front, card.id).toBe(!card.traits.practice && !("horde" in card.traits));
  for (const part of frontParts)
    expect(
      mapCards.some((card) => card.front === part && !card.phone),
      part,
    ).toBe(true);
  expect(partOf({ id: "training" })).toBeUndefined();
  expect(partOf({ id: "a map of one's own" })).toBeUndefined();
  expect(teamSide({ id: "verdun" }, "blue")).toBe("allies");
  expect(teamSide({ id: "gallipoli" }, "red")).toBe("germany");
});

it("a win is worth more where that side seldom wins, twice as much at the big push, and less the more are won", () => {
  const even = noWins();
  expect(winWorth("somme", "allies", even, "verdun")).toBe(winWorth("somme", "germany", even, "verdun"));
  expect(winWorth("somme", "allies", even, "somme")).toBeCloseTo(2 * winWorth("somme", "allies", even, "verdun"));
  const busy = noWins();
  for (const part of frontParts) busy[part] = { allies: 40, germany: 10 };
  const allies = winWorth("somme", "allies", busy, "verdun"),
    germany = winWorth("somme", "germany", busy, "verdun");
  // As much ground in all for each side.
  expect((germany * 10) / (allies * 40)).toBeCloseTo(1, 1);
  const crowd = noWins();
  for (const part of frontParts) crowd[part] = { allies: 4000, germany: 1000 };
  expect(winWorth("somme", "allies", crowd, "verdun")).toBeLessThan(allies / 5);
  const lone = noWins();
  lone.somme = { allies: 60, germany: 0 };
  expect(winWorth("somme", "germany", lone, "somme")).toBe(frontRules.topKm);
});

it("20 km takes a part, and it stays taken until the line is back where Monday began", () => {
  let part = pushed({ km: 15 }, "allies", 6, 1).part;
  expect(part).toEqual({ km: 21, owner: "allies", since: 1 });
  part = pushed(part, "germany", 12, 2).part;
  expect(part).toEqual({ km: 9, owner: "allies", since: 1 });
  part = pushed(part, "germany", 10, 3).part;
  expect(part).toEqual({ km: -1, since: 3 });
  expect(pushed(part, "germany", 30, 4).part).toEqual({ km: -31, owner: "germany", since: 4 });
  // From one side straight to the other.
  expect(pushed({ km: 3, owner: "allies", since: 1 }, "germany", 24, 5).part.owner).toBe("germany");
  expect(pushed({ km: 39 }, "allies", 6, 1)).toEqual({ part: { km: 40, owner: "allies", since: 1 }, moved: 1 });
});

it("most parts win the week, then most ground", () => {
  const line = freshLine();
  expect(frontScore(line).winner).toBe("draw");
  line.somme = { km: -3 };
  expect(frontScore(line)).toEqual({ parts: { allies: 0, germany: 0 }, winner: "germany" });
  line.verdun = { km: 2, owner: "allies" };
  expect(frontScore(line)).toEqual({ parts: { allies: 1, germany: 0 }, winner: "allies" });
});

it("is hidden unless an address asks for it", () => {
  expect(frontShown("", false)).toBeUndefined();
  expect(frontShown("?front", false)).toBe("live");
  expect(frontShown("?map=verdun&front=demo", false)).toBe("demo");
  expect(frontShown("", true)).toBe("live");
});

// The point of the rule in winWorth: whoever people like to play, either side can win the week.
it("with four wins in five for the Allies, neither side wins nearly every week", () => {
  let seed = 7;
  const roll = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const won = { allies: 0, germany: 0, draw: 0 },
    days: ReturnType<typeof noWins>[] = [];
  let taken = 0;
  for (let week = 0; week < 60; week++) {
    const line = freshLine();
    for (let d = 0; d < 7; d++) {
      days.unshift(noWins());
      days.length = Math.min(7, days.length);
      const recent = noWins();
      for (const counts of days) for (const p of frontParts) for (const s of ["allies", "germany"] as const) recent[p][s] += counts[p][s];
      for (let n = 0; n < 48; n++) {
        const part = frontParts[Math.floor(roll() * 7)],
          side: FrontSide = roll() < 0.8 ? "allies" : "germany",
          before = line[part].owner;
        line[part] = pushed(line[part], side, winWorth(part, side, recent, frontParts[d]), 1).part;
        recent[part][side]++;
        days[0][part][side]++;
        if (line[part].owner !== before) taken++;
      }
    }
    won[frontScore(line).winner]++;
  }
  expect(won.allies).toBeGreaterThan(15);
  expect(won.germany).toBeGreaterThan(15);
  // News on most days.
  expect(taken / 60).toBeGreaterThan(3);
});

it("the week made up for a look at it is one the server could send", () => {
  const { reply } = demoWeek(at("2027-01-02T12:00:00Z"));
  expect(isFrontReply(JSON.parse(JSON.stringify(reply)))).toBe(true);
  expect(reply.past).toHaveLength(4);
  expect(isFrontReply({ ...reply, line: { somme: { km: 1 } } })).toBe(false);
  expect(isFrontReply({ ...reply, v: 2 })).toBe(false);
  expect(isFrontReply(null)).toBe(false);
});
