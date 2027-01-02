import { expect, it } from "vitest";
import { addOwnWin, lookedAt, ownWeek, sameVisitMs } from "./front-record";
import { SaveStore, saveKeys } from "./save-store";
import { freshLine } from "./shared-front";

const store = () => {
  const kept = new Map<string, string>();
  return new SaveStore(() => ({
    getItem: (k) => kept.get(k) ?? null,
    setItem: (k, v) => void kept.set(k, v),
    removeItem: (k) => void kept.delete(k),
  }));
};
const line = (km: number) => ({ ...freshLine(), somme: { km } });

it("adds up a week's wins and starts again on Monday", () => {
  const s = store();
  addOwnWin(10, 1.5, s);
  addOwnWin(10, 2, s);
  expect(ownWeek(10, s)).toEqual({ wins: 2, km: 3.5 });
  expect(ownWeek(11, s)).toEqual({ wins: 0, km: 0 });
  addOwnWin(11, 1, s);
  expect(ownWeek(11, s)).toEqual({ wins: 1, km: 1 });
});

it("a visit hears what moved since the one before, however often he looks", () => {
  const s = store(),
    day = 86_400_000;
  expect(lookedAt({ at: day, week: 10, line: line(1) }, s)).toBeUndefined();
  expect(lookedAt({ at: day + 60_000, week: 10, line: line(2) }, s)).toBeUndefined();
  addOwnWin(10, 1.5, s);
  for (const later of [0, sameVisitMs - 1]) expect(lookedAt({ at: 2 * day + later, week: 10, line: line(9) }, s)?.line.somme.km).toBe(1);
  expect(lookedAt({ at: 3 * day, week: 10, line: line(12) }, s)?.line.somme.km).toBe(9);
  expect(ownWeek(10, s).wins).toBe(1);
});

it("takes anything unreadable as nothing", () => {
  const s = store();
  for (const junk of ["x", "null", '{"week":"10","wins":-1,"km":null,"seen":{"at":1}}']) {
    s.set(saveKeys.front, junk);
    expect(ownWeek(10, s)).toEqual({ wins: 0, km: 0 });
    expect(lookedAt({ at: 1, week: 10, line: line(1) }, s)).toBeUndefined();
  }
});
