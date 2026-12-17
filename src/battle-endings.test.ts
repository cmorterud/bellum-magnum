import { expect, test } from "vitest";
import { battleEnding, bugleFundamental, bugleNotes } from "./battle-endings";
import { villageMap } from "./village-map";
import { verdunMap } from "./verdun-map";
import { entryReport } from "./career-ui";

test("Mons ends with cease fire at dusk when the canal holds, or the withdrawal when it falls", () => {
  // Blue is British at Nimy, red German.
  const held = battleEnding(villageMap, "blue")!,
    lost = battleEnding(villageMap, "red")!;
  expect(held.honour).toBe("Mons, 23 August 1914");
  expect(held.call).toBe("ceaseFire");
  expect(held.text).toMatch(/Cease Fire/);
  expect(lost.call).toBe("retire");
  expect(lost.title).toMatch(/Withdrawal/);
  expect(battleEnding(villageMap, "draw")!.call).toBe("ceaseFire");
  expect(battleEnding(verdunMap, "blue")).toBeUndefined();
  // Bugle calls use only the bugle's own notes, the 2nd to 6th harmonics, in order of time.
  for (const notes of Object.values(bugleNotes)) {
    expect(notes.every(([h]) => h >= 2 && h <= 6)).toBe(true);
    expect(notes.every(([, at], i) => i === 0 || at > notes[i - 1][1])).toBe(true);
  }
  expect(bugleFundamental * 2).toBeCloseTo(233.08, 1);
});

test("the service record names the battle honour", () => {
  const entry = { record: { merit: 120, ribbons: [], unlocks: [] }, merit: 40, newRibbons: [], newUnlocks: [] } as unknown as Parameters<
    typeof entryReport
  >[0];
  expect(entryReport(entry, "british", true, "Mons, 23 August 1914")).toContain("Mons, 23 August 1914");
  expect(entryReport(entry, "british", true)).not.toContain("service-honour");
});
