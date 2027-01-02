import { expect, it } from "vitest";
import {
  kmText,
  news,
  notWonWords,
  ownWords,
  pushWords,
  stands,
  timeLeft,
  weekResult,
  weekSoFar,
  wonWords,
  worthWords,
} from "./front-words";
import { freshLine, frontVersion, noWins, weekStarts, worthAll, type FrontReply } from "./shared-front";

const week = 2973,
  at = weekStarts(week) + 3 * 86_400_000 + 15 * 3_600_000;
const reply = (change: Partial<FrontReply> = {}): FrontReply => ({
  v: frontVersion,
  at,
  week,
  line: freshLine(),
  push: "verdun",
  worth: worthAll(noWins(), "verdun"),
  wins: { allies: 0, germany: 0 },
  past: [],
  ...change,
});
const line = (change: Partial<ReturnType<typeof freshLine>>) => ({ ...freshLine(), ...change });

it("says distances and times as people do", () => {
  expect([0.02, 0.31, 0.97, 1.52, 4, 9.96, 31.4].map(kmText)).toEqual(["50 m", "300 m", "1 km", "1.5 km", "4 km", "10 km", "31 km"]);
  expect([20 * 60_000, 9 * 3_600_000, 50 * 3_600_000].map(timeLeft)).toEqual(["an hour", "9 hours", "2 days"]);
});

it("a newcomer hears what the front is; somebody back, what changed hands", () => {
  expect(news(reply(), undefined).title).toBe("One line, moved by everybody");
  const before = { at: at - 1, week, line: line({ verdun: { km: 21, owner: "allies" } }) };
  const now = reply({ line: line({ verdun: { km: -2, since: 5 }, east: { km: -20, owner: "germany", since: 9 } }) });
  expect(news(now, before)).toEqual({ title: "The Ottomans took the East", text: "And the Allies lost Verdun." });
});

it("with no part taken it says where the line moved most", () => {
  const before = { at: at - 1, week, line: freshLine() };
  expect(news(reply({ line: line({ somme: { km: 12 }, artois: { km: -3 } }) }), before)).toEqual({
    title: "The Allies gained 12 km",
    text: "8 km more and the Allies take the Somme.",
  });
  expect(news(reply(), before).title).toBe("The line hasn't moved");
});

it("after Monday it says who won", () => {
  const before = { at: 1, week: week - 1, line: freshLine() },
    past = [{ week: week - 1, parts: { allies: 1, germany: 3 }, winner: "germany" as const }];
  expect(news(reply({ past }), before)).toEqual({ title: "Germany won last week", text: "3 parts to 1. The line has started again." });
  // Away for longer, and last week nobody fought.
  expect(news(reply({ past: [] }), before).title).toBe("A new week");
  expect(weekResult({ parts: { allies: 2, germany: 2 }, winner: "allies" })).toBe("the Allies, 2 parts each, with more ground");
});

it("says how a part stands, from either side", () => {
  const l = line({ somme: { km: 15 }, verdun: { km: -24, owner: "germany" }, east: { km: 22, owner: "allies" } });
  expect(stands("somme", "allies", l)).toBe("5 km more and the Allies take the Somme.");
  expect(stands("somme", "germany", l)).toBe("the Allies are still 15 km ahead on the Somme.");
  expect(stands("verdun", "germany", l)).toBe("Germany holds Verdun.");
  expect(stands("verdun", "allies", l)).toBe("24 km more and Germany loses Verdun.");
  expect(stands("east", "germany", l)).toBe("22 km more and the Allies lose the East.");
});

it("tells a winner what he did, and a loser that it cost nothing", () => {
  const l = line({ somme: { km: 15 } });
  expect(wonWords({ won: { part: "somme", side: "allies", km: 1.52 }, line: l, push: "verdun" })).toEqual({
    title: "You pushed Germany back 1.5 km on the Somme",
    text: "5 km more and the Allies take the Somme. Today's big push is at Verdun. Wins there count twice.",
  });
  const online = wonWords({ won: { part: "somme", side: "germany", km: 3 }, line: l, push: "somme" }, true);
  expect(online.title).toBe("You pushed the Allies back about 3 km on the Somme");
  expect(online.text).toBe("It counted twice: today's big push is here.");
  expect(wonWords({ won: { part: "vosges", side: "allies", km: 0 }, line: l, push: "verdun" }).title).toBe(
    "The Vosges can't be pushed any further",
  );
  expect(notWonWords("east").text).toContain("in the East");
});

it("the rest of the website's lines", () => {
  expect(pushWords(reply(), at)).toEqual({ title: "Verdun: double ground", text: "Wins there count twice for 9 hours more." });
  expect(ownWords({ wins: 1, km: 1.5 })).toEqual({
    title: "You moved the line 1.5 km",
    text: "1 win this week, whichever side you fought for.",
  });
  expect(weekSoFar(reply(), at)).toBe("This week nobody has taken a part yet. Most parts wins. It starts again in 3 days.");
  expect(weekSoFar(reply({ line: line({ somme: { km: 20, owner: "allies" } }) }), at)).toContain("the Allies hold 1 part, Germany none");
  expect(worthWords(reply(), "verdun", "germany")).toMatch(
    /^A win for Germany moves the line about 6 km at Verdun, and for the Allies about 6 km\.$/,
  );
});
